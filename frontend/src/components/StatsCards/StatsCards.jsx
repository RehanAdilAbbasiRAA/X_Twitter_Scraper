import './StatsCards.css'

export default function StatsCards({ data, stats, postLimit, showSentiment = true, onPickFilter }) {
  const topTag = data.topics?.hashtags?.length ? data.topics.hashtags[0][0] : 'None Detected'

  return (
    <div className="stats">
      <div className="stats__card glass-card">
        <div className="stats__head"><span>Analyzed Target Nodes</span><i className="fa-solid fa-users stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.targets.length} Accounts</div>
        <div className="stats__sub stats__sub--sky">{data.targets.map((t) => `@${t}`).join(', ')}</div>
      </div>

      <div className="stats__card glass-card">
        <div className="stats__head"><span>Scraped Volume</span><i className="fa-solid fa-layer-group stats__icon stats__icon--sky" /></div>
        <div className="stats__value">{data.interactions.length} / {postLimit}</div>
        <div className="stats__sub">{stats.replies} replies / {stats.mentions} mentions / {stats.retweets} retweets</div>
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
        <div className="stats__head"><span>Top Key Hashtag</span><i className="fa-solid fa-hashtag stats__icon stats__icon--purple" /></div>
        <div className="stats__tag">{topTag}</div>
        <div className="stats__sub">Extracted from corpus</div>
      </div>
    </div>
  )
}
