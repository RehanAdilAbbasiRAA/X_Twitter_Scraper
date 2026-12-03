import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiUrl } from '../../api/client.js'
import { stanceLabel } from '../../config/stance.js'
import { NODE_BORDER_COLORS, TOP_N_OPTIONS } from '../../utils/constants.js'
import { paint } from '../../utils/drawGraph.js'
import { edgeAt, groupOf, LAYOUTS, layoutNodes, nodeAt } from '../../utils/graph.js'
import { buildGraphModel } from '../../utils/interactors.js'
import './NetworkGraph.css'

const SENT = [
  { key: 'neutral', value: 'Neutral', cls: 'neutral' },
  { key: 'hostile', value: 'Hostile', cls: 'hostile' },
  { key: 'friendly', value: 'Friendly', cls: 'friendly' },
]
const MIN_OPTIONS = [1, 2, 3, 4, 5, 7, 10]
const K_MIN = 0.3
const K_MAX = 3
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

/**
 * Targets + their top interactors.
 *  - drag a person: moves alone. Drag a handle: moves its group (Shift flips it)
 *  - drag the empty background: pan. Mouse wheel / pinch / + - buttons: zoom
 *  - click a face: profile. Click a number on a link: read those interactions
 *  - left panel: filters that also drive Top Interactors, layout, AI report
 */
