import { parseHandles } from './handles.js'

const HANDLE_RE = /^[a-z0-9_]{1,15}$/

/**
 * Form rules. errors block Execute; warnings and infos are only shown.
 * `opts` = effective options (hidden ones already forced off).
 */
export function validateQuery({ handlesInput, postLimit, repliesPerPost, repliesMaxPosts, opts, scrape }) {
  const errors = []
  const warnings = []
  const infos = []
  const handles = parseHandles(handlesInput)

  if (!handles.length) errors.push('Enter at least one target handle.')
  const bad = handles.filter((h) => !HANDLE_RE.test(h))
  if (bad.length) errors.push(`Invalid handle: ${bad.map((h) => `@${h}`).join(', ')} (letters, digits, underscore, max 15).`)
  if (handles.length > scrape.max_users_per_request) {
    errors.push(`Too many handles: max ${scrape.max_users_per_request} per request.`)
  }
  if (opts.cacheOnly && opts.refresh) {
    errors.push('"Cache only" and "Force refresh" contradict each other. Pick one.')
  }
  if (!opts.includeTimeline && !opts.fetchReplies && !opts.fetchRetweeters && !opts.pairSearch) {
    errors.push('Nothing to collect. Tick at least one source.')
  }

  if (opts.pairSearch && handles.length === 1) {
    warnings.push('Direct A \u2194 B needs 2+ handles. It will be skipped for a single handle.')
  }
  if (opts.pairSearch && !opts.includeTimeline && !opts.fetchReplies && !opts.fetchRetweeters && handles.length > 1) {
    infos.push('Only Direct A \u2194 B search will run. No posts are scraped, so top interactors stay empty.')
  } else if (!opts.includeTimeline && !opts.fetchReplies && !opts.fetchRetweeters) {
    infos.push('Top interactors need "Replies", "Retweets" or "Target\'s own activity".')
  }
  if (opts.fetchReplies) {
    const comments = repliesPerPost * repliesMaxPosts * Math.max(1, handles.length)
    if (comments >= 20000 && !opts.cacheOnly) {
      warnings.push(`Up to ${comments.toLocaleString()} comments will be read. This can take many minutes.`)
    }
    if (repliesMaxPosts > postLimit) {
      infos.push(`Comments are read for at most ${postLimit} posts (posts per user limit).`)
    }
    if (opts.withSentiment && comments >= 3000 && !opts.cacheOnly) {
      warnings.push('Ollama scores every new comment. Thousands of comments = slow. Untick Ollama stance for speed.')
    }
  }
  if (opts.fetchRetweeters && !opts.cacheOnly) {
    warnings.push('Retweets add extra X calls per post.')
  }
  if (postLimit >= 500 && !opts.cacheOnly && (opts.includeTimeline || opts.fetchReplies || opts.fetchRetweeters)) {
    warnings.push('Large timelines take minutes. X may stop paging early on some accounts (not an error).')
  }
  if (opts.cacheOnly) infos.push('Cache only: no X calls. Anything not in MongoDB stays empty.')
  if (opts.refresh) warnings.push('Force refresh ignores MongoDB and spends X calls on everything.')

  return { errors, warnings, infos, handles }
}
