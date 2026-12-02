import { useCallback, useEffect, useRef, useState } from 'react'
import { cancelJob, jobResult, jobStatus, submitJob } from '../api/jobsApi.js'

const KEY = 'xgraph.ticket'
const ACTIVE = ['queued', 'running']

/**
 * Runs a search through the server queue.
 *   run(params)    submit -> ticket -> poll until done -> result in `data`
 *   resume(ticket) come back later with a queue number
 * `busy` = queue full reply ({message, eta_minutes, ...}). `error` = plain message.
 */
export default function useJob(pollSeconds = 3) {
  const [data, setData] = useState(null)
  const [job, setJob] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const runId = useRef(0)

  const track = useCallback(async (ticket) => {
    const id = ++runId.current
    const alive = () => id === runId.current
    // eslint-disable-next-line no-constant-condition
    while (true) {
      let st
      try {
        st = await jobStatus(ticket)
      } catch (e) {
        if (!alive()) return
        localStorage.removeItem(KEY)
        setJob(null)
        setError(e.status === 404 ? e.message : e.message === 'Failed to fetch' ? 'Cannot reach the server. Is the backend running?' : e.message)
        return
      }
      if (!alive()) return
      setJob(st)
      if (st.status === 'done') {
        try { setData(await jobResult(ticket)) } catch (e) { setError(e.message) }
        localStorage.removeItem(KEY)
        setJob(null)
        return
      }
      if (st.status === 'failed' || st.status === 'cancelled') {
        localStorage.removeItem(KEY)
        if (st.status === 'failed') setError(st.message)
        setJob(null)
        return
      }
      await new Promise((r) => setTimeout(r, pollSeconds * 1000))
      if (!alive()) return
    }
  }, [pollSeconds])

  const run = useCallback(async (params) => {
    runId.current += 1
    setError(''); setBusy(null); setData(null); setJob(null); setSubmitting(true)
    try {
      const st = await submitJob(params)
      localStorage.setItem(KEY, st.ticket)
      setJob(st)
      setSubmitting(false)
      track(st.ticket)
    } catch (e) {
      setSubmitting(false)
      if (e.status === 429 && e.detail && typeof e.detail === 'object') setBusy(e.detail)
      else setError(e.message === 'Failed to fetch' ? 'Cannot reach the server. Is the backend running?' : e.message)
    }
  }, [track])

  const resume = useCallback((ticket) => {
    const t = (ticket || '').trim().toUpperCase()
    if (!t) return
    setError(''); setBusy(null); setData(null)
    localStorage.setItem(KEY, t)
    track(t)
  }, [track])

  const cancel = useCallback(async () => {
    if (!job) return
    try { await cancelJob(job.ticket) } catch { /* already running */ }
  }, [job])

  // page reload: pick the ticket back up
  useEffect(() => {
    const t = localStorage.getItem(KEY)
    if (t) track(t)
    return () => { runId.current += 1 }
  }, [track])

  return {
    data, job, busy, error, submitting,
    loading: submitting || (job ? ACTIVE.includes(job.status) : false),
    run, resume, cancel, dismissBusy: () => setBusy(null),
  }
}
