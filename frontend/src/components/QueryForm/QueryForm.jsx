import Notices from '../Notices/Notices.jsx'
import { visibleOptions } from '../../config/options.js'
import { POST_LIMIT_OPTIONS, REPLIES_PER_POST_OPTIONS } from '../../utils/constants.js'
import { formatDuration } from '../../utils/format.js'
import './QueryForm.css'

const capped = (list, max) => list.filter((o) => o.value <= max)

export default function QueryForm({
  form, onChange,                 // form = { handlesInput, postLimit, repliesPerPost, options }
  features, scrape, handleCount,
  validation, plan, showPlan = true,
  loading, onSubmit,
}) {
  const { handlesInput, postLimit, repliesPerPost, options } = form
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
    ['What to collect', defs.filter((d) => d.group === 'source')],
    ['Analysis', defs.filter((d) => d.group === 'analysis')],
    ['Saved data', defs.filter((d) => d.group === 'cache')],
  ].filter(([, list]) => list.length)

  const disabledReason = (d) => (d.key === 'pairSearch' && handleCount < 2 ? 'needs 2+ handles' : '')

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
          <label className="query__label">Recent activity per account</label>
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

      <p className="query__note">
        <b>Recent activity</b> = the newest {postLimit} items of each account: its own posts, reposts and replies, newest first.
        Everything below works inside these same {postLimit} items (and Direct A↔B reads up to {postLimit} tweets each way).
      </p>

      <div className="query__groups">
        {groups.map(([title, list]) => (
          <div key={title} className="query__group">
            <div className="query__group-title">{title}</div>
            {list.map((d) => {
              const why = disabledReason(d)
              return (
                <label key={d.key} className={`query__option ${d.warn ? 'query__option--warn' : ''} ${why ? 'query__option--off' : ''}`}>
                  <input type="checkbox" checked={!!options[d.key] && !why} disabled={!!why} onChange={toggle(d.key)} />
                  <span>
                    {d.label}{why && <em> ({why})</em>}
                    <small>{d.hint}</small>
                  </span>
                </label>
              )
            })}
          </div>
        ))}
      </div>

      {options.fetchReplies && features.replies !== false && (
        <div className="query__sub">
          <div className="query__field">
            <label className="query__label">Comments to read under each post</label>
            <select className="query__select query__select--sm" value={repliesPerPost} onChange={(e) => set({ repliesPerPost: Number(e.target.value) })}>
              {capped(REPLIES_PER_POST_OPTIONS, scrape.max_replies_per_post).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <p className="query__note">
            Comments are read under your {postLimit} newest items, newest post first, then it moves to the next post.
            Each post is saved in MongoDB and not read again until the saved copy gets old.
          </p>
        </div>
      )}

      <Notices items={notices} />

      {showPlan && plan && validation.errors.length === 0 && (
        <div className={`query__plan ${plan.estimated_calls === 0 ? '' : 'query__plan--wait'}`}>
          <i className={`fa-solid ${plan.estimated_calls === 0 ? 'fa-bolt' : 'fa-clock'}`} />{' '}
          {plan.estimated_calls === 0
            ? 'Everything is already saved: the result will load instantly.'
            : `This will take ${formatDuration(plan.estimated_seconds)}, plus a little time for stance analysis. Please wait. The data is saved in MongoDB, so the next run is instant.`}
        </div>
      )}
    </section>
  )
}
