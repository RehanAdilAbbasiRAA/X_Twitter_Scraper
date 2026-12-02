/**
 * Group interaction rows under the post they belong to (same order as the account's profile page).
 * posts = data.posts  { handle: [ {id, date, text, url, is_retweet, rt_author, reply_to, reply_count, ...} ] }
 *
 * group = { id, post (meta or null), owner, own: [rows made by the owner on this item: mentions...],
 *           children: [rows by other people under it: comments, reposts], pseudo? }
 */
export function groupByPost(rows, posts) {
  const meta = new Map()
  const order = new Map()
  let n = 0
  Object.entries(posts || {}).forEach(([owner, list]) => list.forEach((p) => {
    meta.set(p.id, { ...p, owner })
    order.set(p.id, n++)
  }))

  const groups = new Map()
  const loose = []
  for (const r of rows) {
    if (!r.post_id) { loose.push(r); continue }
    if (!groups.has(r.post_id)) groups.set(r.post_id, { id: r.post_id, post: meta.get(r.post_id) || null, own: [], children: [] })
    groups.get(r.post_id)[r.id === r.post_id ? 'own' : 'children'].push(r)
  }

  const list = [...groups.values()].map((g) => {
    const first = g.own[0] || g.children[0]
    return {
      ...g,
      owner: g.post?.owner || (g.own[0] ? g.own[0].sender : first?.recipient),
      children: [...g.children].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    }
  })
  list.sort((a, b) => {
    const oa = order.has(a.id) ? order.get(a.id) : Infinity
    const ob = order.has(b.id) ? order.get(b.id) : Infinity
    return oa !== ob ? oa - ob : String(b.id).localeCompare(String(a.id))
  })
  if (loose.length) {
    list.push({ id: 'direct-ab', pseudo: true, post: null, owner: '', own: [],
      children: [...loose].sort((a, b) => b.timestamp.localeCompare(a.timestamp)) })
  }
  return list
}
