import './StatsCards.css'

export default function StatsCards({ data, stats, showSentiment = true, onPickFilter }) {
  const topTag = data.topics?.hashtags?.length ? data.topics.hashtags[0][0] : 'None Detected'
  const posts = Object.values(data.posts_scraped || {}).reduce((a, b) => a + b, 0)
  const c = data.cache || {}

  return (
    <div className="stats">
      <div className="stats__card glass-card">
        <div className="stats__head"><span>Analyzed Target Nodes</span><i className="fa-solid fa-users stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.targets.length} Accounts</div>
        <div className="stats__sub stats__sub--sky">{data.targets.map((t) => `@${t}`).join(', ')}</div>
      </div>

      <div className="stats__card glass-card">
        <div className="stats__head"><span>Collected Volume</span><i className="fa-solid fa-layer-group stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.interactions.length} interactions</div>
        <div className="stats__sub">
          {posts} posts read · {stats.replies} replies / {stats.mentions} mentions / {stats.retweets} retweets
        </div>
      </div>

      {showSentiment && (
        <div className="stats__card glass-card">
          <div className="stats__head"><span>Sentiment Index</span><i className="fa-solid fa-chart-simple stats__icon stats__icon--rose" /></div>
          <div className="stats__pills">
            <button className="stats__pill stats__pill--hostile" onClick={() => onPickFilter?.('HOSTILE')} title="Show only hostile">{stats.hostile} Hostile</button>
            <button className="stats__pill stats__pill--friendly" onClick={() => onPickFilter?.('FRIENDLY')} title="Show only friendly">{stats.friendly} Friendly</button>
          </div>
          <div className="stats__sub">{stats.neutral} Neutral posts</div>
        </div>
      )}

      <div className="stats__card glass-card">
        <div className="stats__head"><span>Data Source</span><i className="fa-solid fa-database stats__icon stats__icon--purple" /></div>
        <div className="stats__tag">{c.live_calls ?? 0} live · {c.cached_calls ?? 0} cached</div>
        <div className="stats__sub">Top hashtag: {topTag}</div>
      </div>
    </div>
  )
}
