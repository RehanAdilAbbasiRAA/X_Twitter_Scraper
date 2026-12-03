import { NODE_BORDER_COLORS } from './constants.js'

export const LAYOUTS = [
  { key: 'cluster', label: 'Clusters', hint: 'Each handle in the middle of its own group' },
  { key: 'columns', label: 'Columns', hint: 'One column per handle, its people underneath' },
  { key: 'rows', label: 'Rows', hint: 'One row per handle, its people to the right' },
]

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export const radiusOf = (node, scale = 1) =>
  (node.kind === 'target' ? 30 : clamp(11 + Math.sqrt(node.total) * 1.4, 13, 22)) * scale

export const colorOf = (node, allTargets) =>
  node.kind === 'target' ? NODE_BORDER_COLORS[allTargets.indexOf(node.id) % NODE_BORDER_COLORS.length] : '#64748b'

/** Nodes that move together with a handle: interactors that belong ONLY to it. */
export const groupOf = (model, targetId) =>
  model.nodes.filter((n) => n.kind === 'interactor' && n.anchors.length === 1 && n.anchors[0] === targetId).map((n) => n.id)

/* ---------------- layouts ---------------- */

function clusterLayout(model, targets, width, height) {
  const cx = width / 2
  const cy = height / 2
  const m = 40
  const pos = {}
  const k = targets.length
  const rx = k === 1 ? 0 : width * (k === 2 ? 0.24 : 0.22)
  const ry = k === 1 ? 0 : height * (k === 2 ? 0.0 : 0.22)
  targets.forEach((t, i) => {
    const a = k === 2 ? (i === 0 ? Math.PI : 0) : (i / k) * 2 * Math.PI - Math.PI / 2
    pos[t] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }
  })

  const byAnchor = {}
  const commons = []
  model.nodes.filter((n) => n.kind === 'interactor').forEach((n) => {
    if (n.anchors.length >= 2) {
      commons.push({ n, mx: n.anchors.reduce((s, t) => s + pos[t].x, 0) / n.anchors.length, my: n.anchors.reduce((s, t) => s + pos[t].y, 0) / n.anchors.length })
    } else (byAnchor[n.anchors[0]] ||= []).push(n)
  })

  targets.forEach((t) => {
    const list = byAnchor[t] || []
    const base = k === 1 ? -Math.PI / 2 : Math.atan2(pos[t].y - cy, pos[t].x - cx)
    const spread = k === 1 ? 2 * Math.PI : Math.PI * 1.1
    const dist = Math.min(width, height) * (k === 1 ? 0.36 : 0.3)
    list.forEach((n, i) => {
      const ang = k === 1 ? base + (i / Math.max(1, list.length)) * spread : base + spread * ((i + 0.5) / list.length - 0.5)
      const d = dist + (i % 2) * 34
      pos[n.id] = { x: clamp(pos[t].x + d * Math.cos(ang), m, width - m), y: clamp(pos[t].y + d * Math.sin(ang), m, height - m) }
    })
  })
  commons.forEach(({ n, mx, my }, i) => {
    const off = (i - (commons.length - 1) / 2) * 46
    pos[n.id] = { x: clamp(mx, m, width - m), y: clamp(my + off, m, height - m) }
  })
  return pos
}

/**
 * Handles spread along axis A, their people stacked along axis B (wrapping into sub-columns when they do not fit).
 * People who talk with 2+ handles sit in a shared band at the far end of axis B.
 */
function gridLayout(model, targets, A, B, { top, startGap, along, across, minGap }) {
  const k = targets.length
  const m = 34
  const slot = A / k
  const pos = {}
  targets.forEach((t, i) => { pos[t] = { a: slot * (i + 0.5), b: top } })

  const own = {}
  const commons = []
  model.nodes.filter((n) => n.kind === 'interactor').forEach((n) => {
    if (n.anchors.length >= 2) commons.push(n)
    else (own[n.anchors[0]] ||= []).push(n)
  })

  const perLine = Math.max(1, Math.floor((A - 2 * m) / minGap))
  const lines = commons.length ? Math.ceil(commons.length / perLine) : 0
  const bandSize = lines ? lines * (across + 6) + 18 : 0
  const start = top + startGap
  const cap = Math.max(1, Math.floor((B - start - bandSize - m) / along))

  targets.forEach((t, i) => {
    const list = own[t] || []
    const subs = Math.max(1, Math.ceil(list.length / cap))
    const subW = Math.min(across, (slot - 24) / subs)
    list.forEach((n, j) => {
      const s = Math.floor(j / cap)
      const r = j % cap
      pos[n.id] = { a: slot * (i + 0.5) + (s - (subs - 1) / 2) * subW, b: start + r * along + (s % 2 ? along / 2 : 0) }
    })
  })

  commons.forEach((n, j) => {
    const line = Math.floor(j / perLine)
    const inLine = Math.min(perLine, commons.length - line * perLine)
    const idx = j % perLine
    pos[n.id] = { a: ((idx + 0.5) * (A - 2 * m)) / inLine + m, b: B - m - 6 - line * (across + 6) }
  })
  return pos
}

export function layoutNodes(model, targets, width, height, mode = 'cluster') {
  if (!targets.length) return {}
  if (mode === 'columns') {
    const g = gridLayout(model, targets, width, height, { top: 52, startGap: 92, along: 52, across: 84, minGap: 120 })
    return Object.fromEntries(Object.entries(g).map(([id, p]) => [id, { x: p.a, y: p.b }]))
  }
  if (mode === 'rows') {
    const g = gridLayout(model, targets, height, width, { top: 74, startGap: 120, along: 118, across: 52, minGap: 56 })
    return Object.fromEntries(Object.entries(g).map(([id, p]) => [id, { x: p.b, y: p.a }]))
  }
  return clusterLayout(model, targets, width, height)
}

/* ---------------- geometry + hit tests ---------------- */

/** Slightly curved link. (cx, cy) = control point, (lx, ly) = where the count pill sits. */
export function edgeGeom(a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const off = Math.min(46, len * 0.11)
  const nx = (-dy / len) * off
  const ny = (dx / len) * off
  return { cx: (a.x + b.x) / 2 + nx, cy: (a.y + b.y) / 2 + ny, lx: (a.x + b.x) / 2 + nx * 0.5, ly: (a.y + b.y) / 2 + ny * 0.5 }
}

export function nodeAt(model, pos, x, y, scale = 1) {
  for (let i = model.nodes.length - 1; i >= 0; i--) {
    const n = model.nodes[i]
    const p = pos[n.id]
    if (p && Math.hypot(p.x - x, p.y - y) <= radiusOf(n, scale) + 4) return n
  }
  return null
}

export function edgeAt(model, pos, x, y) {
  for (const e of model.edges) {
    const a = pos[e.a]
    const b = pos[e.b]
    if (!a || !b) continue
    const g = edgeGeom(a, b)
    if (Math.abs(x - g.lx) <= 24 && Math.abs(y - g.ly) <= 12) return e
  }
  return null
}
