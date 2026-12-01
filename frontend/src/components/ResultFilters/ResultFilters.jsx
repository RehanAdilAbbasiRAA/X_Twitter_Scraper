import { SOURCES } from '../../config/sources.js'
import './ResultFilters.css'

/** Show / hide groups of the CURRENT result. Instant: no request, no new scraping. */
export default function ResultFilters({ data, hidden, onToggle, onReset }) {
  const count = (key) => data.interactions.filter((r) => (r.sources || []).includes(key)).length
  const items = SOURCES.filter((s) => s.show && data.options?.[s.option])
  if (items.length < 1) return null

  return (
    <div className="rf glass-card">
      <span className="rf__label"><i className="fa-solid fa-eye" /> Show in result:</span>
      {items.map((s) => {
        const on = !hidden.has(s.key)
        return (
          <button key={s.key} type="button" className={`rf__chip ${on ? 'rf__chip--on' : ''}`} onClick={() => onToggle(s.key)} title={s.hint}>
            <i className={`fa-solid ${on ? 'fa-square-check' : 'fa-square'}`} /> {s.label} <b>{count(s.key)}</b>
          </button>
        )
      })}
      {hidden.size > 0 && <button type="button" className="rf__reset" onClick={onReset}>Show all</button>}
    </div>
  )
}
