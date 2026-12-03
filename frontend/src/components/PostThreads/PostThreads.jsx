import { useState } from 'react'
import { describe } from '../../utils/describe.js'
import { stanceLabel } from '../../config/stance.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import './PostThreads.css'

const sentClass = (s) => (s === 'Hostile' ? 'pt__s--hostile' : s === 'Friendly' ? 'pt__s--friendly' : 'pt__s--neutral')

function headline(g) {
  const p = g.post
  if (g.pseudo) return 'Direct A ↔ B tweets (standalone tweets between the targets)'
  if (p?.is_retweet) return `@${g.owner} reposted a post by @${p.rt_author || '?'}`
  if (p?.reply_to) return `@${g.owner} replied to @${p.reply_to}`
  return `@${g.owner} posted`
}

/** Posts in profile order. Click a post: every comment / repost under it, newest first. */
export default function PostThreads({ pager, showSentiment = true, onPickHandle }) {
  const [open, setOpen] = useState(() => new Set())
  const toggle = (id) => setOpen((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const allIds = pager.pageItems.map((g) => g.id)
  const allOpen = allIds.length > 0 && allIds.every((id) => open.has(id))

  return (
    <div className="pt">
      <div className="pt__bar">
        <button className="pt__link" onClick={() => setOpen(allOpen ? new Set() : new Set(allIds))}>
          {allOpen ? 'Collapse all on this page' : 'Expand all on this page'}
        </button>
      </div>

      {pager.pageItems.map((g, i) => {
        const isOpen = open.has(g.id)
        const p = g.post
        const text = p?.text || g.own[0]?.content || ''
        const when = (p?.date || g.own[0]?.timestamp || g.children[0]?.timestamp || '').substring(0, 19).replace('T', ' ')
        const comments = g.children.filter((r) => r.type === 'Reply').length
        const reposts = g.children.filter((r) => r.type === 'Repost').length
        const url = p?.url || g.own[0]?.tweet_url
        return (
          <article key={g.id} className={`pt__post ${isOpen ? 'pt__post--open' : ''}`}>
            <button className="pt__head" onClick={() => toggle(g.id)} aria-expanded={isOpen}>
              <span className="pt__no">{pager.offset + i + 1}</span>
              <span className="pt__main">
                <span className="pt__title">{headline(g)} <em>{when}</em></span>
                {text && <span className="pt__text">{text}</span>}
                {g.own.length > 0 && (
                  <span className="pt__chips">
                    {g.own.map((r) => (
                      <span key={`${r.id}-${r.recipient}-${r.type}`} className="pt__chip" title={describe(r)}>
                        {r.type === 'Mention' ? 'mentioned' : r.type === 'Reply' ? 'replied to' : 'reposted'} @{r.recipient}
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <span className="pt__counts">
                {comments > 0 && <b>{comments} comment{comments > 1 ? 's' : ''}</b>}
                {reposts > 0 && <b>{reposts} repost{reposts > 1 ? 's' : ''}</b>}
                {p?.reply_count > 0 && <small>X shows {p.reply_count} replies</small>}
                <i className={`fa-solid ${isOpen ? 'fa-chevron-up' : 'fa-chevron-down'}`} />
              </span>
            </button>

            {isOpen && (
              <div className="pt__body">
                {url && <a className="pt__open" href={url} target="_blank" rel="noopener noreferrer">Open this post on X <i className="fa-solid fa-arrow-up-right-from-square" /></a>}
                {g.children.length === 0 && <p className="pt__none">No comments or reposts collected under this post.</p>}
                <ol className="pt__list">
                  {g.children.map((r) => (
                    <li key={`${r.id}-${r.sender}-${r.recipient}-${r.type}`} className="pt__row">
                      <div className="pt__meta">
                        <span className="pt__time">{r.timestamp.substring(0, 19).replace('T', ' ')}</span>
                        <button className="pt__who" onClick={() => onPickHandle?.(r.sender)} title="Show only this account">@{r.sender}</button>
                        <CopyButton text={`@${r.sender}`} title="Copy @handle" />
                        <span className="pt__type">{g.pseudo ? `${r.type} → @${r.recipient}` : r.type === 'Repost' ? 'reposted this' : 'commented'}</span>
                        {showSentiment && r.type !== 'Repost' && <span className={`pt__s ${sentClass(r.sentiment)}`}>{stanceLabel(r.sentiment)}</span>}
                        <a className="pt__view" href={r.tweet_url} target="_blank" rel="noopener noreferrer">View</a>
                      </div>
                      {r.type !== 'Repost' && <p className="pt__content">{r.content}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </article>
        )
      })}
      {!pager.total && <p className="pt__none">No posts match this filter.</p>}
    </div>
  )
}
