import { useEffect, useState } from 'react'
import { fetchReport } from '../../api/reportApi.js'
import { buildReportPayload } from '../../utils/reportPayload.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import './RelationReport.css'

const TONE = {
  friendly: { label: 'Friendly', cls: 'friendly' },
  hostile: { label: 'Hostile', cls: 'hostile' },
  mixed: { label: 'Mixed', cls: 'mixed' },
  neutral: { label: 'Neutral', cls: 'neutral' },
  none: { label: 'No contact', cls: 'none' },
}

function asText(r) {
  const out = [`Relationship report: ${r.handles.map((h) => `@${h}`).join(', ')}`, '', `OVERALL: ${r.overall.summary}`, '']
  r.per_handle.forEach((h) => out.push(`@${h.handle}: ${h.summary}`))
  out.push('')
  r.pairs.forEach((p) => out.push(`@${p.a} <-> @${p.b} [${TONE[p.tone]?.label || p.tone}]${p.topics.length ? ` (${p.topics.join(', ')})` : ''}: ${p.summary}`))
  return out.join('\n')
}

/** Pop-up. Opens, asks the server to summarise how the handles talk to each other, shows the answer. */
export default function RelationReport({ rows, handles, onClose }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetchReport(buildReportPayload(rows, handles))
      .then((r) => alive && setReport(r))
      .catch((e) => alive && setError(e.message === 'Failed to fetch' ? 'Cannot reach the server.' : e.message))
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => { alive = false; window.removeEventListener('keydown', esc) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pairsCount = (handles.length * (handles.length - 1)) / 2

  return (
    <div className="rr__backdrop" onClick={onClose}>
      <div className="rr glass-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Relationship report">
        <button className="rr__x" onClick={onClose} aria-label="Close"><i className="fa-solid fa-xmark" /></button>
        <h3 className="rr__title"><i className="fa-solid fa-wand-magic-sparkles" /> Relationship report</h3>
        <p className="rr__sub">{handles.map((h) => `@${h}`).join(' · ')}</p>

        {!report && !error && (
          <div className="rr__wait">
            <i className="fa-solid fa-circle-notch spin" />
            <div>
              <b>The local AI is reading the interactions...</b>
              <small>{pairsCount} pair{pairsCount > 1 ? 's' : ''} to compare. This can take up to a minute or two. Please wait.</small>
            </div>
          </div>
        )}
        {error && <p className="rr__err">{error}</p>}

        {report && (
          <div className="rr__body">
            <div className="rr__src">
              {report.source === 'ollama' ? `Written by the local AI (${report.model})` : 'Simple summary from counts (the local AI was not available)'}
              {report.cached && ' · saved result'}
              <CopyButton text={asText(report)} label="Copy report" title="Copy the whole report" />
            </div>

            <section className="rr__card rr__card--big">
              <h4>Overall picture</h4>
              <p>{report.overall.summary}</p>
            </section>

            <h4 className="rr__h">Each handle with all the others</h4>
            <div className="rr__grid">
              {report.per_handle.map((h) => (
                <section key={h.handle} className="rr__card">
                  <h5>@{h.handle}</h5>
                  <p>{h.summary}</p>
                </section>
              ))}
            </div>

            <h4 className="rr__h">Each pair</h4>
            <div className="rr__grid">
              {report.pairs.map((p) => {
                const t = TONE[p.tone] || TONE.neutral
                return (
                  <section key={`${p.a}-${p.b}`} className={`rr__card rr__card--${t.cls}`}>
                    <h5>@{p.a} ↔ @{p.b} <span className={`rr__tone rr__tone--${t.cls}`}>{t.label}</span></h5>
                    <div className="rr__nums">@{p.a} → @{p.b}: <b>{p.a_to_b}</b> · @{p.b} → @{p.a}: <b>{p.b_to_a}</b></div>
                    {p.topics.length > 0 && <div className="rr__topics">{p.topics.map((x) => <span key={x}>{x}</span>)}</div>}
                    <p>{p.summary}</p>
                  </section>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
