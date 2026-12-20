import { getApiBase } from './config.js'
import { http } from './http.js'

// The ONLY endpoints this theme may call:
//   GET  /api/config            (once per page lifecycle, cached below)
//   GET  /api/servers           (once on first dashboard entry)
//   GET  /api/server?id=
//   GET  /api/history/all?id=&hours=
//   POST /api/theme_options
//   wss  /api/ws                (see composables/useRealtime.js)
// No polling, no admin endpoints.

let configPromise = null
let configCache = null

export function getConfig() {
  if (configCache) return Promise.resolve(configCache)
  if (!configPromise) {
    configPromise = http(`${getApiBase()}/api/config`).then((data) => {
      configCache = data || {}
      return configCache
    })
  }
  return configPromise
}

export function cachedConfig() {
  return configCache
}

export function getServers(base = getApiBase()) {
  return http(`${base}/api/servers`)
}

export function getServer(id, base = getApiBase()) {
  return http(`${base}/api/server?id=${encodeURIComponent(id)}`)
}

export const ALLOWED_HOURS = [0.167, 0.5, 1, 6, 12, 24, 48, 96, 168]

export function getHistory(id, hours = 0.167, base = getApiBase()) {
  const h = ALLOWED_HOURS.includes(hours) ? hours : 0.167
  return http(`${base}/api/history/all?id=${encodeURIComponent(id)}&hours=${h}`)
}

// Theme's own runtime options only; never site settings.
export function saveThemeOptions(themeOptions, base = getApiBase()) {
  return http(`${base}/api/theme_options`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme_options: themeOptions }),
  })
}
