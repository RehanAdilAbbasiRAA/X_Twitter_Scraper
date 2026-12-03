import { stanceLabel } from '../config/stance.js'

/** Plain-English explanation of one interaction row + links to the real tweets. */
export function describe(r) {
  const a = `@${r.sender}`
  const b = `@${r.recipient}`
  if (r.type === 'Repost') return `${a} reposted a post written by ${b}.`
  if (r.type === 'Reply') {
    return r.post_id && r.post_id !== r.id
      ? `${a} commented under a post by ${b}.`
      : `${a} replied to a tweet by ${b}.`
  }
  return `${a} mentioned ${b} in a tweet (not a reply).`
}

/** The tweet that holds this interaction. */
export const tweetUrl = (r) => r.tweet_url

/** The post being commented on / reposted (when it is known and is not the row's own tweet). */
export function originalPostUrl(r) {
  if (r.post_id && r.post_id !== r.id && r.type !== 'Mention') return `https://x.com/${r.recipient}/status/${r.post_id}`
  return null
}

export const sentimentNote = (r) =>
  r.type === 'Repost' ? 'Reposts carry no tone of their own.' : `Tone toward @${r.recipient}: ${stanceLabel(r.sentiment)}.`

export const pairRows = (interactions, a, b) =>
  interactions.filter((r) => (r.sender === a && r.recipient === b) || (r.sender === b && r.recipient === a))

export const handleRows = (interactions, h) => interactions.filter((r) => r.sender === h || r.recipient === h)
