import Notices from '../Notices/Notices.jsx'
import { visibleOptions } from '../../config/options.js'
import { PAIR_LIMIT_OPTIONS, POST_LIMIT_OPTIONS, REPLIES_PER_POST_OPTIONS, REPLIES_POSTS_OPTIONS } from '../../utils/constants.js'
import './QueryForm.css'

const capped = (list, max) => list.filter((o) => o.value <= max)

export default function QueryForm({
  form, onChange,                 // form = { handlesInput, postLimit, repliesPerPost, repliesMaxPosts, options }
  features, scrape, handleCount,
  validation, plan, showPlan = true,
  loading, onSubmit,
}) {
  const { handlesInput, postLimit, repliesPerPost, repliesMaxPosts, options } = form
  const set = (patch) => onChange({ ...form, ...patch })

  const toggle = (key) => (e) => {
    const next = { ...options, [key]: e.target.checked }
    // contradicting pair: ticking one unticks the other
    if (e.target.checked && key === 'cacheOnly') next.refresh = false
    if (e.target.checked && key === 'refresh') next.cacheOnly = false
    set({ options: next })
  }

  const defs = visibleOptions(features)
  const groups = [
    ['Collect', defs.filter((d) => d.group === 'source')],
    ['Analysis', defs.filter((d) => d.group === 'analysis')],
    ['Cache', defs.filter((d) => d.group === 'cache')],
  ].filter(([, list]) => list.length)

  const disabledReason = (d) => (d.key === 'pairSearch' && handleCount < 2 ? 'Needs 2+ handles' : '')

  const notices = [
    ...validation.errors.map((text) => ({ level: 'error', text })),
    ...validation.warnings.map((text) => ({ level: 'warn', text })),
    ...validation.infos.map((text) => ({ level: 'info', text })),
  ]

  return (
    <section className="query glass-card">
      <div className="query__top">
        <div className="query__heading"><i className="fa-solid fa-bolt" /> Interaction Query</div>
        <span className="query__hint">One or many handles. Top interactors are always built from the result.</span>
      </div>

      <form className="query__form" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        <div className="query__field query__field--handles">
          <label className="query__label">Target handles (comma-separated)</label>
          <input
            className="query__input"
            type="text"
            value={handlesInput}
            onChange={(e) => set({ handlesInput: e.target.value })}
            placeholder="e.g. soldierspeaks, ChNabeel2056"
          />
        </div>

        <div className="query__field query__field--limit">
          <label className="query__label">Timeline items per user</label>
          <select className="query__select" value={postLimit} onChange={(e) => set({ postLimit: Number(e.target.value) })}>
            {capped(POST_LIMIT_OPTIONS, scrape.max_limit).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div className="query__field query__field--submit">
          <button className="query__submit" type="submit" disabled={loading || validation.errors.length > 0}>
            <i className={loading ? 'fa-solid fa-spinner spin' : 'fa-solid fa-network-wired'} />
            <span>{loading ? 'Working...' : 'Execute Network Graph'}</span>
          </button>
        </div>
      </form>

      <div className="query__groups">
        {groups.map(([title, list]) => (
          <div key={title} className="query__group">
            <div className="query__group-title">{title}</div>
            {list.map((d) => {
              const why = disabledReason(d)
              return (
                <label key={d.key} className={`query__option ${d.warn ? 'query__option--warn' : ''} ${why ? 'query__option--off' : ''}`} title={why || d.hint}>
                  <input type="checkbox" checked={!!options[d.key] && !why} disabled={!!why} onChange={toggle(d.key)} />
                  <span>{d.label}{why && <em> ({why})</em>}</span>
                </label>
              )
            })}
          </div>
        ))}
      </div>

      {options.pairSearch && handleCount >= 2 && features.pair_search !== false && (
        <div className="query__sub">
          <div className="query__field">
            <label className="query__label">Direct A ↔ B: tweets read each way</label>
            <select className="query__select query__select--sm" value={form.pairLimit} onChange={(e) => set({ pairLimit: Number(e.target.value) })}>
              {capped(PAIR_LIMIT_OPTIONS, scrape.max_limit).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <p className="query__note">Independent of "Timeline items": this search looks at ALL their tweets, not only the recent ones scraped above.</p>
        </div>
      )}

      {options.fetchReplies && features.replies !== false && (
        <div className="query__sub">
          <div className="query__field">
            <label className="query__label">Comments read per post (stop and go to next post)</label>
            <select className="query__select query__select--sm" value={repliesPerPost} onChange={(e) => set({ repliesPerPost: Number(e.target.value) })}>
              {capped(REPLIES_PER_POST_OPTIONS, scrape.max_replies_per_post).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="query__field">
            <label className="query__label">Check comments on (most-replied posts first)</label>
            <select className="query__select query__select--sm" value={repliesMaxPosts} onChange={(e) => set({ repliesMaxPosts: Number(e.target.value) })}>
              {capped(REPLIES_POSTS_OPTIONS, scrape.max_replies_max_posts).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <p className="query__note">
            Worst case {(repliesPerPost * Math.min(repliesMaxPosts, postLimit)).toLocaleString()} comments per user.
            Each post is read once, saved in MongoDB, and never re-read until the cache expires.
          </p>
        </div>
      )}

      <Notices items={notices} />

      {showPlan && plan && validation.errors.length === 0 && (
        <div className="query__plan">
          <i className="fa-solid fa-gauge-high" />{' '}
          {plan.estimated_calls === 0
            ? 'Everything is in MongoDB: 0 X calls needed.'
            : `Needs about ${plan.estimated_calls} X call${plan.estimated_calls > 1 ? 's' : ''} (about ${plan.estimated_seconds >= 90 ? `${Math.round(plan.estimated_seconds / 60)} min` : `${plan.estimated_seconds}s`}, X speed varies; Ollama stance adds more). The rest comes from MongoDB.`}
        </div>
      )}
    </section>
  )
}
