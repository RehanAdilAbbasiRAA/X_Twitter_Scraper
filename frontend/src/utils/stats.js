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
    const okSearch = i.content.toLowerCase().includes(q) || i.sender.toLowerCase().includes(q)
    return okFilter && okSearch
  })
}
