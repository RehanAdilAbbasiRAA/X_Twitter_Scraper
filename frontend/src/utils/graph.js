import { NODE_BORDER_COLORS } from './constants.js'

export const radiusOf = (node) =>
  node.kind === 'target' ? 32 : Math.max(14, Math.min(24, 12 + Math.sqrt(node.total) * 1.6))

export const colorOf = (node, targets) =>
  node.kind === 'target' ? NODE_BORDER_COLORS[targets.indexOf(node.id) % NODE_BORDER_COLORS.length] : '#64748b'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

/** Start positions: targets on an ellipse, each target's interactors fanned out behind it. User drags from here. */
export function layoutNodes(model, targets, width, height) {
  const cx = width / 2
  const cy = height / 2
  const m = 40
  const pos = {}
  const k = targets.length
  const rx = k === 1 ? 0 : width * (k === 2 ? 0.22 : 0.2)
  const ry = k === 1 ? 0 : height * (k === 2 ? 0.0 : 0.2)
  targets.forEach((t, i) => {
    const a = k === 2 ? (i === 0 ? Math.PI : 0) : (i / k) * 2 * Math.PI - Math.PI / 2
    pos[t] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }
  })

  const byAnchor = {}
  model.nodes.filter((n) => n.kind === 'interactor').forEach((n) => {
    const a = n.anchors.length ? n.anchors : []
    if (a.length >= 2) {
      const mx = a.reduce((s, t) => s + pos[t].x, 0) / a.length
      const my = a.reduce((s, t) => s + pos[t].y, 0) / a.length
      ;(byAnchor.__common ||= []).push({ n, mx, my })
    } else {
      ;(byAnchor[a[0]] ||= []).push(n)
    }
  })

  targets.forEach((t) => {
    const list = byAnchor[t] || []
    const base = k === 1 ? -Math.PI / 2 : Math.atan2(pos[t].y - cy, pos[t].x - cx)
    const spread = k === 1 ? 2 * Math.PI : Math.PI * 1.05
    const dist = Math.min(width, height) * (k === 1 ? 0.36 : 0.3)
    list.forEach((n, i) => {
      const ang = k === 1 ? base + (i / Math.max(1, list.length)) * spread : base + spread * ((i + 0.5) / list.length - 0.5)
      const d = dist + (i % 2) * 34
      pos[n.id] = { x: clamp(pos[t].x + d * Math.cos(ang), m, width - m), y: clamp(pos[t].y + d * Math.sin(ang), m, height - m) }
    })
  })
  const commons = byAnchor.__common || []
  commons.forEach(({ n, mx, my }, i) => {
    const off = (i - (commons.length - 1) / 2) * 46
    pos[n.id] = { x: clamp(mx, m, width - m), y: clamp(my + off, m, height - m) }
  })
  return pos
}

export function nodeAt(model, pos, x, y) {
  for (let i = model.nodes.length - 1; i >= 0; i--) {
    const n = model.nodes[i]
    const p = pos[n.id]
    if (p && Math.hypot(p.x - x, p.y - y) <= radiusOf(n) + 3) return n
  }
  return null
}

export function edgeAt(model, pos, x, y) {
  for (const e of model.edges) {
    const a = pos[e.a]
    const b = pos[e.b]
    if (!a || !b) continue
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    if (Math.abs(x - mx) <= 26 && Math.abs(y - my) <= 11) return e
  }
  return null
}
