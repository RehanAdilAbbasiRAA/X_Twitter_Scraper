export const DEFAULT_HANDLES = 'soldierspeaks, ChNabeel2056'
export const DEFAULT_POST_LIMIT = 100

export const POST_LIMIT_OPTIONS = [
  { value: 50, label: '50 Posts (Fast)' },
  { value: 100, label: '100 Posts (Standard)' },
  { value: 250, label: '250 Posts (Deep)' },
  { value: 500, label: '500 Posts (Extensive)' },
  { value: 1000, label: '1000 Posts (Max Enterprise)' },
]

export const BASE_LOG_FILTERS = ['ALL', 'DIRECT REPLY', 'MENTION', 'RETWEET']
export const SENTIMENT_LOG_FILTERS = ['HOSTILE', 'FRIENDLY']

export const DEFAULT_OPTIONS = {
  fetchReplies: true,
  fetchRetweeters: false,
  pairSearch: true,
  withSentiment: true,
  refresh: false,
  cacheOnly: false,
}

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

export const NODE_BORDER_COLORS = ['#38bdf8', '#14b8a6', '#a855f7', '#f59e0b', '#ec4899']

export const EDGE_COLORS = {
  hostile: '#f43f5e',
  friendly: '#10b981',
  neutral: '#38bdf8',
  none: '#475569',
}

export const CANVAS_HEIGHT = 380
export const NODE_RADIUS = 36
