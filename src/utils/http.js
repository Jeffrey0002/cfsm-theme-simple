// fetch wrapper: JWT + Turnstile headers, 401/403 handling.
// 401 -> clear jwt_token, jump to /admin#/admin (built-in theme login).
//        Never location.reload() in a loop.
// 403 -> clear cached Turnstile verification and ask the app to re-verify
//        via a window event; App.vue re-renders the Turnstile widget.
export const TURNSTILE_REVERIFY_EVENT = 'cfsm:turnstile-reverify'

let turnstileToken = null
export function setTurnstileToken(token) {
  turnstileToken = token
}

export async function http(url, options = {}) {
  const headers = { ...(options.headers || {}) }
  const jwt = localStorage.getItem('jwt_token')
  if (jwt) headers.Authorization = `Bearer ${jwt}`

  const verified = localStorage.getItem('turnstile_verified')
  if (verified) {
    headers['X-Turnstile-Verified'] = verified
  } else if (turnstileToken) {
    headers['X-Turnstile-Token'] = turnstileToken
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' })

  if (res.status === 401) {
    localStorage.removeItem('jwt_token')
    if (!window.location.hash.startsWith('#/admin')) {
      window.location.href = '/admin#/admin'
    }
    throw new Error('Unauthorized (401)')
  }
  if (res.status === 403) {
    localStorage.removeItem('turnstile_verified')
    turnstileToken = null
    window.dispatchEvent(new CustomEvent(TURNSTILE_REVERIFY_EVENT))
    throw new Error('Forbidden (403), Turnstile re-verification required')
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)

  const data = await res.json().catch(() => null)
  // Cache the server-issued verification proof so later requests reuse
  // X-Turnstile-Verified instead of re-triggering the widget.
  const proof = data?.turnstile_verified
  if (proof) localStorage.setItem('turnstile_verified', String(proof))
  return data
}
