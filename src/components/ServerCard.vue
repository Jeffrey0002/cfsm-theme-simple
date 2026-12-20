<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Sparkline from './Sparkline.vue'
import { fmtBytes, fmtSpeed, fmtMB, fmtPct, fmtUptime, fmtPrice, fmtPing, isOnline } from '../utils/format.js'
import { site, themeOptions } from '../composables/useTheme.js'

const props = defineProps({ server: { type: Object, required: true } })
const router = useRouter()
const s = computed(() => props.server)
const online = computed(() => isOnline(s.value))

const cpu = computed(() => s.value.cpu ?? s.value.cpu_usage)
const memPct = computed(() => {
  const used = s.value.ram_used ?? s.value.ram
  if (used != null && s.value.ram_total) return (used / s.value.ram_total) * 100
  return s.value.mem ?? s.value.memory_usage
})
const diskPct = computed(() => {
  if (s.value.disk_used != null && s.value.disk_total) return (s.value.disk_used / s.value.disk_total) * 100
  return s.value.disk_usage
})
const flag = computed(() => {
  const code = (s.value.region || s.value.country_code || s.value.region_code || '').toLowerCase()
  return /^[a-z]{2}$/.test(code) ? `/flags/${code}.svg` : ''
})
const osIcon = computed(() => (s.value.os_icon ? `/os-icons/${s.value.os_icon}` : ''))

// Three-net mini chart: ONLY the ping/loss window arrays already present
// in /api/servers. Empty array or show_three_net_details !== true -> hide.
// Never fetch per-server history to fill this in.
const showThreeNet = computed(() =>
  site.value.sysConfig?.show_three_net_details === true &&
  ((Array.isArray(s.value.ping) && s.value.ping.length) || (Array.isArray(s.value.loss) && s.value.loss.length)),
)
// ping/loss window arrays hold objects: {ts, ct, cu, cm, bd, node_1..4}
// where each value is number | null (timeout) | false (not configured).
function windowValues(arr, key) {
  if (!Array.isArray(arr)) return []
  return arr.map((row) => (row && typeof row === 'object' ? (row[key] === undefined ? false : row[key]) : row))
}
const nets = computed(() => {
  const all = [
    { key: 'ct', name: site.value.customNames.ct, ping: s.value.ping_ct, loss: s.value.loss_ct },
    { key: 'cu', name: site.value.customNames.cu, ping: s.value.ping_cu, loss: s.value.loss_cu },
    { key: 'cm', name: site.value.customNames.cm, ping: s.value.ping_cm, loss: s.value.loss_cm },
    { key: 'bd', name: site.value.customNames.bgp, ping: s.value.ping_bd ?? s.value.ping_bgp, loss: s.value.loss_bd ?? s.value.loss_bgp },
    { key: 'node_1', name: site.value.customNames.node1, ping: s.value.ping_node_1, loss: s.value.loss_node_1 },
    { key: 'node_2', name: site.value.customNames.node2, ping: s.value.ping_node_2, loss: s.value.loss_node_2 },
    { key: 'node_3', name: site.value.customNames.node3, ping: s.value.ping_node_3, loss: s.value.loss_node_3 },
    { key: 'node_4', name: site.value.customNames.node4, ping: s.value.ping_node_4, loss: s.value.loss_node_4 },
  ].filter((n) => (n.ping !== false && n.ping !== undefined) || (n.loss !== false && n.loss !== undefined))
  const limit = Number(themeOptions.value.three_net_panel_count) || all.length
  return all.slice(0, Math.max(limit, 0)).map((n) => ({ ...n, series: windowValues(s.value.ping, n.key) }))
})

function barClass(v) { return v == null ? '' : v >= 90 ? 'crit' : v >= 70 ? 'warn' : '' }
</script>

