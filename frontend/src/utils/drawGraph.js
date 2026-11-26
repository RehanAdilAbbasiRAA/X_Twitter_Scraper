import { NODE_RADIUS } from './constants.js'
import { getEdgeColor, messagesBetween } from './graph.js'

function drawEdges(ctx, nodes, interactions) {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i]
      const b = nodes[j]
      const msgs = messagesBetween(interactions, a, b)
      if (!msgs.length) continue

      const color = getEdgeColor(msgs)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.strokeStyle = color
      ctx.lineWidth = Math.min(6, 2 + msgs.length * 0.15)
      ctx.stroke()

      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(mx - 22, my - 10, 44, 20)
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.strokeRect(mx - 22, my - 10, 44, 20)
      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${msgs.length}m`, mx, my + 4)
    }
  }
}

function drawNode(ctx, node, img) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  if (img) {
    ctx.drawImage(img, node.x - NODE_RADIUS, node.y - NODE_RADIUS, NODE_RADIUS * 2, NODE_RADIUS * 2)
  } else {
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(node.x - NODE_RADIUS, node.y - NODE_RADIUS, NODE_RADIUS * 2, NODE_RADIUS * 2)
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 14px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(node.name.substring(1, 3).toUpperCase(), node.x, node.y + 5)
  }
  ctx.restore()

  ctx.beginPath()
  ctx.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2)
  ctx.lineWidth = 3
  ctx.strokeStyle = node.color
  ctx.stroke()

  ctx.fillStyle = '#0f172a'
  ctx.fillRect(node.x - 50, node.y + NODE_RADIUS + 6, 100, 20)
  ctx.lineWidth = 1
  ctx.strokeStyle = '#334155'
  ctx.strokeRect(node.x - 50, node.y + NODE_RADIUS + 6, 100, 20)
  ctx.fillStyle = '#f1f5f9'
  ctx.font = 'bold 10px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(node.name, node.x, node.y + NODE_RADIUS + 20)
}

/**
 * Draw edges, then nodes. Avatars load async, so each node is drawn
 * once immediately (placeholder) and again when its image arrives.
 * Returns a cancel fn (call on effect cleanup).
 */
export function drawGraph(ctx, { nodes, interactions, avatars, resolveUrl }) {
  let cancelled = false
  drawEdges(ctx, nodes, interactions)

  nodes.forEach((node) => {
    const src = avatars?.[node.key]
    if (!src) return drawNode(ctx, node, null)
    const img = new Image()
    img.onload = () => !cancelled && drawNode(ctx, node, img)
    img.onerror = () => !cancelled && drawNode(ctx, node, null)
    img.src = resolveUrl(src)
  })

  return () => { cancelled = true }
}
