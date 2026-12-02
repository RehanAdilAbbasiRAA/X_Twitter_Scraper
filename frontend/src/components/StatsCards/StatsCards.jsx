import { SOURCES } from '../../config/sources.js'
import './StatsCards.css'

const KIND_LABEL = { profile: 'profile', timeline: 'recent activity', replies: 'comment lists', retweeters: 'repost lists', search: 'A↔B searches' }

/** `data` = full result. `view` = rows after the "Show in result" toggles. */
export default function StatsCards({ data, view, stats, showSentiment = true, onPickFilter }) {
  const topTag = data.topics?.hashtags?.length ? data.topics.hashtags[0][0] : 'None Detected'
  const read = data.posts_scraped || {}
  const c = data.cache || {}
  const bySource = SOURCES.filter((s) => s.show && data.options?.[s.option])
    .map((s) => ({ ...s, n: view.filter((r) => (r.sources || []).includes(s.key)).length }))
  const readRan = data.options?.include_timeline || data.options?.fetch_replies || data.options?.fetch_retweeters
  const kinds = Object.entries(c.by_kind || {}).map(([k, n]) => `${n} ${KIND_LABEL[k] || k}`).join(' · ')

  return (
    <div className="stats">
      <div className="stats__card glass-card">
        <div className="stats__head"><span>Accounts analyzed</span><i className="fa-solid fa-users stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.targets.length}</div>
        <div className="stats__sub stats__sub--sky">{data.targets.map((t) => `@${t}`).join(', ')}</div>
      </div>

      <div className="stats__card glass-card stats__card--wide">
        <div className="stats__head"><span>What was found</span><i className="fa-solid fa-layer-group stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{view.length} <small>interactions</small></div>
        <div className="stats__sub">
          <b>Read:</b> {readRan
            ? data.targets.map((t) => `@${t}: newest ${read[t] ?? 0} items`).join(' · ')
            : 'no timeline needed (only Direct A↔B ran)'}
        </div>
        <div className="stats__sub"><b>Kinds:</b> {stats.mentions} mentions · {stats.replies} replies · {stats.reposts} reposts</div>
        <div className="stats__sub"><b>Found by:</b> {bySource.map((s) => `${s.label} ${s.n}`).join(' · ') || 'nothing'}</div>
      </div>

      {showSentiment && (
        <div className="stats__card glass-card">
          <div className="stats__head"><span>Sentiment</span><i className="fa-solid fa-chart-simple stats__icon stats__icon--rose" /></div>
          <div className="stats__pills">
            <button className="stats__pill stats__pill--hostile" onClick={() => onPickFilter?.('HOSTILE')} title="Show only hostile">{stats.hostile} Hostile</button>
            <button className="stats__pill stats__pill--friendly" onClick={() => onPickFilter?.('FRIENDLY')} title="Show only friendly">{stats.friendly} Friendly</button>
          </div>
          <div className="stats__sub">{stats.neutral} neutral. Reposts carry no stance.</div>
        </div>
      )}

      <div className="stats__card glass-card">
        <div className="stats__head"><span>Requests to X</span><i className="fa-solid fa-database stats__icon stats__icon--purple" /></div>
        <div className="stats__tag">{c.live_calls ?? 0} new · {c.cached_calls ?? 0} reused</div>
        <div className="stats__sub">
          New = asked X just now ({kinds || 'none'}). Reused = read from MongoDB. These count requests, not tweets.
          {c.failed > 0 && <b className="stats__fail"> {c.failed} failed: see the warnings above.</b>}
        </div>
        <div className="stats__sub">Top hashtag: {topTag}</div>
      </div>
    </div>
  )
}
