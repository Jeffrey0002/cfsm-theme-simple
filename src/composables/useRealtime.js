import { wsUrl, getApiBase } from '../utils/config.js'

// Realtime channel rules:
// - All live updates come from WS batchUpdate; no REST polling anywhere.
// - Samples are incremental: merge known fields over old values, never
//   replace the whole object (missing fields keep their old value).
// - Render throttle: samples accumulate in memory, only the newest per
//   server is kept, and reactive state is flushed at most once/second.
// - Hidden page: close WS (static last data stays), on visible the caller
//   refetches REST once, then reconnects.
// - Reconnect: exponential backoff with cap and max attempts.
// - frontend_ws_timeout_minutes: 0 = unlimited; >0 = disconnect at the
//   limit and ask the user, never silently reconnect.

const MAX_BACKOFF_MS = 30000
const MAX_ATTEMPTS = 8

const NUMERIC_FIELDS = new Set(['cpu','net_in_speed','net_out_speed','net_rx','net_tx','ram_total','ram_used','swap_total','swap_used','disk_total','disk_used','processes','tcp_conn','udp_conn','last_updated','uptime'])
export function mergeSample(target, sample) {
  const data = sample?.data || sample?.payload || sample?.metrics || sample || {}
  for (const [k, raw] of Object.entries(data)) {
    if (raw === undefined) continue
    let v = raw
    // Report-level samples may carry stringified values: "False" for
    // unconfigured ping/loss, numeric strings for metrics.
    if (v === 'False' || v === 'false') v = false
    else if (v === 'True' || v === 'true') v = true
    else if (NUMERIC_FIELDS.has(k) && v !== null && v !== '' && !Number.isNaN(Number(v))) v = Number(v)
    else if (/^(ping|loss)_/.test(k) && v !== null && v !== '' && !Number.isNaN(Number(v))) v = Number(v)
    target[k] = v
  }
  return target
}

export class RealtimeChannel {
  /**
   * @param {object} opts
   * @param {'all'|string} opts.subscribe  'all' for dashboard, server id for detail
   * @param {string[]} opts.ids            ids for the subscribe frame (this backend only)
   * @param {string} [opts.base]           apiBase for this backend
   * @param {number} [opts.timeoutMinutes] frontend_ws_timeout_minutes
   * @param {(updates: Map<string,object>) => void} opts.onFlush  throttled, <=1/s
   * @param {() => Promise<void>} [opts.onVisibleRefetch] REST refresh before reconnect
   */
  constructor(opts) {
    this.opts = opts
    this.ws = null
    this.pending = new Map() // id -> newest merged sample accumulator
    this.flushTimer = null
    this.backoffTimer = null
    this.attempts = 0
    this.closedByUs = false
    this.deadlineTimer = null
    this.onVisibility = () => this.handleVisibility()
  }

  connect() {
    this.closedByUs = false
    document.addEventListener('visibilitychange', this.onVisibility)
    this.open()
    this.armDeadline()
  }

  open() {
    const { subscribe, ids, base = getApiBase() } = this.opts
    const ws = new WebSocket(wsUrl(subscribe, base))
    this.ws = ws
    ws.onopen = () => {
      this.attempts = 0
      ws.send(JSON.stringify({
        type: 'subscribe',
        scope: subscribe === 'all' ? 'all' : 'single',
        ids: ids || [],
      }))
    }
    ws.onmessage = (ev) => {
      let msg
      try { msg = JSON.parse(ev.data) } catch { return }
      const updates = msg?.updates || (msg?.type === 'batchUpdate' ? [] : [])
      for (const u of updates) {
        const id = String(u.id ?? u.serverId ?? u.server_id ?? '')
        if (!id) continue
        const acc = this.pending.get(id) || {}
        for (const sample of u.samples || []) mergeSample(acc, sample)
        if (u.last_updated !== undefined) acc.last_updated = u.last_updated
        this.pending.set(id, acc)
      }
      this.scheduleFlush()
    }
    ws.onclose = () => {
      if (this.closedByUs || document.hidden) return
      this.scheduleReconnect()
    }
    ws.onerror = () => { try { ws.close() } catch { /* noop */ } }
  }

  scheduleFlush() {
    if (this.flushTimer) return
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null
      if (!this.pending.size) return
      const batch = this.pending
      this.pending = new Map()
      this.opts.onFlush(batch)
    }, 1000)
  }

  scheduleReconnect() {
    if (this.attempts >= MAX_ATTEMPTS) return
    const delay = Math.min(1000 * 2 ** this.attempts, MAX_BACKOFF_MS)
    this.attempts++
    this.backoffTimer = setTimeout(() => this.open(), delay)
  }

  armDeadline() {
    const mins = Number(this.opts.timeoutMinutes || 0)
    if (!mins || mins <= 0) return
    clearTimeout(this.deadlineTimer)
    this.deadlineTimer = setTimeout(() => {
      this.disconnect()
      const again = window.confirm('实时连接已达到时长上限，是否继续？')
      if (again) {
        this.closedByUs = false
        this.attempts = 0
        this.open()
        this.armDeadline()
      }
      // User declined: stay disconnected, no silent reconnect.
    }, mins * 60 * 1000)
  }

  async handleVisibility() {
    if (document.hidden) {
      // Stop the meter while hidden; keep last data on screen.
      this.closedByUs = true
      clearTimeout(this.backoffTimer)
      try { this.ws?.close() } catch { /* noop */ }
    } else {
      this.closedByUs = false
      this.attempts = 0
      if (this.opts.onVisibleRefetch) {
        try { await this.opts.onVisibleRefetch() } catch { /* surfaced by caller */ }
      }
      this.open()
      this.armDeadline()
    }
  }

  disconnect() {
    this.closedByUs = true
    document.removeEventListener('visibilitychange', this.onVisibility)
    clearTimeout(this.flushTimer)
    clearTimeout(this.backoffTimer)
    clearTimeout(this.deadlineTimer)
    try { this.ws?.close() } catch { /* noop */ }
    this.ws = null
  }
}
