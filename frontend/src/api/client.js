const BASE = import.meta.env.VITE_API_BASE || ''

/** Prefix API-relative paths (e.g. avatar proxy) with the API base. */
export const apiUrl = (path) => (path && path.startsWith('/') ? BASE + path : path)

/** Error with .status and .detail (object for structured errors such as the queue-full reply). */
export class ApiError extends Error {
  constructor(message, status, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

export async function request(path, options) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    let msg = res.statusText
    let detail = null
    try {
      const body = await res.json()
      detail = body.detail ?? body
      msg = typeof detail === 'string' ? detail : detail?.message || JSON.stringify(detail)
    } catch { /* keep statusText */ }
    throw new ApiError(msg, res.status, detail)
  }
  return res.json()
}