export default function NetworkGraph({ data, filters: f, onNodeClick, onEdgeClick, full, onToggleFull, onReport }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const posRef = useRef({})
  const viewRef = useRef({ k: 1, tx: 0, ty: 0 })
  const sizeRef = useRef({ width: 0, height: 0 })
  const stateRef = useRef({ hoverNode: null, hoverEdge: null, images: new Map() })
  const dragRef = useRef(null)
  const panRef = useRef(null)
  const downRef = useRef(null)
  const pinchRef = useRef(null)
  const ptrs = useRef(new Map())
  const rafRef = useRef(0)
  const animRef = useRef(0)
  const [tip, setTip] = useState(null)
  const [zoomPct, setZoomPct] = useState(100)

  const [panel, setPanel] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1000)
  const [layout, setLayout] = useState('cluster')
  const [groupDrag, setGroupDrag] = useState(true)

  const { allTargets, visible } = f
  const model = useMemo(
    () => buildGraphModel(f.rows, visible, f.topN, data.users || {}, { commonOnly: f.commonOnly, exclude: allTargets, min: f.minInteractions }),
    [f.rows, visible, f.topN, data.users, f.commonOnly, allTargets, f.minInteractions],
  )
  const scaleOf = () => (sizeRef.current.width < 560 ? 0.8 : 1)

  // ---- drawing
  const render = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !sizeRef.current.width) return
    const { width, height } = sizeRef.current
    const dpr = window.devicePixelRatio || 1
    const ctx = canvas.getContext('2d')
    const { k, tx, ty } = viewRef.current
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty)
    paint(ctx, { width, height, model, pos: posRef.current, allTargets, state: stateRef.current, resolveUrl: apiUrl, scale: scaleOf() })
  }, [model, allTargets])

  const draw = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(render)
  }, [render])

  const setView = useCallback((v) => {
    viewRef.current = v
    setZoomPct(Math.round(v.k * 100))
    draw()
  }, [draw])

  const toWorld = (x, y) => ({ x: (x - viewRef.current.tx) / viewRef.current.k, y: (y - viewRef.current.ty) / viewRef.current.k })
  const point = (e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const zoomAt = useCallback((x, y, factor) => {
    const v = viewRef.current
    const k = clamp(v.k * factor, K_MIN, K_MAX)
    setView({ k, tx: x - ((x - v.tx) * k) / v.k, ty: y - ((y - v.ty) * k) / v.k })
  }, [setView])

  const fit = useCallback(() => {
    const ids = model.nodes.map((n) => n.id).filter((id) => posRef.current[id])
    const { width, height } = sizeRef.current
    if (!ids.length || !width) return setView({ k: 1, tx: 0, ty: 0 })
    const xs = ids.map((id) => posRef.current[id].x)
    const ys = ids.map((id) => posRef.current[id].y)
    const minX = Math.min(...xs) - 70
    const maxX = Math.max(...xs) + 70
    const minY = Math.min(...ys) - 60
    const maxY = Math.max(...ys) + 80
    const k = clamp(Math.min(width / (maxX - minX), height / (maxY - minY)), 0.4, 1.4)
    return setView({ k, tx: width / 2 - ((minX + maxX) / 2) * k, ty: height / 2 - ((minY + maxY) / 2) * k })
  }, [model, setView])

  // ---- size: canvas follows its box (panel docking, full screen, rotating a phone)
  const measure = useCallback(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return false
    const width = wrap.clientWidth
    const height = wrap.clientHeight
    if (!width || !height) return false
    const old = sizeRef.current
    if (old.width === width && old.height === height) return true
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    if (old.width && Object.keys(posRef.current).length) {
      const sx = width / old.width
      const sy = height / old.height
      Object.values(posRef.current).forEach((p) => { p.x *= sx; p.y *= sy })
    }
    sizeRef.current = { width, height }
    return true
  }, [])

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return undefined
    const ro = new ResizeObserver(() => { if (measure()) draw() })
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [measure, draw])

  // ---- layout (animated: people glide into place)
  const animateTo = useCallback((target) => {
    cancelAnimationFrame(animRef.current)
    const from = posRef.current
    const snap = {}
    Object.keys(target).forEach((id) => { snap[id] = from[id] ? { ...from[id] } : { ...target[id] } })
    const t0 = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 520)
      const e = 1 - (1 - t) ** 3
      const cur = {}
      Object.keys(target).forEach((id) => {
        cur[id] = { x: snap[id].x + (target[id].x - snap[id].x) * e, y: snap[id].y + (target[id].y - snap[id].y) * e }
      })
      posRef.current = cur
      render()
      if (t < 1) animRef.current = requestAnimationFrame(step)
    }
    animRef.current = requestAnimationFrame(step)
  }, [render])

  const doLayout = useCallback((resetView = false) => {
    measure()
    const { width, height } = sizeRef.current
    if (!width) return
    const target = layoutNodes(model, visible, width, height, layout)
    if (resetView) { viewRef.current = { k: 1, tx: 0, ty: 0 }; setZoomPct(100) }
    if (Object.keys(posRef.current).length) animateTo(target)
    else { posRef.current = target; render() }
  }, [model, visible, layout, measure, animateTo, render])
  useEffect(() => { doLayout() }, [doLayout])

  useEffect(() => {  // avatars load async: redraw as each arrives
    model.nodes.forEach((n) => {
      const url = apiUrl(n.avatar)
      if (!url || stateRef.current.images.has(url)) return
      const img = new Image()
      img.onload = draw
      img.src = url
      stateRef.current.images.set(url, img)
    })
  }, [model, draw])

  useEffect(() => () => { cancelAnimationFrame(rafRef.current); cancelAnimationFrame(animRef.current) }, [])

  // mouse wheel = zoom (needs a non-passive listener)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const onWheel = (e) => {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0014))
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  // ---- pointer: drag people / pan / pinch / click
  const onDown = (e) => {
    const { x, y } = point(e)
    ptrs.current.set(e.pointerId, { x, y })
    canvasRef.current.setPointerCapture(e.pointerId)
    cancelAnimationFrame(animRef.current)
    if (ptrs.current.size === 2) {  // second finger: pinch zoom
      const [p1, p2] = [...ptrs.current.values()]
      const v = viewRef.current
      pinchRef.current = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, k: v.k, tx: v.tx, ty: v.ty, mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2 }
      dragRef.current = null
      panRef.current = null
      downRef.current = null
      return
    }
    const w = toWorld(x, y)
    const n = nodeAt(model, posRef.current, w.x, w.y, scaleOf())
    downRef.current = { x, y, wx: w.x, wy: w.y, moved: false, nodeId: n ? n.id : null }
    if (!n) {
      panRef.current = { x, y, tx: viewRef.current.tx, ty: viewRef.current.ty }
      canvasRef.current.style.cursor = 'grabbing'
      return
    }
    const p = posRef.current[n.id]
    const moveGroup = n.kind === 'target' && (groupDrag !== e.shiftKey)  // Shift flips the choice
    const members = moveGroup ? groupOf(model, n.id).map((id) => ({ id, x: posRef.current[id].x, y: posRef.current[id].y })) : []
    dragRef.current = { id: n.id, dx: p.x - w.x, dy: p.y - w.y, start: { x: p.x, y: p.y }, members }
    canvasRef.current.style.cursor = 'grabbing'
  }

  const onMove = (e) => {
    const { x, y } = point(e)
    const st = stateRef.current
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, { x, y })

    if (pinchRef.current && ptrs.current.size >= 2) {
      const [p1, p2] = [...ptrs.current.values()]
      const pc = pinchRef.current
      const k = clamp((pc.k * (Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1)) / pc.dist, K_MIN, K_MAX)
      const mx = (p1.x + p2.x) / 2
      const my = (p1.y + p2.y) / 2
      setView({ k, tx: mx - ((pc.mx - pc.tx) * k) / pc.k, ty: my - ((pc.my - pc.ty) * k) / pc.k })
      return
    }
    if (downRef.current && Math.hypot(x - downRef.current.x, y - downRef.current.y) > 4) downRef.current.moved = true

    const d = dragRef.current
    if (d) {
      const w = toWorld(x, y)
      const nx = w.x + d.dx
      const ny = w.y + d.dy
      posRef.current[d.id] = { x: nx, y: ny }
      d.members.forEach((m) => { posRef.current[m.id] = { x: m.x + (nx - d.start.x), y: m.y + (ny - d.start.y) } })
      st.hoverNode = d.id
      setTip(null)
      draw()
      return
    }
    const pan = panRef.current
    if (pan) {
      if (downRef.current?.moved) { setTip(null); setView({ k: viewRef.current.k, tx: pan.tx + (x - pan.x), ty: pan.ty + (y - pan.y) }) }
      return
    }
    const w = toWorld(x, y)
    const n = nodeAt(model, posRef.current, w.x, w.y, scaleOf())
    const ed = n ? null : edgeAt(model, posRef.current, w.x, w.y)
    if (n?.id !== st.hoverNode || ed !== st.hoverEdge) {
      st.hoverNode = n ? n.id : null
      st.hoverEdge = ed
      draw()
    }
    canvasRef.current.style.cursor = n ? 'grab' : ed ? 'pointer' : 'default'
    if (n) setTip({ x, y, lines: [`@${n.id}`, n.name !== n.id ? n.name : null, `${n.total} interactions on shown links`, n.common ? 'Talks with 2+ handles' : null, 'Click: profile · Drag: move'].filter(Boolean) })
    else if (ed) {
      setTip({ x, y, lines: [`@${ed.a} ↔ @${ed.b}`, `${ed.total} total: ${ed.replies} replies, ${ed.mentions} mentions, ${ed.reposts} reposts`, `${ed.hostile} ${stanceLabel('Hostile')} / ${ed.friendly} ${stanceLabel('Friendly')} / ${ed.neutral} ${stanceLabel('Neutral')}`, 'Click: explain these interactions'] })
    } else setTip(null)
  }

  const onUp = (e) => {
    ptrs.current.delete(e.pointerId)
    if (ptrs.current.size < 2) pinchRef.current = null
    const down = downRef.current
    downRef.current = null
    if (down && !down.moved) {  // a click, not a drag
      if (down.nodeId) onNodeClick?.(down.nodeId)
      else {
        const ed = edgeAt(model, posRef.current, down.wx, down.wy)
        if (ed) onEdgeClick?.(ed.a, ed.b)
      }
    }
    dragRef.current = null
    panRef.current = null
    canvasRef.current.releasePointerCapture?.(e.pointerId)
    canvasRef.current.style.cursor = 'default'
  }

  const onLeave = () => {
    stateRef.current.hoverNode = null
    stateRef.current.hoverEdge = null
    setTip(null)
    draw()
  }

  const shown = model.nodes.length - visible.length
  const colorFor = (t) => NODE_BORDER_COLORS[allTargets.indexOf(t) % NODE_BORDER_COLORS.length]
  const nodesOf = (t) => 1 + groupOf(model, t).length
  const canReport = visible.length >= 2

  return (
    <section className={`graph glass-card ${full ? 'graph--full' : ''}`}>
      <div className="graph__head">
        <div className="graph__headtext">
          <h3 className="graph__title"><i className="fa-solid fa-share-nodes" /> Interaction Network Graph</h3>
          {!full && (
            <p className="graph__sub">
              {visible.length} handle{visible.length > 1 ? 's' : ''} + up to {f.topN} interactors each ({shown} shown).
              Drag people or the background, scroll to zoom. Click a face for the profile, a number to read those interactions.
            </p>
          )}
        </div>
        <div className="graph__actions">
          <button type="button" className={`graph__btn ${panel ? 'graph__btn--on' : ''}`} onClick={() => setPanel((p) => !p)} aria-expanded={panel} aria-label="Filters">
            <i className="fa-solid fa-bars" /> <span>Filters</span>{f.active > 0 && <b className="graph__badge">{f.active}</b>}
          </button>
          <button type="button" className="graph__btn graph__btn--ai" onClick={onReport} disabled={!canReport} title={canReport ? 'AI summary of how the handles relate' : 'Needs 2+ visible handles'} aria-label="AI report">
            <i className="fa-solid fa-wand-magic-sparkles" /> <span>AI report</span>
          </button>
          <button type="button" className="graph__btn" onClick={onToggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'}>
            <i className={`fa-solid ${full ? 'fa-compress' : 'fa-expand'}`} /> <span>{full ? 'Exit' : 'Full screen'}</span>
          </button>
        </div>
      </div>

      <div className="graph__stage">
        {panel && (
          <aside className="gf" aria-label="Graph filters">
            <div className="gf__head">
              <b><i className="fa-solid fa-sliders" /> Graph filters</b>
              <button type="button" className="gf__x" onClick={() => setPanel(false)} aria-label="Close filters" title="Close"><i className="fa-solid fa-xmark" /></button>
            </div>

            <div className="gf__sec">
              <h4>Handles <small>untick to hide a handle and its people</small></h4>
              {allTargets.map((t) => (
                <label key={t} className={`gf__row ${f.hidden.has(t) ? 'gf__row--off' : ''}`}>
                  <input type="checkbox" checked={!f.hidden.has(t)} onChange={() => f.toggleHandle(t)} disabled={!f.hidden.has(t) && visible.length === 1} />
                  <span className="gf__swatch" style={{ background: colorFor(t) }} />
                  <span className="gf__name">@{t}</span>
                  {!f.hidden.has(t) && <small>{nodesOf(t)} nodes</small>}
                  <a className="gf__go" href={`https://x.com/${t}`} target="_blank" rel="noopener noreferrer" title={`Open @${t} on X`} onClick={(e) => e.stopPropagation()}>
                    <i className="fa-solid fa-arrow-up-right-from-square" />
                  </a>
                </label>
              ))}
            </div>

            <div className="gf__sec">
              <h4>Top interactors <small>also applies to the Top Interactors list</small></h4>
              <label className="gf__field">People per handle
                <select value={f.topN} onChange={(e) => f.setTopN(Number(e.target.value))}>{TOP_N_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}</select>
              </label>
              <label className="gf__field">At least this many interactions
                <select value={f.minInteractions} onChange={(e) => f.setMin(Number(e.target.value))}>{MIN_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}</select>
              </label>
              <label className={`gf__row ${visible.length < 2 ? 'gf__row--off' : ''}`} title="People who interact with 2 or more visible handles">
                <input type="checkbox" checked={f.commonOnly} disabled={visible.length < 2} onChange={(e) => f.setCommonOnly(e.target.checked)} />
                <span className="gf__ring" />
                <span className="gf__name">Common people only</span>
              </label>
              {visible.length < 2 && <small className="gf__hint">Common people need 2+ visible handles.</small>}
            </div>

            <div className="gf__sec">
              <h4>Tone <small>who speaks how to whom</small></h4>
              {SENT.map((s) => (
                <label key={s.key} className="gf__row" title={`${stanceLabel(s.value)}`}>
                  <input type="checkbox" checked={f.sent[s.key]} onChange={(e) => f.setSent((p) => ({ ...p, [s.key]: e.target.checked }))} />
                  <span className={`gf__line gf__line--${s.cls}`} />
                  <span className="gf__name">{stanceLabel(s.value)} ({s.cls === 'neutral' ? 'blue' : s.cls === 'hostile' ? 'red' : 'green'})</span>
                </label>
              ))}
            </div>

            <div className="gf__sec">
              <h4>Layout</h4>
              <div className="gf__seg">
                {LAYOUTS.map((l) => (
                  <button key={l.key} type="button" className={layout === l.key ? 'on' : ''} onClick={() => setLayout(l.key)} title={l.hint}>{l.label}</button>
                ))}
              </div>
              <small className="gf__hint">{LAYOUTS.find((l) => l.key === layout)?.hint}. People glide into place.</small>
            </div>

            <div className="gf__sec">
              <h4>Moving</h4>
              <label className="gf__row">
                <input type="checkbox" checked={groupDrag} onChange={(e) => setGroupDrag(e.target.checked)} />
                <span className="gf__name">Handle moves with its people</span>
              </label>
              <small className="gf__hint">Hold Shift while dragging a handle to do the opposite. People always move alone.</small>
            </div>

            <div className="gf__buttons">
              <button type="button" className="gf__ai" onClick={onReport} disabled={!canReport}><i className="fa-solid fa-wand-magic-sparkles" /> Analyze relations with AI</button>
              <button type="button" onClick={() => doLayout(true)}><i className="fa-solid fa-rotate-left" /> Reset layout</button>
              <button type="button" onClick={f.reset} disabled={!f.active}>Show everything</button>
            </div>
          </aside>
        )}

        <div className="graph__canvas-wrap" ref={wrapRef}>
          <canvas
            ref={canvasRef}
            className="graph__canvas"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerLeave={onLeave}
          />
          <div className="graph__zoom" role="group" aria-label="Zoom">
            <button type="button" onClick={() => zoomAt(sizeRef.current.width / 2, sizeRef.current.height / 2, 1.25)} aria-label="Zoom in"><i className="fa-solid fa-plus" /></button>
            <span>{zoomPct}%</span>
            <button type="button" onClick={() => zoomAt(sizeRef.current.width / 2, sizeRef.current.height / 2, 0.8)} aria-label="Zoom out"><i className="fa-solid fa-minus" /></button>
            <button type="button" onClick={fit} aria-label="Fit everything" title="Fit everything"><i className="fa-solid fa-maximize" /></button>
          </div>
          {tip && (
            <div className="graph__tip" style={{ left: Math.min(tip.x + 14, Math.max(8, sizeRef.current.width - 250)), top: Math.min(tip.y + 14, Math.max(8, sizeRef.current.height - 110)) }}>
              {tip.lines.map((l, i) => <div key={i} className={i === 0 ? 'graph__tip-head' : ''}>{l}</div>)}
            </div>
          )}
          {!model.edges.length && (
            <div className="graph__none">Nothing to draw with these filters. Open Filters and show more, or tick Replies / own actions / Direct A ↔ B.</div>
          )}
        </div>
      </div>

      <div className="graph__legend">
        <div><span className="graph__dot graph__dot--neutral" /> Blue link: {stanceLabel('Neutral')}</div>
        <div><span className="graph__dot graph__dot--hostile" /> Red link: {stanceLabel('Hostile')}</div>
        <div><span className="graph__dot graph__dot--friendly" /> Green link: {stanceLabel('Friendly')}</div>
        <div><span className="graph__ring" /> Yellow ring: talks with 2+ handles</div>
        <div><b className="graph__num">12</b> on a link / on a person = interactions</div>
      </div>
    </section>
  )
}
