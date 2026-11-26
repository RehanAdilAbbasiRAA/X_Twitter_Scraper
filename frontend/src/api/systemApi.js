import { request } from './client.js'

export const fetchConfig = () => request('/api/v1/config')
export const fetchHealth = () => request('/api/v1/health')
