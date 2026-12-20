// apiBase resolution: HTML meta tag first, otherwise same origin.
// Multi-site: meta content may be a comma-separated list of origins;
// the first is the primary backend. Each backend's WS only ever
// subscribes to the server IDs that backend itself returned.
export function getApiBases() {
  const meta = document.querySelector('meta[name="api-base"]')
  const raw = (meta?.getAttribute('content') || '').trim()
  if (!raw || raw.startsWith('%')) return [window.location.origin]
  return raw.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)
}

export function getApiBase() {
  return getApiBases()[0]
}

export function isCrossOrigin(base = getApiBase()) {
  try {
    return new URL(base).origin !== window.location.origin
  } catch {
    return false
  }
}

// wss URL for /api/ws. Same-origin relies on the cfsm_auth cookie;
// cross-origin appends token=<jwt> because WS cannot carry headers.
export function wsUrl(subscribe, base = getApiBase()) {
  const u = new URL(base)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.pathname = '/api/ws'
  u.search = ''
  u.searchParams.set('subscribe', String(subscribe))
  if (isCrossOrigin(base)) {
    const jwt = localStorage.getItem('jwt_token')
    if (jwt) u.searchParams.set('token', jwt)
  }
  return u.toString()
}
