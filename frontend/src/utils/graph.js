import { EDGE_COLORS, NODE_BORDER_COLORS } from './constants.js'

/** Place targets on a circle. */
export function buildNodes(targets, width, height) {
  const cx = width / 2
  const cy = height / 2
  const radius = Math.min(width, height) * 0.33
  return targets.map((target, idx) => {
    const angle = (idx / targets.length) * 2 * Math.PI - Math.PI / 2
    return {
      name: `@${target}`,
      key: target.toLowerCase(),
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
      color: NODE_BORDER_COLORS[idx % NODE_BORDER_COLORS.length],
    }
  })
}

/** All messages between two nodes, either direction. */
export function messagesBetween(interactions, a, b) {
  return interactions.filter(
    (m) => (m.sender === a.key && m.recipient === b.key) || (m.sender === b.key && m.recipient === a.key),
  )
}

export function getEdgeColor(msgs) {
  if (!msgs.length) return EDGE_COLORS.none
  const hostile = msgs.filter((m) => m.sentiment === 'Hostile').length
  const friendly = msgs.filter((m) => m.sentiment === 'Friendly').length
  if (hostile > friendly) return EDGE_COLORS.hostile
  if (friendly > hostile) return EDGE_COLORS.friendly
  return EDGE_COLORS.neutral
}
