const BASE = import.meta.env.VITE_API_BASE || ''

/** Prefix API-relative paths (e.g. avatar proxy) with the API base. */
export const apiUrl = (path) => (path && path.startsWith('/') ? BASE + path : path)

export async function request(path, options) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    let msg = res.statusText
    try {
      const body = await res.json()
      msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail ?? body)
    } catch { /* keep statusText */ }
    throw new Error(msg)
  }
  return res.json()
}
