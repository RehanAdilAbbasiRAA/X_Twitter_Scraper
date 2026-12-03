import { request } from './client.js'

export const fetchReport = (payload) => request('/api/v1/report', { method: 'POST', body: JSON.stringify(payload) })
