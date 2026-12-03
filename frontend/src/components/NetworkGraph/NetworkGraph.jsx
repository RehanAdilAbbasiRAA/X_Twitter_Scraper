import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiUrl } from '../../api/client.js'
import { NODE_BORDER_COLORS } from '../../utils/constants.js'
import { paint } from '../../utils/drawGraph.js'
import { edgeAt, groupOf, LAYOUTS, layoutNodes, nodeAt } from '../../utils/graph.js'
import { buildGraphModel } from '../../utils/interactors.js'
import './NetworkGraph.css'

const SENT = [
  { key: 'neutral', label: 'Neutral (blue)', cls: 'neutral' },
  { key: 'hostile', label: 'Hostile (red)', cls: 'hostile' },
  { key: 'friendly', label: 'Friendly (green)', cls: 'friendly' },
]
const MARGIN = 24

/**
 * Targets + their top-N interactors.
 *  - drag a person: moves alone. Drag a handle: moves its group (Shift = handle only, or untick "move group")
 *  - click a face: profile. Click a number on a link: read those interactions
 *  - side panel (hamburger): hide handles, common only, sentiment, layout
 */
export default function NetworkGraph({ data, topN, onNodeClick, onEdgeClick, full, onToggleFull }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const posRef = useRef({})
  const sizeRef = useRef({ width: 0, height: 0 })
  const stateRef = useRef({ hoverNode: null, hoverEdge: null, images: new Map() })
  const dragRef = useRef(null)
  const downRef = useRef(null)
  const rafRef = useRef(0)
  const [tip, setTip] = useState(null)

  const [panel, setPanel] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1000)
  const [layout, setLayout] = useState('cluster')
  const [hidden, setHidden] = useState(() => new Set())
  const [commonOnly, setCommonOnly] = useState(false)
  const [groupDrag, setGroupDrag] = useState(true)
  const [sent, setSent] = useState({ neutral: true, hostile: true, friendly: true })

  const allTargets = data.targets
  const visible = useMemo(() => allTargets.filter((t) => !hidden.has(t)), [allTargets, hidden])
  const rows = useMemo(
    () => data.interactions.filter((r) => sent[r.type === 'Repost' ? 'neutral' : (r.sentiment || 'Neutral').toLowerCase()] !== false),
    [data.interactions, sent],
  )
  const model = useMemo(
    () => buildGraphModel(rows, visible, topN, data.users || {}, { commonOnly, exclude: allTargets }),
    [rows, visible, topN, data.users, commonOnly, allTargets],
  )
  const scaleOf = () => (sizeRef.current.width < 560 ? 0.8 : 1)

  const draw = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current
      if (!canvas || !sizeRef.current.width) return
      const { width, height } = sizeRef.current
      paint(canvas.getContext('2d'), {
        width, height, model, pos: posRef.current, allTargets, state: stateRef.current, resolveUrl: apiUrl, scale: scaleOf(),
      })
    })
  }, [model, allTargets])

  // keep the canvas as big as its box (docking the panel / full screen / rotating the phone). Positions scale along.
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
    canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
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

  // new layout whenever the picture itself changes (data, filters, top-N, layout mode)
  const doLayout = useCallback(() => {
    measure()
    const { width, height } = sizeRef.current
    if (!width) return
    posRef.current = layoutNodes(model, visible, width, height, layout)
    draw()
  }, [model, visible, layout, measure, draw])
  useEffect(() => { doLayout() }, [doLayout])

  // avatars load async: redraw as each arrives
  useEffect(() => {
    model.nodes.forEach((n) => {
      const url = apiUrl(n.avatar)
      if (!url || stateRef.current.images.has(url)) return
      const img = new Image()
      img.onload = draw
      img.src = url
      stateRef.current.images.set(url, img)
    })
  }, [model, draw])

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  const point = (e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const onDown = (e) => {
    const { x, y } = point(e)
    const n = nodeAt(model, posRef.current, x, y, scaleOf())
    downRef.current = { x, y, moved: false, nodeId: n ? n.id : null }
    if (!n) return
    const p = posRef.current[n.id]
    const moveGroup = n.kind === 'target' && (groupDrag !== e.shiftKey)  // Shift flips the choice
    const members = moveGroup ? groupOf(model, n.id).map((id) => ({ id, x: posRef.current[id].x, y: posRef.current[id].y })) : []
    dragRef.current = { id: n.id, dx: p.x - x, dy: p.y - y, start: { x: p.x, y: p.y }, members }
    canvasRef.current.setPointerCapture(e.pointerId)
    canvasRef.current.style.cursor = 'grabbing'
  }

  const onMove = (e) => {
    const { x, y } = point(e)
    const st = stateRef.current
    if (downRef.current && Math.hypot(x - downRef.current.x, y - downRef.current.y) > 4) downRef.current.moved = true
    const d = dragRef.current
    if (d) {
      const { width, height } = sizeRef.current
      let nx = x + d.dx
      let ny = y + d.dy
      // keep the handle AND its group inside the picture
      let minX = MARGIN, maxX = width - MARGIN, minY = MARGIN, maxY = height - MARGIN
      d.members.forEach((m) => {
        minX = Math.max(minX, MARGIN + (d.start.x - m.x))
        maxX = Math.min(maxX, width - MARGIN + (d.start.x - m.x))
        minY = Math.max(minY, MARGIN + (d.start.y - m.y))
        maxY = Math.min(maxY, height - MARGIN + (d.start.y - m.y))
      })
      nx = Math.max(minX, Math.min(maxX, nx))
      ny = Math.max(minY, Math.min(maxY, ny))
      posRef.current[d.id] = { x: nx, y: ny }
      d.members.forEach((m) => { posRef.current[m.id] = { x: m.x + (nx - d.start.x), y: m.y + (ny - d.start.y) } })
      st.hoverNode = d.id
      setTip(null)
      draw()
      return
    }
    const n = nodeAt(model, posRef.current, x, y, scaleOf())
    const ed = n ? null : edgeAt(model, posRef.current, x, y)
    if (n?.id !== st.hoverNode || ed !== st.hoverEdge) {
      st.hoverNode = n ? n.id : null
      st.hoverEdge = ed
      draw()
    }
    canvasRef.current.style.cursor = n ? 'grab' : ed ? 'pointer' : 'default'
    if (n) setTip({ x, y, lines: [`@${n.id}`, n.name !== n.id ? n.name : null, `${n.total} interactions on shown links`, n.common ? 'Talks with 2+ handles' : null, 'Click: profile · Drag: move'].filter(Boolean) })
    else if (ed) {
      setTip({ x, y, lines: [`@${ed.a} ↔ @${ed.b}`, `${ed.total} total: ${ed.replies} replies, ${ed.mentions} mentions, ${ed.reposts} reposts`, `${ed.hostile} hostile / ${ed.friendly} friendly / ${ed.neutral} neutral`, 'Click: explain these interactions'] })
    } else setTip(null)
  }

  const onUp = (e) => {
    const down = downRef.current
    downRef.current = null
    if (down && !down.moved) {  // a click, not a drag
      if (down.nodeId) onNodeClick?.(down.nodeId)
      else {
        const ed = edgeAt(model, posRef.current, down.x, down.y)
        if (ed) onEdgeClick?.(ed.a, ed.b)
      }
    }
    if (dragRef.current) {
      canvasRef.current.releasePointerCapture?.(e.pointerId)
      dragRef.current = null
      canvasRef.current.style.cursor = 'grab'
    }
  }

  const onLeave = () => {
    stateRef.current.hoverNode = null
    stateRef.current.hoverEdge = null
    setTip(null)
    draw()
  }

  const toggleHandle = (t) => setHidden((prev) => {
    const n = new Set(prev)
    if (n.has(t)) n.delete(t)
    else if (allTargets.length - n.size > 1) n.add(t)  // always keep one visible
    return n
  })
  const resetFilters = () => { setHidden(new Set()); setCommonOnly(false); setSent({ neutral: true, hostile: true, friendly: true }) }
  const activeFilters = hidden.size + (commonOnly ? 1 : 0) + Object.values(sent).filter((v) => !v).length

  const shown = model.nodes.length - visible.length
  const colorFor = (t) => NODE_BORDER_COLORS[allTargets.indexOf(t) % NODE_BORDER_COLORS.length]
  const nodesOf = (t) => 1 + groupOf(model, t).length

  return (
    <section className={`graph glass-card ${full ? 'graph--full' : ''}`}>
      <div className="graph__head">
        <div className="graph__headtext">
          <h3 className="graph__title"><i className="fa-solid fa-share-nodes" /> Interaction Network Graph</h3>
          {!full && (
            <p className="graph__sub">
              {visible.length} handle{visible.length > 1 ? 's' : ''} + top {topN} interactors each ({shown} shown).
              Drag to move. Click a face for the profile, click a number to read those interactions.
            </p>
          )}
        </div>
        <div className="graph__actions">
          <button type="button" className={`graph__btn ${panel ? 'graph__btn--on' : ''}`} onClick={() => setPanel((p) => !p)} aria-expanded={panel} aria-label="Filters">
            <i className="fa-solid fa-bars" /> <span>Filters</span>{activeFilters > 0 && <b className="graph__badge">{activeFilters}</b>}
          </button>
          <button type="button" className="graph__btn" onClick={onToggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'}>
            <i className={`fa-solid ${full ? 'fa-compress' : 'fa-expand'}`} /> <span>{full ? 'Exit full screen' : 'Full screen'}</span>
          </button>
        </div>
      </div>

      <div className="graph__stage">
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
          {tip && (
            <div className="graph__tip" style={{ left: Math.min(tip.x + 14, Math.max(8, sizeRef.current.width - 250)), top: Math.min(tip.y + 14, Math.max(8, sizeRef.current.height - 110)) }}>
              {tip.lines.map((l, i) => <div key={i} className={i === 0 ? 'graph__tip-head' : ''}>{l}</div>)}
            </div>
          )}
          {!model.edges.length && (
            <div className="graph__none">Nothing to draw with these filters. Open Filters and show more, or tick Replies / own actions / Direct A ↔ B.</div>
          )}
        </div>

        {panel && (
          <aside className="gf" aria-label="Graph filters">
            <div className="gf__head">
              <b><i className="fa-solid fa-sliders" /> Graph filters</b>
              <button type="button" className="gf__x" onClick={() => setPanel(false)} aria-label="Close filters"><i className="fa-solid fa-xmark" /></button>
            </div>

            <div className="gf__sec">
              <h4>Handles <small>untick to hide a handle and its people</small></h4>
              {allTargets.map((t) => (
                <label key={t} className={`gf__row ${hidden.has(t) ? 'gf__row--off' : ''}`}>
                  <input type="checkbox" checked={!hidden.has(t)} onChange={() => toggleHandle(t)}
                    disabled={!hidden.has(t) && visible.length === 1} />
                  <span className="gf__swatch" style={{ background: colorFor(t) }} />
                  <span className="gf__name">@{t}</span>
                  {!hidden.has(t) && <small>{nodesOf(t)} nodes</small>}
                </label>
              ))}
            </div>

            <div className="gf__sec">
              <h4>Show</h4>
              <label className={`gf__row ${visible.length < 2 ? 'gf__row--off' : ''}`} title="People who interact with 2 or more visible handles">
                <input type="checkbox" checked={commonOnly} disabled={visible.length < 2} onChange={(e) => setCommonOnly(e.target.checked)} />
                <span className="gf__ring" />
                <span className="gf__name">Common people only</span>
              </label>
              {visible.length < 2 && <small className="gf__hint">Needs 2+ visible handles.</small>}
              {SENT.map((s) => (
                <label key={s.key} className="gf__row">
                  <input type="checkbox" checked={sent[s.key]} onChange={(e) => setSent((p) => ({ ...p, [s.key]: e.target.checked }))} />
                  <span className={`gf__line gf__line--${s.cls}`} />
                  <span className="gf__name">{s.label}</span>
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
              <small className="gf__hint">{LAYOUTS.find((l) => l.key === layout)?.hint}</small>
            </div>

            <div className="gf__sec">
              <h4>Moving</h4>
              <label className="gf__row">
                <input type="checkbox" checked={groupDrag} onChange={(e) => setGroupDrag(e.target.checked)} />
                <span className="gf__name">Handle moves with its people</span>
              </label>
              <small className="gf__hint">Hold Shift while dragging to do the opposite. People always move alone.</small>
            </div>

            <div className="gf__buttons">
              <button type="button" onClick={doLayout}><i className="fa-solid fa-rotate-left" /> Reset layout</button>
              <button type="button" onClick={resetFilters} disabled={!activeFilters}>Show everything</button>
            </div>
          </aside>
        )}
      </div>

      <div className="graph__legend">
        <div><span className="graph__dot graph__dot--neutral" /> Blue link: neutral</div>
        <div><span className="graph__dot graph__dot--hostile" /> Red link: hostile</div>
        <div><span className="graph__dot graph__dot--friendly" /> Green link: friendly</div>
        <div><span className="graph__ring" /> Yellow ring: talks with 2+ handles</div>
        <div><b className="graph__num">12</b> number on a link = interactions</div>
      </div>
    </section>
  )
}
