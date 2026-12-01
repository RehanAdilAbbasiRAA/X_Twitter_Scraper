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
    label: "Target's own activity (mentions / replies / reposts)",
    hint: 'Free: read from the target posts already scraped. No extra X calls.',
  },
  {
    key: 'fetchReplies', show: true, default: true, group: 'source', feature: 'replies',
    label: 'Replies (who commented on the posts)',
    hint: 'Slower: 1+ X call per post. Controls below limit how many comments are read.',
  },
  {
    key: 'fetchRetweeters', show: true, default: false, group: 'source', feature: 'retweeters',
    label: 'Retweets (who reposted the posts)',
    hint: 'Extra calls per post.',
  },
  {
    key: 'pairSearch', show: true, default: true, group: 'source', feature: 'pair_search',
    label: 'Direct A \u2194 B search',
    hint: 'Search what each target wrote to the other. Needs 2+ handles.',
  },
  {
    key: 'withSentiment', show: true, default: true, group: 'analysis', feature: 'sentiment',
    label: 'Ollama stance (hostile / friendly)',
    hint: 'Off = quick keyword guess instead of the local LLM.',
  },
  {
    key: 'cacheOnly', show: true, default: false, group: 'cache', warn: true,
    label: 'Cache only (no X calls)',
    hint: 'Free: reads MongoDB only. Missing data stays empty.',
  },
  {
    key: 'refresh', show: true, default: false, group: 'cache', warn: true,
    label: 'Force refresh',
    hint: 'Ignore MongoDB and scrape everything again (expensive).',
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
