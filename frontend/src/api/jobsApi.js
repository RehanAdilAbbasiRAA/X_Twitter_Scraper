import { buildQuery } from './analysisApi.js'
import { request } from './client.js'

export const submitJob = (params) => request(`/api/v1/jobs?${buildQuery(params)}`, { method: 'POST' })
export const jobStatus = (ticket) => request(`/api/v1/jobs/${encodeURIComponent(ticket)}`)
export const jobResult = (ticket) => request(`/api/v1/jobs/${encodeURIComponent(ticket)}/result`)
export const cancelJob = (ticket) => request(`/api/v1/jobs/${encodeURIComponent(ticket)}`, { method: 'DELETE' })
export const queueSummary = () => request('/api/v1/queue')
