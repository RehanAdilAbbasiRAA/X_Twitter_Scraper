import { request } from './client.js'

export function fetchAnalysis({ handles, discoverMode = false, limit, options = {} }) {
  const o = options
  const qs = new URLSearchParams({
    handles,
    discover_mode: String(discoverMode),
    limit: String(limit),
    fetch_replies: String(o.fetchReplies ?? true),
    fetch_retweeters: String(o.fetchRetweeters ?? false),
    pair_search: String(o.pairSearch ?? true),
    with_sentiment: String(o.withSentiment ?? true),
    refresh: String(o.refresh ?? false),
    cache_only: String(o.cacheOnly ?? false),
  })
  return request(`/api/v1/analyze?${qs}`)
}

export function analyzeWithOllama({ text, target, commenter }) {
  return request('/api/v1/ollama/analyze', {
    method: 'POST',
    body: JSON.stringify({ text, target, commenter }),
  })
}

export const listCache = () => request('/api/v1/cache')
export const clearCache = () => request('/api/v1/cache', { method: 'DELETE' })
