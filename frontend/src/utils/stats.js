export function computeStats(interactions) {
  const count = (fn) => interactions.filter(fn).length
  return {
    replies: count((i) => i.type === 'Direct Reply'),
    mentions: count((i) => i.type === 'Mention'),
    retweets: count((i) => i.type === 'Retweet'),
    hostile: count((i) => i.sentiment === 'Hostile'),
    friendly: count((i) => i.sentiment === 'Friendly'),
    neutral: count((i) => i.sentiment === 'Neutral'),
  }
}

export function filterLogs(interactions, filter, searchTerm) {
  const q = searchTerm.toLowerCase()
  return interactions.filter((i) => {
    const okFilter =
      filter === 'ALL' ||
      (filter === 'DIRECT REPLY' && i.type === 'Direct Reply') ||
      (filter === 'MENTION' && i.type === 'Mention') ||
      (filter === 'RETWEET' && i.type === 'Retweet') ||
      (filter === 'HOSTILE' && i.sentiment === 'Hostile') ||
      (filter === 'FRIENDLY' && i.sentiment === 'Friendly')
    const h = q.replace('@', '')
    const okSearch = !q || i.content.toLowerCase().includes(q) || i.sender.includes(h) || i.recipient.includes(h)
    return okFilter && okSearch
  })
}

/** handles: [] = all rows, [a] = anything involving a, [a, b] = only a <-> b. */
export function filterByHandles(rows, handles) {
  if (!handles?.length) return rows
  if (handles.length === 1) return rows.filter((r) => r.sender === handles[0] || r.recipient === handles[0])
  const [a, b] = handles
  return rows.filter((r) => (r.sender === a && r.recipient === b) || (r.sender === b && r.recipient === a))
}

/** direction 'a>b' = only rows where a is sender and b is recipient. */
export function filterByDirection(rows, direction) {
  if (!direction) return rows
  const [a, b] = direction.split('>')
  return rows.filter((r) => r.sender === a && r.recipient === b)
}
