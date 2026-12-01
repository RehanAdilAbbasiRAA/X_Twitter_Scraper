import { SOURCES } from '../../config/sources.js'
import './StatsCards.css'

/** `data` = full result (posts_scraped, options). `view` = rows after the result toggles. */
export default function StatsCards({ data, view, stats, showSentiment = true, onPickFilter }) {
  const topTag = data.topics?.hashtags?.length ? data.topics.hashtags[0][0] : 'None Detected'
  const posts = data.posts_scraped || {}
  const postsTotal = Object.values(posts).reduce((a, b) => a + b, 0)
  const c = data.cache || {}
  const bySource = SOURCES.filter((s) => s.show && data.options?.[s.option])
    .map((s) => ({ ...s, n: view.filter((r) => (r.sources || []).includes(s.key)).length }))
  const postsRan = data.options?.include_timeline || data.options?.fetch_replies || data.options?.fetch_retweeters

  return (
    <div className="stats">
      <div className="stats__card glass-card">
        <div className="stats__head"><span>Analyzed Target Nodes</span><i className="fa-solid fa-users stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.targets.length} Accounts</div>
        <div className="stats__sub stats__sub--sky">{data.targets.map((t) => `@${t}`).join(', ')}</div>
        <div className="stats__sub">Direct links between them are drawn on the graph.</div>
      </div>

      <div className="stats__card glass-card stats__card--wide">
        <div className="stats__head"><span>Collected Volume</span><i className="fa-solid fa-layer-group stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{view.length} <small>interactions</small></div>
        <div className="stats__sub">
          Timeline items read: {postsRan
            ? data.targets.map((t) => `@${t} ${posts[t] ?? 0}`).join(' · ') + ` (${postsTotal} total)`
            : '0, not needed (only Direct A ↔ B ran)'}
        </div>
        <div className="stats__sub">By type: {stats.replies} replies · {stats.mentions} mentions · {stats.retweets} reposts</div>
        <div className="stats__sub">
          From: {bySource.map((s) => `${s.label} ${s.n}`).join(' · ') || 'nothing'}
        </div>
      </div>

      {showSentiment && (
        <div className="stats__card glass-card">
          <div className="stats__head"><span>Sentiment Index</span><i className="fa-solid fa-chart-simple stats__icon stats__icon--rose" /></div>
          <div className="stats__pills">
            <button className="stats__pill stats__pill--hostile" onClick={() => onPickFilter?.('HOSTILE')} title="Show only hostile">{stats.hostile} Hostile</button>
            <button className="stats__pill stats__pill--friendly" onClick={() => onPickFilter?.('FRIENDLY')} title="Show only friendly">{stats.friendly} Friendly</button>
          </div>
          <div className="stats__sub">{stats.neutral} Neutral (reposts have no stance)</div>
        </div>
      )}

      <div className="stats__card glass-card">
        <div className="stats__head"><span>Data Source</span><i className="fa-solid fa-database stats__icon stats__icon--purple" /></div>
        <div className="stats__tag">{c.live_calls ?? 0} live · {c.cached_calls ?? 0} cached</div>
        <div className="stats__sub">Live = asked X. Cached = read from MongoDB.</div>
        <div className="stats__sub">Top hashtag: {topTag}</div>
      </div>
    </div>
  )
}
