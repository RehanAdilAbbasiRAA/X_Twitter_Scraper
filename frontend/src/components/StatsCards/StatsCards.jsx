import { SOURCES } from '../../config/sources.js'
import { STANCE } from '../../config/stance.js'
import { apiUrl } from '../../api/client.js'
import './StatsCards.css'

const STANCE_BOX = [
  { key: 'Hostile', field: 'hostile', cls: 'hostile', filter: 'HOSTILE' },
  { key: 'Friendly', field: 'friendly', cls: 'friendly', filter: 'FRIENDLY' },
  { key: 'Neutral', field: 'neutral', cls: 'neutral', filter: null },
]

/** `data` = full result. `view` = rows after the "Show in result" toggles. */
export default function StatsCards({ data, view, stats, showSentiment = true, onPickFilter }) {
  const topTag = data.topics?.hashtags?.length ? data.topics.hashtags[0][0] : null
  const read = data.posts_scraped || {}
  const bySource = SOURCES.filter((s) => s.show && data.options?.[s.option])
    .map((s) => ({ ...s, n: view.filter((r) => (r.sources || []).includes(s.key)).length }))
  const readRan = data.options?.include_timeline || data.options?.fetch_replies || data.options?.fetch_retweeters

  // what happened around each handle
  const perHandle = data.targets.map((t) => {
    const mine = view.filter((r) => r.sender === t || r.recipient === t)
    const n = (type) => mine.filter((r) => r.type === type).length
    return { t, items: read[t] ?? 0, total: mine.length, mentions: n('Mention'), replies: n('Reply'), reposts: n('Repost') }
  })

  return (
    <div className="stats">
      <div className="stats__card glass-card">
        <div className="stats__head"><span>Accounts analyzed</span><i className="fa-solid fa-users stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.targets.length}</div>
        <div className="stats__chips">
          {data.targets.map((t) => (
            <span key={t} className="stats__chip" title={`@${t}`}>
              <img src={apiUrl(data.avatars?.[t] || data.users?.[t]?.avatar)} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />@{t}
            </span>
          ))}
        </div>
        {topTag && <div className="stats__sub">Top hashtag: {topTag}</div>}
      </div>

      <div className="stats__card glass-card stats__card--wide">
        <div className="stats__head"><span>What was found</span><i className="fa-solid fa-layer-group stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{view.length} <small>interactions</small></div>
        <div className="stats__sub">{stats.mentions} mentions · {stats.replies} replies · {stats.reposts} reposts. Found by: {bySource.map((s) => `${s.label} ${s.n}`).join(' · ') || 'nothing'}</div>
        <table className="stats__table">
          <thead><tr><th>Account</th><th>{readRan ? 'Newest items read' : 'Items read'}</th><th>Interactions</th><th>Mentions</th><th>Replies</th><th>Reposts</th></tr></thead>
          <tbody>
            {perHandle.map((h) => (
              <tr key={h.t}>
                <td>@{h.t}</td>
                <td>{readRan ? h.items : '-'}</td>
                <td><b>{h.total}</b></td><td>{h.mentions}</td><td>{h.replies}</td><td>{h.reposts}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!readRan && <div className="stats__sub">Only Direct A ↔ B ran, so no timeline was read.</div>}
      </div>

      {showSentiment && (
        <div className="stats__card glass-card">
          <div className="stats__head"><span>Tone of the interactions</span><i className="fa-solid fa-chart-simple stats__icon stats__icon--rose" /></div>
          <div className="stats__boxes">
            {STANCE_BOX.map((b) => (
              <button
                key={b.key}
                className={`stats__box stats__box--${b.cls}`}
                onClick={() => b.filter && onPickFilter?.(b.filter)}
                disabled={!b.filter}
                title={STANCE[b.key].hint}
              >
                <b>{stats[b.field]}</b>
                <span>{STANCE[b.key].label}</span>
              </button>
            ))}
          </div>
          <div className="stats__sub">Tone = how the writer speaks to the account the tweet is aimed at. Click a box to filter the logs.</div>
        </div>
      )}
    </div>
  )
}
