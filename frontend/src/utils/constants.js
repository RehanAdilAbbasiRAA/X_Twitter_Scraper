import { defaultOptions } from '../config/options.js'

export const DEFAULT_HANDLES = 'soldierspeaks, ChNabeel2056'
export const DEFAULT_POST_LIMIT = 100

export const POST_LIMIT_OPTIONS = [
  { value: 50, label: '50 items (Fast)' },
  { value: 100, label: '100 items (Standard)' },
  { value: 250, label: '250 items (Deep)' },
  { value: 500, label: '500 items (Extensive)' },
  { value: 1000, label: '1000 items (Max)' },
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

// how many posts get their comments read (most-replied first)
export const REPLIES_POSTS_OPTIONS = [
  { value: 5, label: '5 posts' },
  { value: 10, label: '10 posts' },
  { value: 25, label: '25 posts' },
  { value: 50, label: '50 posts' },
  { value: 100, label: '100 posts' },
]
export const DEFAULT_REPLIES_POSTS = 10

// tweets read per direction in the Direct A <-> B search
export const PAIR_LIMIT_OPTIONS = [
  { value: 50, label: '50 tweets each way' },
  { value: 100, label: '100 tweets each way' },
  { value: 200, label: '200 tweets each way' },
  { value: 500, label: '500 tweets each way' },
]
export const DEFAULT_PAIR_LIMIT = 100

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
  max_replies_max_posts: 100,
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
