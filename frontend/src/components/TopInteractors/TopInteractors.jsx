import { apiUrl } from '../../api/client.js'
import { TOP_N_OPTIONS } from '../../utils/constants.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import { computeInteractors } from '../../utils/interactors.js'
import './TopInteractors.css'

function Row({ rank, e, users, showSentiment, onOpen }) {
  const u = users?.[e.username] || {}
  return (
    <li className="top__row">
      <span className="top__rank">{rank}</span>
      <img className="top__avatar" src={apiUrl(u.avatar)} alt="" loading="lazy" onError={(ev) => { ev.currentTarget.style.visibility = 'hidden' }} />
      <div className="top__who">
        <button type="button" className="top__name" onClick={() => onOpen?.(e.username)} title="Open profile">@{e.username}</button>
        <small>{u.name && u.name !== e.username ? u.name : ' '}</small>
      </div>
      <div className="top__nums" title="replies, mentions and reposts with this account">
        {e.replies > 0 && <span>{e.replies} {e.replies > 1 ? 'replies' : 'reply'}</span>}
        {e.mentions > 0 && <span>{e.mentions} {e.mentions > 1 ? 'mentions' : 'mention'}</span>}
        {e.reposts > 0 && <span>{e.reposts} {e.reposts > 1 ? 'reposts' : 'repost'}</span>}
      </div>
      {showSentiment && <span className={`top__dot top__dot--${e.dominant}`} title={`${e.hostile} hostile / ${e.friendly} friendly / ${e.neutral} neutral`} />}
      <CopyButton text={`@${e.username}`} title="Copy @handle" />
      <b className="top__total">{e.total}</b>
    </li>
  )
}

/** Read-only view of data already fetched. Changing top-N = 0 requests. */
export default function TopInteractors({ data, topN, onTopNChange, showSentiment = true, onOpen, exclude = [], min = 1, commonOnly = false }) {
  const { top, common, totalInteractors } = computeInteractors(data.interactions, data.targets, topN, exclude, min)
  const empty = data.targets.every((t) => !top[t].length)

  return (
    <section className="top glass-card">
      <div className="top__head">
        <div>
          <h3 className="top__title"><i className="fa-solid fa-ranking-star" /> Top Interactors</h3>
          <p className="top__sub">Who interacts most with each handle (comments, mentions, reposts). Uses the same filters as the graph{min > 1 ? ` (at least ${min} interactions)` : ''}. No new requests.</p>
        </div>
        <label className="top__pick">
          Show top
          <select value={topN} onChange={(e) => onTopNChange(Number(e.target.value))}>
            {TOP_N_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>

      {empty ? (
        <p className="top__empty">
          No third-party interactors in this result. Tick <b>Replies</b> (or Reposts / Target's own actions) and run again.
        </p>
      ) : (
        <div className="top__grid">
          {!commonOnly && data.targets.map((t) => (
            <div key={t} className="top__col">
              <h4>@{t} <small>{totalInteractors[t]} interactors found</small></h4>
              <ol className="top__list">
                {top[t].map((e, i) => <Row key={e.username} rank={i + 1} e={e} users={data.users} showSentiment={showSentiment} onOpen={onOpen} />)}
                {!top[t].length && <li className="top__none">none</li>}
              </ol>
            </div>
          ))}
          {common.length > 0 && (
            <div className="top__col top__col--common">
              <h4>Common to 2+ targets <small>{common.length} shown</small></h4>
              <ol className="top__list">
                {common.map((e, i) => <Row key={e.username} rank={i + 1} e={e} users={data.users} showSentiment={showSentiment} onOpen={onOpen} />)}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
