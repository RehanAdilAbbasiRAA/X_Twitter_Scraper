/**
 * Groups of rows in a result. The result toolbar lets the user show/hide each group WITHOUT a new request.
 * A group appears in the toolbar only if that collector ran (data.options flag). Hide one here: show: false.
 */
export const SOURCES = [
  { key: 'timeline', show: true, option: 'include_timeline', label: "Target's own activity", hint: 'Posts, reposts, replies and mentions written BY the targets' },
  { key: 'replies', show: true, option: 'fetch_replies', label: 'Replies (comments)', hint: 'Other people commenting under the targets\' posts' },
  { key: 'retweeters', show: true, option: 'fetch_retweeters', label: 'Retweets (reposts)', hint: 'Other people who reposted the targets\' posts' },
  { key: 'pair', show: true, option: 'pair_search', label: 'Direct A ↔ B', hint: 'Tweets the targets wrote to each other' },
]
