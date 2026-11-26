import { POST_LIMIT_OPTIONS } from '../../utils/constants.js'
import './QueryForm.css'

export default function QueryForm({
  handlesInput, onHandlesChange,
  discoverMode, onDiscoverChange,
  postLimit, onLimitChange,
  features, options, onOptionsChange,
  loading, onSubmit,
}) {
  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit()
  }
  const toggle = (key) => (e) => onOptionsChange({ ...options, [key]: e.target.checked })

  // each box exists only if its feature is true in backend config.json
  const boxes = [
    features.replies && ['fetchReplies', 'Replies (who commented)', 'Slower: 1 call per post'],
    features.retweeters && ['fetchRetweeters', 'Retweeters (who reposted)', 'Extra calls'],
    features.pair_search && ['pairSearch', 'Direct A ↔ B search', ''],
    features.sentiment && ['withSentiment', 'Ollama stance (hostile / friendly)', 'Off = keyword guess'],
  ].filter(Boolean)

  return (
    <section className="query glass-card">
      <div className="query__top">
        <div className="query__heading"><i className="fa-solid fa-bolt" /> Multi-Target Query Configuration</div>
        <label className="query__discover">
          <input type="checkbox" checked={discoverMode} onChange={(e) => onDiscoverChange(e.target.checked)} />
          <span><b>Single Handle Mode</b> (top interactors shown automatically)</span>
        </label>
      </div>

      <form className="query__form" onSubmit={handleSubmit}>
        <div className="query__field query__field--handles">
          <label className="query__label">
            {discoverMode ? 'Target Handle' : 'Target Handles (Comma-separated)'}
          </label>
          <input
            className="query__input"
            type="text"
            value={handlesInput}
            onChange={(e) => onHandlesChange(e.target.value)}
            placeholder={discoverMode ? 'e.g. soldierspeaks' : 'e.g. soldierspeaks, ChNabeel2056'}
          />
        </div>

        <div className="query__field query__field--limit">
          <label className="query__label">Posts per user</label>
          <select className="query__select" value={postLimit} onChange={(e) => onLimitChange(Number(e.target.value))}>
            {POST_LIMIT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div className="query__field query__field--submit">
          <button className="query__submit" type="submit" disabled={loading}>
            <i className={loading ? 'fa-solid fa-spinner spin' : 'fa-solid fa-network-wired'} />
            <span>Execute Network Graph</span>
          </button>
        </div>
      </form>

      <div className="query__options">
        {boxes.map(([key, label, hint]) => (
          <label key={key} className="query__option" title={hint}>
            <input type="checkbox" checked={!!options[key]} onChange={toggle(key)} /> {label}
          </label>
        ))}
        <label className="query__option query__option--warn" title="Free: reads MongoDB only">
          <input type="checkbox" checked={options.cacheOnly} onChange={toggle('cacheOnly')} /> Cache only (no X calls)
        </label>
        <label className="query__option query__option--warn" title="Ignore cache, scrape again">
          <input type="checkbox" checked={options.refresh} onChange={toggle('refresh')} /> Force refresh
        </label>
      </div>
    </section>
  )
}
