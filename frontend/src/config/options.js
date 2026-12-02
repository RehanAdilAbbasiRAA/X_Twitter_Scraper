/**
 * ONE place to show / hide query options.
 *
 *   show: false  -> checkbox hidden AND its value is always sent as `hiddenValue` (default false)
 *   show: true   -> checkbox visible (still hidden if backend config.json "features" has it false)
 *
 * To bring an option back later: set show: true. Nothing else to change.
 * To add a new option: add one entry here + one query param in api/analysisApi.js.
 */
export const OPTION_DEFS = [
  {
    key: 'includeTimeline', show: true, default: true, group: 'source',
    label: "Target's own actions (mentions, replies, reposts)",
    hint: 'What the target itself did in its recent activity: who it mentioned, replied to or reposted. Free, no extra requests.',
  },
  {
    key: 'fetchReplies', show: false, default: false, group: 'source', feature: 'replies',
    label: "Replies: who commented under the target's posts",
    hint: 'Reads the comments under each of the target\'s recent posts (newest post first; posts without comments are skipped). You choose how many comments per post.',
  },
  {
    key: 'fetchRetweeters', show: false, default: false, group: 'source', feature: 'retweeters',
    label: "Reposts: who reposted the target's posts",
    hint: 'Lists the accounts that reposted each recent post (newest first). Slower.',
  },
  {
    key: 'pairSearch', show: true, default: true, group: 'source', feature: 'pair_search',
    label: 'Direct A \u2194 B: tweets between the targets',
    hint: 'Searches X for tweets A wrote to B (replies, mentions, reposts) and B to A, newest first, up to the same number as "Recent activity". Needs 2+ handles.',
  },
  {
    key: 'withSentiment', show: true, default: true, group: 'analysis', feature: 'sentiment',
    label: 'Ollama stance (hostile / friendly)',
    hint: 'Off = quick keyword guess instead of the local LLM.',
  },
  {
    key: 'cacheOnly', show: true, default: false, group: 'cache', warn: true,
    label: 'Saved data only (no X requests)',
    hint: 'Free: reads MongoDB only. Anything not saved yet stays empty.',
  },
  {
    key: 'refresh', show: true, default: false, group: 'cache', warn: true,
    label: 'Force refresh',
    hint: 'Ignore saved data and read everything from X again (slow).',
  },
]

export const defaultOptions = () => Object.fromEntries(OPTION_DEFS.map((d) => [d.key, d.default]))

/** Options actually sent to the API: hidden / server-disabled ones are forced off. */
export function effectiveOptions(options, features) {
  const out = {}
  OPTION_DEFS.forEach((d) => {
    const visible = d.show && (!d.feature || features[d.feature] !== false)
    out[d.key] = visible ? !!options[d.key] : !!d.hiddenValue
  })
  return out
}

export const visibleOptions = (features) =>
  OPTION_DEFS.filter((d) => d.show && (!d.feature || features[d.feature] !== false))
