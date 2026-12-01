import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiUrl } from '../../api/client.js'
import { CANVAS_HEIGHT } from '../../utils/constants.js'
import { paint } from '../../utils/drawGraph.js'
import { edgeAt, layoutNodes, nodeAt } from '../../utils/graph.js'
import { buildGraphModel } from '../../utils/interactors.js'
import './NetworkGraph.css'

/** Targets + their top-N interactors. Drag any node. Hover a node to isolate its links, hover a number for details. */
export default function NetworkGraph({ data, topN, onNodeClick, onEdgeClick }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const posRef = useRef({})
  const sizeRef = useRef({ width: 800, height: CANVAS_HEIGHT })
  const stateRef = useRef({ hoverNode: null, hoverEdge: null, images: new Map() })
  const dragRef = useRef(null)
  const downRef = useRef(null)  // pointer-down spot, to tell a click from a drag
  const rafRef = useRef(0)
  const [tip, setTip] = useState(null)

  const targets = data.targets
  const model = useMemo(
    () => buildGraphModel(data.interactions, targets, topN, data.users || {}),
    [data, targets, topN],
  )

  const draw = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      const { width, height } = sizeRef.current
      paint(canvas.getContext('2d'), {
        width, height, model, pos: posRef.current, targets, state: stateRef.current, resolveUrl: apiUrl,
      })
    })
  }, [model, targets])

  // size + layout (re-run when data / topN change or the window resizes)
  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return undefined
    const setup = () => {
      const width = wrap.clientWidth || 800
      const height = CANVAS_HEIGHT
      const dpr = window.devicePixelRatio || 1
      canvas.width = width * dpr
      canvas.height = height * dpr
      canvas.style.height = `${height}px`
      canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
      sizeRef.current = { width, height }
      posRef.current = layoutNodes(model, targets, width, height)
      draw()
    }
    setup()
    window.addEventListener('resize', setup)
    return () => window.removeEventListener('resize', setup)
  }, [model, targets, draw])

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
    const n = nodeAt(model, posRef.current, x, y)
    downRef.current = { x, y, moved: false, nodeId: n ? n.id : null }
    if (!n) return
    const p = posRef.current[n.id]
    dragRef.current = { id: n.id, dx: p.x - x, dy: p.y - y }
    canvasRef.current.setPointerCapture(e.pointerId)
    canvasRef.current.style.cursor = 'grabbing'
  }

  const onMove = (e) => {
    const { x, y } = point(e)
    const st = stateRef.current
    if (downRef.current && Math.hypot(x - downRef.current.x, y - downRef.current.y) > 4) downRef.current.moved = true
    if (dragRef.current) {
      const { width, height } = sizeRef.current
      const d = dragRef.current
      posRef.current[d.id] = {
        x: Math.max(20, Math.min(width - 20, x + d.dx)),
        y: Math.max(20, Math.min(height - 20, y + d.dy)),
      }
      st.hoverNode = d.id
      setTip(null)
      draw()
      return
    }
    const n = nodeAt(model, posRef.current, x, y)
    const ed = n ? null : edgeAt(model, posRef.current, x, y)
    if (n?.id !== st.hoverNode || ed !== st.hoverEdge) {
      st.hoverNode = n ? n.id : null
      st.hoverEdge = ed
      draw()
    }
    canvasRef.current.style.cursor = n ? 'grab' : ed ? 'pointer' : 'default'
    if (n) setTip({ x, y, lines: [`@${n.id}`, n.name !== n.id ? n.name : null, `${n.total} interactions on shown links`, 'Click: profile · Drag: move'].filter(Boolean) })
    else if (ed) {
      setTip({
        x, y,
        lines: [
          `@${ed.a} \u2194 @${ed.b}`,
          `${ed.total} total: ${ed.replies} replies, ${ed.mentions} mentions, ${ed.retweets} retweets`,
          `${ed.hostile} hostile / ${ed.friendly} friendly / ${ed.neutral} neutral`,
          'Click: explain these interactions',
        ],
      })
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

  const shown = model.nodes.length - targets.length
  return (
    <section className="graph glass-card">
      <div className="graph__head">
        <div>
          <h3 className="graph__title"><i className="fa-solid fa-share-nodes" /> Interaction Network Graph</h3>
          <p className="graph__sub">
            {targets.length} target{targets.length > 1 ? 's' : ''} + top {topN} interactors each ({shown} shown).
            Drag nodes. Click a face for the profile, click a number to read those interactions.
          </p>
        </div>
        <span className="graph__tag">Click · Drag</span>
      </div>

      <div className="graph__canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="graph__canvas"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onLeave}
        />
        {tip && (
          <div className="graph__tip" style={{ left: Math.min(tip.x + 14, sizeRef.current.width - 240), top: tip.y + 14 }}>
            {tip.lines.map((l, i) => <div key={i} className={i === 0 ? 'graph__tip-head' : ''}>{l}</div>)}
          </div>
        )}
        {!model.edges.length && (
          <div className="graph__none">No interactions to draw yet. Tick Replies / own activity / Direct A ↔ B.</div>
        )}
      </div>

      <div className="graph__legend">
        <div><span className="graph__dot graph__dot--hostile" /> Dominant Hostile</div>
        <div><span className="graph__dot graph__dot--friendly" /> Dominant Friendly</div>
        <div><span className="graph__dot graph__dot--neutral" /> Neutral / Mixed</div>
        <div><span className="graph__ring" /> Talks with 2+ targets</div>
      </div>
    </section>
  )
}
