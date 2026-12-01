import { request } from './client.js'

/** Cached profile; calls X only when MongoDB has none (or it is older than profile_ttl_seconds). */
export const fetchProfile = (username, refresh = false) =>
  request(`/api/v1/profile/${encodeURIComponent(username)}?refresh=${refresh}`)
