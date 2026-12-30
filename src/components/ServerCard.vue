<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Sparkline from './Sparkline.vue'
import { fmtBytes, fmtSpeed, fmtPct, fmtPrice, fmtPing, isOnline, monthlyUsed, trafficLimitBytes, bestPing, regionName, flagEmoji, fmtRuntime } from '../utils/format.js'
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
  return all.slice(0, Math.max(limit, 0)).map((n) => {
    const lv = windowValues(s.value.loss, n.key).filter((v) => typeof v === 'number')
    return { ...n, series: windowValues(s.value.ping, n.key), lossAvg: lv.length ? lv.reduce((a, b) => a + b, 0) / lv.length : null }
  })
})


// Header/status/traffic display fields.
const best = computed(() => bestPing(s.value))
const monthly = computed(() => monthlyUsed(s.value))
const limit = computed(() => trafficLimitBytes(s.value))
const trafficPct = computed(() => (monthly.value != null && limit.value ? (monthly.value / limit.value) * 100 : null))
const subline = computed(() => [regionName(s.value), online.value ? fmtRuntime(s.value) : ''].filter(Boolean).join(' · '))

function barClass(v) { return v == null ? '' : v >= 90 ? 'crit' : v >= 70 ? 'warn' : '' }
</script>

<template>
  <article class="card" :class="{ offline: !online }" @click="router.push(`/server/${s.id}`)">
    <header>
      <span v-if="flagEmoji(s)" class="flag">{{ flagEmoji(s) }}</span>
      <h3>{{ s.name || s.id }}</h3>
      <span v-if="fmtPrice(s)" class="price">{{ fmtPrice(s) }}</span>
      <span class="pill" :class="{ on: online }">
        <template v-if="!online">离线</template>
        <template v-else>在线</template>
      </span>
    </header>
    <p v-if="subline" class="sub">{{ subline }}</p>

    <div class="rows">
      <div class="row"><span>CPU</span><div class="bar"><i :class="barClass(cpu)" :style="{ width: Math.min(cpu || 0, 100) + '%' }"></i></div><b>{{ online ? fmtPct(cpu) : '—' }}</b></div>
      <div class="row"><span>内存</span><div class="bar"><i :class="barClass(memPct)" :style="{ width: Math.min(memPct || 0, 100) + '%' }"></i></div><b>{{ online ? fmtPct(memPct) : '—' }}</b></div>
      <div class="row"><span>磁盘</span><div class="bar"><i :class="barClass(diskPct)" :style="{ width: Math.min(diskPct || 0, 100) + '%' }"></i></div><b>{{ online ? fmtPct(diskPct) : '—' }}</b></div>
    </div>

    <div v-if="showThreeNet && nets.length" class="nets-wrap">
      <p class="nets-title">三网延迟<span>下为丢包</span><span class="speed">↓ {{ fmtSpeed(s.net_in_speed ?? s.net_in ?? s.network_rx) }} ↑ {{ fmtSpeed(s.net_out_speed ?? s.net_out ?? s.network_tx) }}</span></p>
      <div class="nets">
        <div v-for="n in nets" :key="n.key" class="net" :class="{ timeout: online && n.ping === null }">
          <span class="net-name">{{ n.name }}</span>
          <b>{{ !online ? '—' : n.ping === null ? '超时' : fmtPing(n.ping) }}</b>
          <span class="loss">{{ !online ? '—' : n.loss === null ? '丢包超时' : `丢包 ${Number(n.loss).toFixed(2)}%${n.lossAvg != null ? ` · 均${n.lossAvg.toFixed(2)}%` : ''}` }}</span>
          <Sparkline :values="n.series" :width="64" :height="14" />
        </div>
      </div>
    </div>

    <div class="traffic">
      <p>
        本月流量
        <template v-if="monthly == null">—</template>
        <template v-else-if="limit">
          已用 {{ fmtBytes(monthly) }} / {{ fmtBytes(limit) }} · 剩 {{ fmtBytes(Math.max(limit - monthly, 0)) }} · 每月 {{ s.reset_day || 1 }} 日重置
        </template>
        <template v-else>已用 {{ fmtBytes(monthly) }} · 不限量</template>
        <span v-if="trafficPct != null" class="pct">{{ trafficPct.toFixed(1) }}%</span>
        <span v-if="s.tags" class="asn">{{ s.tags }}</span>
      </p>
      <div v-if="trafficPct != null" class="bar wide">
        <i :class="barClass(trafficPct)" :style="{ width: Math.min(trafficPct, 100) + '%' }"></i>
      </div>
    </div>
  </article>
</template>

<style scoped>
.card {
  background: var(--card); border: 1px solid var(--border); border-radius: 18px;
  padding: 18px; cursor: pointer; transition: border-color .15s, transform .15s;
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: var(--shadow);
}
.card:hover { border-color: var(--accent); transform: translateY(-2px); }
.card.offline { opacity: .58; }
header { display: flex; align-items: center; gap: 8px; min-height: 26px; }
header h3 { margin: 0; font-size: 16px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; }
.flag { font-size: 17px; flex: none; }
.price { font-size: 12px; color: var(--muted); flex: none; }
.pill {
  flex: none; font-size: 12px; font-weight: 600; color: var(--bad);
  border: 1px solid var(--border); border-radius: 999px; padding: 3px 10px; background: var(--cell);
}
.pill.on { color: var(--ok); }
.sub { margin: 4px 0 0; font-size: 12px; color: var(--muted); }
.rows { margin: 14px 0 4px; display: grid; gap: 8px; }
.row { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--muted); }
.row span { width: 32px; flex: none; }
.row b { width: 52px; text-align: right; color: var(--text); font-weight: 600; flex: none; }
.bar { flex: 1; height: 6px; border-radius: 3px; background: var(--track); overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--accent), var(--accent2)); border-radius: 3px; transition: width .6s; }
.bar i.warn { background: var(--warn); }
.bar i.crit { background: var(--bad); }
.nets-wrap { margin-top: 14px; }
.nets-title { margin: 0 0 8px; font-size: 12px; color: var(--muted); display: flex; gap: 8px; align-items: baseline; }
.nets-title .speed { margin-left: auto; white-space: nowrap; }
.nets { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 8px; }
.net {
  background: var(--cell); border: 1px solid var(--border); border-radius: 12px;
  padding: 9px 11px; display: grid; gap: 1px; color: var(--accent);
}
.net.timeout { background: var(--cell-bad); border-color: var(--bad); color: var(--bad); }
.net-name { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; }
.net b { font-size: 16px; color: var(--text); font-weight: 700; }
.net.timeout b { color: var(--bad); font-size: 14px; }
.net .loss { font-size: 12px; color: var(--muted); }
.traffic { margin-top: 14px; border-top: 1px solid var(--border); padding-top: 11px; }
.traffic p { margin: 0; font-size: 12.5px; color: var(--muted); display: flex; gap: 6px; flex-wrap: wrap; }
.traffic .asn { margin-left: auto; color: var(--muted); white-space: nowrap; }
.traffic .pct { margin-left: 0; color: var(--text); font-weight: 600; }
.bar.wide { margin-top: 8px; height: 8px; border-radius: 4px; }
</style>
