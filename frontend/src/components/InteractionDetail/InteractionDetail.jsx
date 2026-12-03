import { useState } from 'react'
import { describe, originalPostUrl, sentimentNote } from '../../utils/describe.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import './InteractionDetail.css'

/** Everything that happened between two accounts, each one explained, with the full tweet text. */
export default function InteractionDetail({ a, b, rows, showSentiment = true, onClose, onShowInLogs, inDrawer = false }) {
  const [dir, setDir] = useState('')
  const ab = rows.filter((r) => r.sender === a).length
  const ba = rows.filter((r) => r.sender === b).length
  const shown = dir ? rows.filter((r) => r.sender === dir) : rows
  const count = (t) => shown.filter((r) => r.type === t).length
  const sorted = [...shown].sort((x, y) => y.timestamp.localeCompare(x.timestamp))

  return (
    <section className="idet glass-card">
      <div className="idet__head">
        <div>
          <h3 className="idet__title"><i className="fa-solid fa-right-left" /> @{a} ↔ @{b}: {shown.length} interaction{shown.length !== 1 ? 's' : ''}</h3>
          <p className="idet__sub">
            {count('Reply')} replies · {count('Mention')} mentions · {count('Repost')} reposts
          </p>
        </div>
        <button className="idet__x" onClick={onClose} aria-label="Close" title="Close"><i className="fa-solid fa-xmark" /></button>
      </div>

      {!inDrawer && (
        <div className="idet__actions">
          <button className="idet__btn" onClick={() => onShowInLogs([a, b])}><i className="fa-solid fa-table-list" /> Open in logs</button>
        </div>
      )}

      <div className="idet__tabs">
        <button className={dir === '' ? 'on' : ''} onClick={() => setDir('')}>Both ways ({rows.length})</button>
        <button className={dir === a ? 'on' : ''} onClick={() => setDir(a)}>@{a} → @{b} ({ab})</button>
        <button className={dir === b ? 'on' : ''} onClick={() => setDir(b)}>@{b} → @{a} ({ba})</button>
      </div>

      <ol className="idet__list">
        {sorted.map((r, i) => {
          const orig = originalPostUrl(r)
          return (
            <li key={`${r.id}-${r.sender}-${r.recipient}-${r.type}`} className="idet__item">
              <div className="idet__meta">
                <span className="idet__no">{i + 1}</span>
                <span className="idet__time">{r.timestamp.substring(0, 19).replace('T', ' ')}</span>
                <span className="idet__who">@{r.sender} <i className="fa-solid fa-arrow-right" /> @{r.recipient}</span>
                <span className={`idet__chip idet__chip--${r.type === 'Reply' ? 'reply' : r.type === 'Repost' ? 'rt' : 'men'}`}>{r.type}</span>
              </div>
              <p className="idet__explain">{describe(r)}</p>
              <blockquote className="idet__text">{r.content || '(no text)'}</blockquote>
              <div className="idet__foot">
                {showSentiment && <span className={`idet__sent idet__sent--${(r.sentiment || 'Neutral').toLowerCase()}`}>{sentimentNote(r)}</span>}
                <span className="idet__links">
                  <a href={r.tweet_url} target="_blank" rel="noopener noreferrer">Open tweet</a>
                  {orig && <a href={orig} target="_blank" rel="noopener noreferrer">Open original post</a>}
                  <CopyButton text={r.content} label="Copy text" title="Copy tweet text" />
                </span>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
