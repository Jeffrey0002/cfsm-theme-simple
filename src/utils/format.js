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

// Monthly traffic: net_rx_monthly/net_tx_monthly are bytes; null when the
// agent has not reported (offline) -> unknown, never fake 0.
// traffic_calc_type: total (default) | dl/download | ul/upload | max.
export function monthlyUsed(server) {
  const rx = server?.net_rx_monthly
  const tx = server?.net_tx_monthly
  if (rx == null && tx == null) return null
  const r = Number(rx) || 0
  const t = Number(tx) || 0
  switch (String(server?.traffic_calc_type || 'total').toLowerCase()) {
    case 'dl': case 'download': case 'rx': return r
    case 'ul': case 'upload': case 'tx': return t
    case 'max': return Math.max(r, t)
    default: return r + t
  }
}

// traffic_limit: plain number = GB (upstream convention), strings may
// carry a unit like "1TB". Empty/0/invalid = no limit.
export function trafficLimitBytes(server) {
  const raw = server?.traffic_limit
  if (raw === '' || raw == null) return null
  const m = String(raw).trim().match(/^([\d.]+)\s*(TB|GB|MB|KB|B)?$/i)
  if (!m) return null
  const v = Number(m[1])
  if (!v) return null
  const pow = { B: 0, KB: 1, MB: 2, GB: 3, TB: 4 }[(m[2] || 'GB').toUpperCase()]
  return v * 1024 ** pow
}

// Best (smallest) configured ping across nets; null ping = timeout,
// false/absent = not configured and ignored. All timeout -> null.
export function bestPing(server) {
  const vals = ['ping_ct', 'ping_cu', 'ping_cm', 'ping_bd', 'ping_bgp',
    'ping_node_1', 'ping_node_2', 'ping_node_3', 'ping_node_4']
    .map((k) => server?.[k])
    .filter((v) => typeof v === 'number')
  return vals.length ? Math.min(...vals) : null
}

// Configured nets that timed out this round (ping === null).
export function timeoutNets(server) {
  const bd = server?.ping_bd !== undefined ? server.ping_bd : server?.ping_bgp
  return [server?.ping_ct, server?.ping_cu, server?.ping_cm, bd,
    server?.ping_node_1, server?.ping_node_2, server?.ping_node_3, server?.ping_node_4]
    .filter((v) => v === null).length
}

const REGION_NAMES = {
  HK: '香港', TW: '台湾', MY: '马来西亚', JP: '日本', SG: '新加坡',
  US: '美国', CN: '中国', KR: '韩国', DE: '德国', FR: '法国',
  GB: '英国', AU: '澳大利亚', CA: '加拿大', NL: '荷兰', MO: '澳门',
}
export function regionCode(server) {
  const code = String(server?.region || server?.country_code || server?.region_code || '').toUpperCase()
  return /^[A-Z]{2}$/.test(code) ? code : ''
}
export function regionName(server) {
  const code = regionCode(server)
  return code ? (REGION_NAMES[code] || code) : ''
}
export function flagEmoji(server) {
  const code = regionCode(server)
  if (!code) return ''
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

// Uptime from boot_time (ms epoch, may be string); fallback uptime seconds.
export function fmtRuntime(server) {
  const boot = Number(server?.boot_time)
  let sec = null
  if (boot > 0) sec = (Date.now() - (boot < 1e12 ? boot * 1000 : boot)) / 1000
  else if (server?.uptime != null) sec = Number(server.uptime)
  if (sec == null || !Number.isFinite(sec) || sec < 0) return ''
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  if (d) return `已运行 ${d} 天 ${h} 时`
  if (h) return `已运行 ${h} 时 ${m} 分`
  return `已运行 ${m} 分`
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
