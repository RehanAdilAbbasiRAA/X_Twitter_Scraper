import { defaultOptions } from '../config/options.js'

export const DEFAULT_HANDLES = 'soldierspeaks, ChNabeel2056'
export const DEFAULT_POST_LIMIT = 100

export const POST_LIMIT_OPTIONS = [
  { value: 50, label: '50 latest items (fast)' },
  { value: 100, label: '100 latest items' },
  { value: 250, label: '250 latest items' },
  { value: 500, label: '500 latest items' },
  { value: 1000, label: '1000 latest items (max)' },
]

// comments read under ONE post (then move on to the next post)
export const REPLIES_PER_POST_OPTIONS = [
  { value: 50, label: '50 comments' },
  { value: 100, label: '100 comments' },
  { value: 200, label: '200 comments' },
  { value: 500, label: '500 comments' },
  { value: 1000, label: '1000 comments (max)' },
]
export const DEFAULT_REPLIES_PER_POST = 100

export const TOP_N_OPTIONS = [3, 5, 10, 15, 20, 30]
export const DEFAULT_TOP_N = 5

export const PAGE_SIZES = [20, 50, 100]

export const DEFAULT_OPTIONS = defaultOptions()

// used until /config answers; every switch is controlled by backend config.json "features"
export const DEFAULT_FEATURES = {
  replies: true,
  retweeters: true,
  pair_search: true,
  sentiment: true,
  ollama_inspector: true,
  interactors: true,
  stats_cards: true,
  interaction_logs: true,
}

export const DEFAULT_SCRAPE_LIMITS = {
  max_limit: 1000,
  max_replies_per_post: 1000,
  max_users_per_request: 10,
}

export const NODE_BORDER_COLORS = ['#38bdf8', '#14b8a6', '#a855f7', '#f59e0b', '#ec4899']

export const EDGE_COLORS = {
  hostile: '#f43f5e',
  friendly: '#10b981',
  neutral: '#38bdf8',
  none: '#475569',
}

export const CANVAS_HEIGHT = 520
