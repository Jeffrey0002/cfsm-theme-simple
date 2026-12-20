// Traffic is bytes, speed is B/s, ram/disk are MB.
export function fmtBytes(n) {
  if (n == null || !Number.isFinite(Number(n))) return '-'
  let v = Number(n)
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let i = 0
  while (Math.abs(v) >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`
}
export const fmtSpeed = (n) => (n == null ? '-' : `${fmtBytes(n)}/s`)
export const fmtMB = (n) => (n == null ? '-' : fmtBytes(Number(n) * 1024 * 1024))
export const fmtPct = (n) => (n == null || !Number.isFinite(Number(n)) ? '-' : `${Number(n).toFixed(1)}%`)

export function fmtUptime(sec) {
  if (sec == null || !Number.isFinite(Number(sec))) return '-'
  const s = Math.floor(Number(sec))
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return `${m}m`
}

export function isOnline(server) {
  const t = Number(server?.last_updated)
  if (!t) return false
  const ms = t < 1e12 ? t * 1000 : t
  return Date.now() - ms < 5 * 60 * 1000
}

// price "0"/"-1" = free, blank = unset
export function fmtPrice(server) {
  const p = server?.price
  if (p === '' || p == null) return ''
  if (String(p) === '0' || String(p) === '-1') return '免费'
  const cycle = server?.billing_cycle || server?.cycle || ''
  return `${server?.currency || ''}${p}${cycle ? ` / ${cycle}` : ''}`
}

// ping/loss three states: false/absent = not configured (hide),
// null = timeout this round, 0 = valid data.
export function pingState(v) {
  if (v === false || v === undefined) return 'hidden'
  if (v === null) return 'timeout'
  return 'value'
}
export function fmtPing(v, unit = 'ms') {
  const s = pingState(v)
  if (s === 'hidden') return ''
  if (s === 'timeout') return 'Timeout'
  return `${Number(v).toFixed(unit === '%' ? 1 : 0)}${unit}`
}
