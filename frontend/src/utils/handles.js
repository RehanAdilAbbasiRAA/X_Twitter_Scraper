/** 'A, @b ,a' -> ['a', 'b'] (lowercase, deduped). Same rule as backend parse_handles. */
export function parseHandles(raw) {
  const seen = new Set()
  const out = []
  String(raw || '').split(',').forEach((part) => {
    const h = part.trim().toLowerCase().replace(/@/g, '')
    if (h && !seen.has(h)) { seen.add(h); out.push(h) }
  })
  return out
}
