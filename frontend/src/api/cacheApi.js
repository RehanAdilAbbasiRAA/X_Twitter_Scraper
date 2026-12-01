import { request } from './client.js'

export const listCache = () => request('/api/v1/cache')
export const clearCache = () => request('/api/v1/cache', { method: 'DELETE' })
export const deleteUserCache = (username) => request(`/api/v1/cache/${encodeURIComponent(username)}`, { method: 'DELETE' })
