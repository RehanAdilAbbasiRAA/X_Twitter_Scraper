import { EDGE_COLORS } from './constants.js'
import { colorOf, radiusOf } from './graph.js'

/**
 * Paint one frame. `state` = { hoverNode, hoverEdge, images(Map url->Image) }.
 * Edge number = how many interactions are on that link (hover for the breakdown).
 */
export function paint(ctx, { width, height, model, pos, targets, state, resolveUrl }) {
  ctx.clearRect(0, 0, width, height)
  const focus = state.hoverNode
  const linked = new Set()
  if (focus) model.edges.forEach((e) => { if (e.a === focus) linked.add(e.b); if (e.b === focus) linked.add(e.a) })

  model.edges.forEach((e) => {
    const a = pos[e.a]
    const b = pos[e.b]
    if (!a || !b) return
    const dim = focus && e.a !== focus && e.b !== focus
    ctx.globalAlpha = dim ? 0.15 : 1
    const color = EDGE_COLORS[e.dominant] || EDGE_COLORS.none
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.strokeStyle = color
    ctx.lineWidth = Math.min(7, 1.5 + Math.log2(e.total + 1))
    ctx.stroke()

    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    const label = String(e.total)
    const w = Math.max(26, 12 + label.length * 7)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(mx - w / 2, my - 10, w, 20)
    ctx.strokeStyle = state.hoverEdge === e ? '#f8fafc' : color
    ctx.lineWidth = state.hoverEdge === e ? 2 : 1
    ctx.strokeRect(mx - w / 2, my - 10, w, 20)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 11px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, mx, my + 4)
  })
  ctx.globalAlpha = 1

  model.nodes.forEach((n) => {
    const p = pos[n.id]
    if (!p) return
    const r = radiusOf(n)
    const dim = focus && n.id !== focus && !linked.has(n.id)
    ctx.globalAlpha = dim ? 0.3 : 1

    const img = state.images.get(resolveUrl(n.avatar))
    ctx.save()
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.clip()
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, p.x - r, p.y - r, r * 2, r * 2)
    } else {
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2)
      ctx.fillStyle = '#38bdf8'
      ctx.font = `bold ${Math.round(r * 0.5)}px sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(n.id.substring(0, 2).toUpperCase(), p.x, p.y + r * 0.18)
    }
    ctx.restore()

    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.lineWidth = n.kind === 'target' ? 3 : n.common ? 3 : 2
    ctx.strokeStyle = n.common && n.kind !== 'target' ? '#f59e0b' : colorOf(n, targets)
    ctx.stroke()

    const label = `@${n.id}`
    ctx.font = `bold ${n.kind === 'target' ? 11 : 10}px sans-serif`
    const w = Math.min(130, ctx.measureText(label).width + 14)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(p.x - w / 2, p.y + r + 5, w, 18)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#334155'
    ctx.strokeRect(p.x - w / 2, p.y + r + 5, w, 18)
    ctx.fillStyle = '#f1f5f9'
    ctx.textAlign = 'center'
    ctx.fillText(label, p.x, p.y + r + 18, 120)
  })
  ctx.globalAlpha = 1
}
