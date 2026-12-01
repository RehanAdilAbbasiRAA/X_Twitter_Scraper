import { request } from './client.js'

/** UI params -> query string shared by /analyze and /plan. */
export function buildQuery({ handles, limit, repliesPerPost, repliesMaxPosts, pairLimit, options }) {
  const o = options
  return new URLSearchParams({
    handles,
    limit: String(limit),
    replies_per_post: String(repliesPerPost),
    replies_max_posts: String(repliesMaxPosts),
    pair_limit: String(pairLimit),
    include_timeline: String(!!o.includeTimeline),
    fetch_replies: String(!!o.fetchReplies),
    fetch_retweeters: String(!!o.fetchRetweeters),
    pair_search: String(!!o.pairSearch),
    with_sentiment: String(!!o.withSentiment),
    refresh: String(!!o.refresh),
    cache_only: String(!!o.cacheOnly),
  })
}

export const fetchAnalysis = (params) => request(`/api/v1/analyze?${buildQuery(params)}`)
/** Free: estimate of live X calls (reads MongoDB only). */
export const fetchPlan = (params) => request(`/api/v1/plan?${buildQuery(params)}`)
