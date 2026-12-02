import { useState } from 'react'
import { formatDuration } from '../../utils/format.js'
import CopyButton from '../CopyButton/CopyButton.jsx'
import './QueueStatus.css'

/** Shows: waiting in the queue / running / server busy. Plus "I have a queue number". */
export default function QueueStatus({ job, busy, submitting, onCancel, onResume, onDismissBusy }) {
  const [ticket, setTicket] = useState('')

  if (busy) {
    return (
      <section className="qs qs--busy glass-card">
        <h3><i className="fa-solid fa-hourglass-half" /> Server is busy</h3>
        <p className="qs__msg">{busy.message}</p>
        <p className="qs__small">Now: {busy.running} running, {busy.waiting} waiting (max {busy.max_waiting} can wait).</p>
        <button className="qs__btn" onClick={onDismissBusy}>OK</button>
      </section>
    )
  }

  if (submitting && !job) {
    return (
      <section className="qs glass-card">
        <h3><i className="fa-solid fa-circle-notch spin" /> Sending your request...</h3>
      </section>
    )
  }

  if (!job) return <TicketLookup ticket={ticket} setTicket={setTicket} onResume={onResume} />

  const queued = job.status === 'queued'
  const pct = job.status === 'running' && job.eta_seconds + job.elapsed_seconds > 0
    ? Math.min(95, Math.round((job.elapsed_seconds / (job.elapsed_seconds + job.eta_seconds)) * 100))
    : 0

  return (
    <section className={`qs glass-card ${queued ? 'qs--queued' : 'qs--running'}`}>
      <h3>
        <i className={`fa-solid ${queued ? 'fa-people-line' : 'fa-circle-notch spin'}`} />{' '}
        {queued ? `In the queue: number ${job.position} in line` : 'Working on your request'}
      </h3>
      <p className="qs__msg">{job.message}</p>
      <div className="qs__ticket">
        Queue number: <b>{job.ticket}</b> <CopyButton text={job.ticket} label="Copy" title="Copy queue number" />
      </div>
      {!queued && (
        <div className="qs__bar" title="Estimate only"><div style={{ width: `${pct}%` }} /></div>
      )}
      <p className="qs__small">
        {queued
          ? `Total wait about ${formatDuration(job.eta_seconds)}. This page updates by itself. You may close it and come back with your number.`
          : 'Please wait. New data is saved in MongoDB, so the next run is much faster.'}
      </p>
      {queued && <button className="qs__btn qs__btn--ghost" onClick={onCancel}>Leave the queue</button>}
    </section>
  )
}

function TicketLookup({ ticket, setTicket, onResume }) {
  return (
    <form className="qs-lookup" onSubmit={(e) => { e.preventDefault(); onResume(ticket) }}>
      <label>Have a queue number?</label>
      <input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="e.g. K7P2QX" maxLength={8} />
      <button type="submit" disabled={!ticket.trim()}>Check</button>
    </form>
  )
}