<template>
  <article class="card" :class="{ offline: !online }" @click="router.push(`/server/${s.id}`)">
    <header>
      <span class="dot" :class="{ on: online }"></span>
      <img v-if="flag" :src="flag" class="flag" alt="" loading="lazy" />
      <h3>{{ s.name || s.id }}</h3>
      <img v-if="osIcon" :src="osIcon" class="os" alt="" loading="lazy" />
      <span v-if="fmtPrice(s)" class="price">{{ fmtPrice(s) }}</span>
    </header>

    <div class="rows">
      <div class="row"><span>CPU</span><div class="bar"><i :class="barClass(cpu)" :style="{ width: Math.min(cpu || 0, 100) + '%' }"></i></div><b>{{ fmtPct(cpu) }}</b></div>
      <div class="row"><span>内存</span><div class="bar"><i :class="barClass(memPct)" :style="{ width: Math.min(memPct || 0, 100) + '%' }"></i></div><b>{{ fmtPct(memPct) }}</b></div>
      <div class="row"><span>磁盘</span><div class="bar"><i :class="barClass(diskPct)" :style="{ width: Math.min(diskPct || 0, 100) + '%' }"></i></div><b>{{ fmtPct(diskPct) }}</b></div>
    </div>

    <div class="grid">
      <div><label>↓ 下载</label><b>{{ fmtSpeed(s.net_in_speed ?? s.net_in ?? s.network_rx) }}</b></div>
      <div><label>↑ 上传</label><b>{{ fmtSpeed(s.net_out_speed ?? s.net_out ?? s.network_tx) }}</b></div>
      <div><label>流量 ↓/↑</label><b>{{ fmtBytes(s.net_rx ?? s.traffic_in ?? s.total_rx) }} / {{ fmtBytes(s.net_tx ?? s.traffic_out ?? s.total_tx) }}</b></div>
      <div><label>运行时间</label><b>{{ fmtUptime(s.uptime) }}</b></div>
      <div v-if="s.ram_total"><label>内存总量</label><b>{{ fmtMB(s.ram_total) }}</b></div>
      <div v-if="s.load_avg"><label>负载</label><b>{{ s.load_avg }}</b></div>
    </div>

    <div v-if="showThreeNet" class="nets">
      <div v-for="n in nets" :key="n.key" class="net">
        <span class="net-name">{{ n.name }}</span>
        <Sparkline :values="n.series" :width="72" :height="20" />
        <b>{{ fmtPing(n.ping) }}</b>
        <span class="loss">{{ fmtPing(n.loss, '%') }}</span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.card {
  background: var(--card); border: 1px solid var(--border); border-radius: 14px;
  padding: 16px; cursor: pointer; transition: border-color .15s;
  font-variant-numeric: tabular-nums; min-height: 196px;
}
.card:hover { border-color: var(--accent); }
.card.offline { opacity: .62; }
header { display: flex; align-items: center; gap: 8px; min-height: 24px; }
header h3 { margin: 0; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #e5484d; flex: none; }
.dot.on { background: #30a46c; }
.flag { width: 20px; height: 15px; border-radius: 2px; object-fit: cover; flex: none; }
.os { width: 18px; height: 18px; flex: none; }
.price { font-size: 12px; color: var(--muted); flex: none; }
.rows { margin: 14px 0 12px; display: grid; gap: 8px; }
.row { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--muted); }
.row span { width: 32px; flex: none; }
.row b { width: 52px; text-align: right; color: var(--text); font-weight: 600; flex: none; }
.bar { flex: 1; height: 6px; border-radius: 3px; background: var(--track); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--accent); border-radius: 3px; transition: width .6s; }
.bar i.warn { background: #f5a524; }
.bar i.crit { background: #e5484d; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; font-size: 12px; }
.grid label { display: block; color: var(--muted); margin-bottom: 2px; }
.grid b { font-weight: 600; white-space: nowrap; }
.nets { margin-top: 12px; border-top: 1px solid var(--border); padding-top: 10px; display: grid; gap: 6px; color: var(--accent); }
.net { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.net-name { width: 40px; color: var(--muted); flex: none; white-space: nowrap; overflow: hidden; }
.net b { width: 64px; color: var(--text); font-weight: 600; flex: none; }
.net .loss { width: 52px; color: var(--muted); flex: none; }
</style>
