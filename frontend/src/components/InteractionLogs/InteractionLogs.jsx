import { Fragment, useState } from 'react'
import { describe, originalPostUrl, sentimentNote } from '../../utils/describe.js'
import { stanceLabel } from '../../config/stance.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import Pagination from '../Pagination/Pagination.jsx'
import PostThreads from '../PostThreads/PostThreads.jsx'
import '../PostThreads/PostThreads.css'
import './InteractionLogs.css'

const typeClass = (type) =>
  type === 'Reply' ? 'logs__chip--reply' : type === 'Repost' ? 'logs__chip--friendly' : 'logs__chip--other'
const sentimentClass = (s) =>
  s === 'Hostile' ? 'logs__chip--hostile' : s === 'Friendly' ? 'logs__chip--friendly' : 'logs__chip--neutral'
const keyOf = (i) => `${i.id}-${i.sender}-${i.recipient}-${i.type}`

/** `pager` = usePagination(rows). Click a row: full text + explanation opens right under it. */
export default function InteractionLogs({
  pager, onSelect,
  filter, onFilterChange, searchTerm, onSearchChange,
  filters, showSentiment = true,
  handles = [], onClearHandles, onPickHandle,
  directions = [], direction = '', onDirectionChange,
  mode = 'posts', onModeChange, groupPager,
}) {
  const [open, setOpen] = useState(null)
  const cols = showSentiment ? 8 : 7

  return (
    <section className="logs glass-card" id="logs">
      <div className="logs__toolbar">
        <h3 className="logs__title">
          <i className="fa-solid fa-filter" /> Network Interaction Logs ({pager.total})
          {mode === 'posts' ? ` in ${groupPager.total} posts: click a post to see what happened under it` : ' - click a row to read it in full'}
        </h3>
        <div className="logs__mode">
          <button className={mode === 'posts' ? 'on' : ''} onClick={() => onModeChange('posts')}>By post</button>
          <button className={mode === 'flat' ? 'on' : ''} onClick={() => onModeChange('flat')}>Flat list</button>
        </div>
        <div className="logs__controls">
          <input
            className="logs__search"
            type="text"
            placeholder="Search @handle or text..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {directions.length > 0 && (
            <select className="logs__dir" value={direction} onChange={(e) => onDirectionChange(e.target.value)} title="Who wrote to whom">
              <option value="">Direction: both ways</option>
              {directions.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          )}
          <div className="logs__filters">
            {filters.map((f) => (
              <button key={f} className={`logs__filter ${filter === f ? 'logs__filter--active' : ''}`} onClick={() => onFilterChange(f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {handles.length > 0 && (
        <div className="logs__chipbar">
          <i className="fa-solid fa-filter" /> Showing only {handles.length === 1 ? `@${handles[0]}` : `@${handles[0]} ↔ @${handles[1]}`}
          <button className="logs__clear" onClick={onClearHandles}><i className="fa-solid fa-xmark" /> Clear</button>
        </div>
      )}

      {mode === 'posts' && (
        <>
          <PostThreads pager={groupPager} showSentiment={showSentiment} onPickHandle={onPickHandle} />
          <Pagination pager={groupPager} />
        </>
      )}

      {mode === 'flat' && <div className="logs__scroll">
        <table className="logs__table">
          <thead>
            <tr>
              <th className="logs__num">#</th><th>Timestamp</th><th>Sender</th><th>Recipient</th><th>Type</th>
              <th>Captured Content Snippet</th>{showSentiment && <th>Sentiment</th>}<th className="logs__right">Action</th>
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.map((item, idx) => {
              const k = keyOf(item)
              const isOpen = open === k
              const orig = originalPostUrl(item)
              return (
                <Fragment key={k}>
                  <tr
                    className={isOpen ? 'logs__row logs__row--selected' : 'logs__row'}
                    onClick={() => { setOpen(isOpen ? null : k); onSelect(item) }}
                  >
                    <td className="logs__num">{pager.offset + idx + 1}</td>
                    <td className="logs__time">{item.timestamp.substring(0, 19)}</td>
                    <td className="logs__sender">
                      <button className="logs__handle" onClick={(e) => { e.stopPropagation(); onPickHandle?.(item.sender) }} title="Show only this account">@{item.sender}</button>
                      <CopyButton text={`@${item.sender}`} title="Copy @handle" />
                    </td>
                    <td className="logs__recipient">
                      <button className="logs__handle" onClick={(e) => { e.stopPropagation(); onPickHandle?.(item.recipient) }} title="Show only this account">@{item.recipient}</button>
                      <CopyButton text={`@${item.recipient}`} title="Copy @handle" />
                    </td>
                    <td><span className={`logs__chip ${typeClass(item.type)}`}>{item.type}</span></td>
                    <td className="logs__content">{item.content}</td>
                    {showSentiment && <td><span className={`logs__chip ${sentimentClass(item.sentiment)}`}>{stanceLabel(item.sentiment)}</span></td>}
                    <td className="logs__right" onClick={(e) => e.stopPropagation()}>
                      <a className="logs__view" href={item.tweet_url} target="_blank" rel="noopener noreferrer">
                        <span>View</span> <i className="fa-solid fa-arrow-up-right-from-square" />
                      </a>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="logs__detail-row">
                      <td colSpan={cols}>
                        <div className="logs__detail">
                          <div className="logs__explain">{describe(item)}</div>
                          <blockquote className="logs__full">{item.content || '(no text)'}</blockquote>
                          <div className="logs__detail-foot">
                            {showSentiment && <span>{sentimentNote(item)}</span>}
                            <span className="logs__detail-links">
                              <a href={item.tweet_url} target="_blank" rel="noopener noreferrer">Open tweet</a>
                              {orig && <a href={orig} target="_blank" rel="noopener noreferrer">Open original post</a>}
                              <CopyButton text={item.content} label="Copy text" title="Copy tweet text" />
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
            {!pager.total && <tr><td colSpan={cols} className="logs__empty">No rows match this filter.</td></tr>}
          </tbody>
        </table>
      </div>}
      {mode === 'flat' && <Pagination pager={pager} />}
    </section>
  )
}
