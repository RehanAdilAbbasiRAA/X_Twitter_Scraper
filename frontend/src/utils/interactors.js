/**
 * Top interactors + graph model, computed in the browser from `interactions`.
 * Changing top-N costs 0 requests: it only re-reads data already fetched.
 *
 * interactor of target T = anyone (not a target) who is sender or recipient of a row whose other side is T.
 */
const blank = () => ({ total: 0, replies: 0, mentions: 0, reposts: 0, hostile: 0, friendly: 0, neutral: 0 })

function bump(c, row) {
  c.total += 1
  if (row.type === 'Reply') c.replies += 1
  else if (row.type === 'Repost') c.reposts += 1
  else c.mentions += 1
  const s = (row.sentiment || 'Neutral').toLowerCase()
  c[s in c ? s : 'neutral'] += 1
}

export function dominant(c) {
  if (c.hostile > c.friendly) return 'hostile'
  if (c.friendly > c.hostile) return 'friendly'
  return 'neutral'
}

export function computeInteractors(interactions, targets, topN, exclude = [], min = 1) {
  // exclude: accounts that are never interactors (all targets, even hidden ones)
  const tset = new Set([...targets, ...exclude])
  const per = Object.fromEntries(targets.map((t) => [t, new Map()]))
  for (const r of interactions) {
    if (r.sender === r.recipient) continue
    for (const t of targets) {
      const other = r.sender === t ? r.recipient : r.recipient === t ? r.sender : null
      if (!other || tset.has(other)) continue
      if (!per[t].has(other)) per[t].set(other, blank())
      bump(per[t].get(other), r)
    }
  }

  const top = {}
  const all = {}
  for (const t of targets) {
    all[t] = [...per[t].entries()].map(([username, c]) => ({ username, ...c, dominant: dominant(c) }))
      .sort((a, b) => b.total - a.total || a.username.localeCompare(b.username))
    top[t] = all[t].filter((e) => e.total >= min).slice(0, topN)
  }

  // common = talks with 2+ targets (computed over everyone, not only the top-N)
  const agg = new Map()
  if (targets.length >= 2) {
    for (const t of targets) {
      for (const e of all[t]) {
        if (!agg.has(e.username)) agg.set(e.username, { ...blank(), username: e.username, targets: [] })
        const a = agg.get(e.username)
        Object.keys(blank()).forEach((k) => { a[k] += e[k] })
        a.targets.push(t)
      }
    }
  }
  const common = [...agg.values()].filter((a) => a.targets.length >= 2 && a.total >= min)
    .map((a) => ({ ...a, dominant: dominant(a) }))
    .sort((a, b) => b.total - a.total).slice(0, Math.max(topN, 5))

  return { top, common, totalInteractors: Object.fromEntries(targets.map((t) => [t, all[t].length])) }
}

/** Nodes = targets + their top-N interactors (+ common). Edges = aggregated interactions between shown nodes. */
export function buildGraphModel(interactions, targets, topN, users = {}, opts = {}) {
  const { commonOnly = false, exclude = targets, min = 1 } = opts
  const { top, common } = computeInteractors(interactions, targets, topN, exclude, min)
  const tset = new Set(targets)
  const ids = [...targets]
  const anchors = {}
  const add = (u, t) => {
    if (!tset.has(u) && !ids.includes(u)) ids.push(u)
    if (!tset.has(u)) (anchors[u] ||= new Set()).add(t)
  }
  const commonNames = new Set(common.map((c) => c.username))
  targets.forEach((t) => top[t].forEach((e) => { if (!commonOnly || commonNames.has(e.username)) add(e.username, t) }))
  common.forEach((c) => c.targets.forEach((t) => add(c.username, t)))
  const shown = new Set(ids)

  const edgeMap = new Map()
  for (const r of interactions) {
    if (r.sender === r.recipient || !shown.has(r.sender) || !shown.has(r.recipient)) continue
    // an interactor<->interactor edge is noise: keep only edges that touch a target
    if (!tset.has(r.sender) && !tset.has(r.recipient)) continue
    const key = [r.sender, r.recipient].sort().join('|')
    if (!edgeMap.has(key)) edgeMap.set(key, { a: [r.sender, r.recipient].sort()[0], b: [r.sender, r.recipient].sort()[1], ...blank() })
    bump(edgeMap.get(key), r)
  }
  const edges = [...edgeMap.values()].map((e) => ({ ...e, dominant: dominant(e) }))
  const degree = {}
  edges.forEach((e) => { degree[e.a] = (degree[e.a] || 0) + e.total; degree[e.b] = (degree[e.b] || 0) + e.total })

  const commonSet = new Set(common.map((c) => c.username))
  const nodes = ids.map((id) => ({
    id,
    name: users[id]?.name || id,
    avatar: users[id]?.avatar || '',
    kind: tset.has(id) ? 'target' : 'interactor',
    common: commonSet.has(id),
    total: degree[id] || 0,
    anchors: [...(anchors[id] || [])],
  }))
  return { nodes, edges, top, common }
}
