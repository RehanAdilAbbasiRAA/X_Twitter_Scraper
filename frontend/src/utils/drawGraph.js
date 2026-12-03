import { EDGE_COLORS } from './constants.js'
import { colorOf, edgeGeom, radiusOf } from './graph.js'

const AMBER = '#fbbf24'

const hueOf = (id) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return h }

function pill(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * Paint one frame.
 * link colour = sentiment (blue neutral, red hostile, green friendly). yellow ring = talks with 2+ handles.
 * state = { hoverNode, hoverEdge, images }
 */
export function paint(ctx, { width, height, model, pos, allTargets, state, resolveUrl, scale = 1 }) {
  const focus = state.hoverNode
  const linked = new Set()
  if (focus) model.edges.forEach((e) => { if (e.a === focus) linked.add(e.b); if (e.b === focus) linked.add(e.a) })
  const crowded = model.nodes.length > 45

  // ---- links
  model.edges.forEach((e) => {
    const a = pos[e.a]
    const b = pos[e.b]
    if (!a || !b) return
    const dim = focus && e.a !== focus && e.b !== focus
    const hot = state.hoverEdge === e || (focus && !dim)
    const color = EDGE_COLORS[e.dominant] || EDGE_COLORS.none
    const g = edgeGeom(a, b)
    ctx.globalAlpha = dim ? 0.12 : hot ? 1 : 0.7
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.quadraticCurveTo(g.cx, g.cy, b.x, b.y)
    ctx.strokeStyle = color
    ctx.lineWidth = (hot ? 1 : 0) + Math.min(6, 1.4 + Math.log2(e.total + 1) * 0.9)
    ctx.lineCap = 'round'
    if (hot) { ctx.shadowColor = color; ctx.shadowBlur = 10 }
    ctx.stroke()
    ctx.shadowBlur = 0
  })
  ctx.globalAlpha = 1

  // ---- count pills (on top of links)
  ctx.font = 'bold 11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  model.edges.forEach((e) => {
    const a = pos[e.a]
    const b = pos[e.b]
    if (!a || !b) return
    const dim = focus && e.a !== focus && e.b !== focus
    if (crowded && !state.hoverEdge && dim) return
    const g = edgeGeom(a, b)
    const color = EDGE_COLORS[e.dominant] || EDGE_COLORS.none
    const label = String(e.total)
    const w = Math.max(24, 12 + label.length * 7)
    ctx.globalAlpha = dim ? 0.25 : 1
    pill(ctx, g.lx - w / 2, g.ly - 9, w, 18, 9)
    ctx.fillStyle = '#0b1220'
    ctx.fill()
    ctx.lineWidth = state.hoverEdge === e ? 2 : 1.2
    ctx.strokeStyle = state.hoverEdge === e ? '#f8fafc' : color
    ctx.stroke()
    ctx.fillStyle = '#f8fafc'
    ctx.fillText(label, g.lx, g.ly + 0.5)
  })
  ctx.globalAlpha = 1

  // ---- nodes
  model.nodes.forEach((n) => {
    const p = pos[n.id]
    if (!p) return
    const r = radiusOf(n, scale)
    const dim = focus && n.id !== focus && !linked.has(n.id)
    const isT = n.kind === 'target'
    const ring = n.common && !isT ? AMBER : colorOf(n, allTargets)
    ctx.globalAlpha = dim ? 0.28 : 1

    if (isT || n.common) {  // soft halo
      ctx.beginPath()
      ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2)
      ctx.fillStyle = `${ring}22`
      ctx.fill()
    }

    const img = state.images.get(resolveUrl(n.avatar))
    ctx.save()
    ctx.beginPath()
    ctx.arc(p.x, p.y, r - 1.5, 0, Math.PI * 2)
    ctx.clip()
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, p.x - r, p.y - r, r * 2, r * 2)
    } else {
      // no photo: a soft coloured badge with the first two letters (colour is stable per account)
      const hue = hueOf(n.id)
      const grad = ctx.createLinearGradient(p.x - r, p.y - r, p.x + r, p.y + r)
      grad.addColorStop(0, `hsl(${hue}, 62%, ${isT ? 46 : 42}%)`)
      grad.addColorStop(1, `hsl(${(hue + 40) % 360}, 58%, 24%)`)
      ctx.fillStyle = grad
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.font = `700 ${Math.round(r * 0.66)}px system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(n.id.substring(0, 2).toUpperCase(), p.x, p.y + 1)
    }
    ctx.restore()

    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.lineWidth = isT ? 3.5 : n.common ? 3 : 2
    ctx.strokeStyle = ring
    if (isT || n.common) { ctx.shadowColor = ring; ctx.shadowBlur = 14 }
    ctx.stroke()
    ctx.shadowBlur = 0

    // small count badge on people (how many interactions are drawn on their links)
    if (!isT && n.total > 0 && (!crowded || n.id === focus || linked.has(n.id))) {
      const bx = p.x + r * 0.78
      const by = p.y - r * 0.78
      const txt = String(n.total)
      const bw = Math.max(15, 8 + txt.length * 6)
      pill(ctx, bx - bw / 2, by - 8, bw, 16, 8)
      ctx.fillStyle = ring === AMBER ? AMBER : '#0ea5e9'
      ctx.fill()
      ctx.fillStyle = '#020617'
      ctx.font = 'bold 9.5px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(txt, bx, by + 0.5)
    }

    // label: always for handles; for the rest only when there is room or the node is in focus
    const showLabel = isT || !crowded || n.id === focus || linked.has(n.id)
    if (showLabel) {
      const label = `@${n.id}`
      ctx.font = `${isT ? 'bold 12px' : '600 10.5px'} system-ui, sans-serif`
      const tw = Math.min(150, ctx.measureText(label).width + 16)
      const y = p.y + r + 6
      pill(ctx, p.x - tw / 2, y, tw, isT ? 20 : 17, isT ? 10 : 8.5)
      ctx.fillStyle = 'rgba(11, 18, 32, 0.92)'
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = isT ? ring : '#334155'
      ctx.stroke()
      ctx.fillStyle = '#f1f5f9'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, p.x, y + (isT ? 10.5 : 9), 138)
    }
  })
  ctx.globalAlpha = 1
}
