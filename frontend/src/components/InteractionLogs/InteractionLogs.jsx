import './InteractionLogs.css'

const typeClass = (type) =>
  type === 'Direct Reply' ? 'logs__chip--reply' : type === 'Retweet' ? 'logs__chip--friendly' : 'logs__chip--other'
const sentimentClass = (s) =>
  s === 'Hostile' ? 'logs__chip--hostile' : s === 'Friendly' ? 'logs__chip--friendly' : 'logs__chip--neutral'

export default function InteractionLogs({
  rows, selectedItem, onSelect,
  filter, onFilterChange, searchTerm, onSearchChange,
  filters, showSentiment = true,
}) {
  return (
    <section className="logs glass-card">
      <div className="logs__toolbar">
        <h3 className="logs__title">
          <i className="fa-solid fa-filter" /> Network Interaction Logs ({rows.length}) — Click row to inspect
        </h3>
        <div className="logs__controls">
          <input
            className="logs__search"
            type="text"
            placeholder="Search log content..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <div className="logs__filters">
            {filters.map((f) => (
              <button
                key={f}
                className={`logs__filter ${filter === f ? 'logs__filter--active' : ''}`}
                onClick={() => onFilterChange(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="logs__scroll">
        <table className="logs__table">
          <thead>
            <tr>
              <th>Timestamp</th><th>Sender</th><th>Recipient</th><th>Type</th>
              <th>Captured Content Snippet</th>{showSentiment && <th>Sentiment</th>}<th className="logs__right">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr
                key={`${item.id}-${item.recipient}`}
                className={selectedItem === item ? 'logs__row logs__row--selected' : 'logs__row'}
                onClick={() => onSelect(item)}
              >
                <td className="logs__time">{item.timestamp.substring(0, 19)}</td>
                <td className="logs__sender">@{item.sender}</td>
                <td className="logs__recipient">@{item.recipient}</td>
                <td><span className={`logs__chip ${typeClass(item.type)}`}>{item.type}</span></td>
                <td className="logs__content">{item.content}</td>
                {showSentiment && (
                  <td><span className={`logs__chip ${sentimentClass(item.sentiment)}`}>{item.sentiment}</span></td>
                )}
                <td className="logs__right" onClick={(e) => e.stopPropagation()}>
                  <a className="logs__view" href={item.tweet_url} target="_blank" rel="noopener noreferrer">
                    <span>View</span> <i className="fa-solid fa-arrow-up-right-from-square" />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
