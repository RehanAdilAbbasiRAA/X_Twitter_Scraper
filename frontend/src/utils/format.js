/** 75 -> "about 1 minute", 400 -> "about 7 minutes", 20 -> "about 20 seconds". */
export function formatDuration(sec) {
  if (sec < 45) return `about ${Math.max(5, Math.round(sec / 5) * 5)} seconds`
  const m = Math.round(sec / 60)
  if (m < 60) return `about ${Math.max(1, m)} minute${m > 1 ? 's' : ''}`
  const h = Math.floor(m / 60)
  const r = m % 60
  return `about ${h} hour${h > 1 ? 's' : ''}${r ? ` ${r} min` : ''}`
}
