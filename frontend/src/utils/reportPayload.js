/** Collected interactions -> what the AI report endpoint needs (counts + a few recent tweets per direction). */
const PER_DIRECTION = 12

export function buildReportPayload(rows, handles) {
  const pairs = []
  for (let i = 0; i < handles.length; i++) {
    for (let j = i + 1; j < handles.length; j++) {
      const a = handles[i]
      const b = handles[j]
      const between = rows.filter((r) => (r.sender === a && r.recipient === b) || (r.sender === b && r.recipient === a))
      const count = (f) => between.reduce((m, r) => { const k = f(r); m[k] = (m[k] || 0) + 1; return m }, {})
      const newest = (from) => between.filter((r) => r.sender === from && r.type !== 'Repost' && r.content)
        .sort((x, y) => y.timestamp.localeCompare(x.timestamp)).slice(0, PER_DIRECTION)
      pairs.push({
        a, b,
        a_to_b: between.filter((r) => r.sender === a).length,
        b_to_a: between.filter((r) => r.sender === b).length,
        types: count((r) => r.type),
        sentiments: count((r) => (r.type === 'Repost' ? 'Neutral' : r.sentiment || 'Neutral')),
        samples: [...newest(a), ...newest(b)].map((r) => ({ sender: r.sender, recipient: r.recipient, type: r.type, sentiment: r.sentiment || 'Neutral', text: (r.content || '').slice(0, 300) })),
      })
    }
  }
  return { handles, pairs }
}
