<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LineChart from '../components/LineChart.vue'
import { getServer, getHistory, ALLOWED_HOURS } from '../utils/api.js'
import { RealtimeChannel, mergeSample } from '../composables/useRealtime.js'
import { site } from '../composables/useTheme.js'
import { fmtBytes, fmtSpeed, fmtMB, fmtPct, fmtUptime, fmtPrice, isOnline } from '../utils/format.js'

const route = useRoute()
const router = useRouter()
const id = route.params.id

const server = ref(null)
const history = ref([])
const hours = ref(1)
const error = ref('')
let channel = null

const HOUR_LABELS = { 0.167: '10分钟', 0.5: '30分钟', 1: '1小时', 6: '6小时', 12: '12小时', 24: '24小时', 48: '2天', 96: '4天', 168: '7天' }

function rows(data) {
  // /api/history/all returns a bare array of rows.
  if (Array.isArray(data)) return data
  const list = data?.history || data?.data?.history || data?.data || data?.rows || []
  return Array.isArray(list) ? list : []
}
function col(field) { return history.value.map((r) => (r[field] === undefined ? false : r[field])) }

const cpuSeries = computed(() => [{ name: 'CPU', color: '#4c8dff', values: col('cpu') }])
const memSeries = computed(() => [{
  name: '内存', color: '#30a46c',
  values: history.value.map((r) => { const u = r.ram_used ?? r.ram; return u != null && r.ram_total ? (u / r.ram_total) * 100 : r.mem ?? false }),
}])
const netSeries = computed(() => [
  { name: '下载', color: '#4c8dff', values: history.value.map((r) => r.net_in_speed ?? r.net_in ?? false) },
  { name: '上传', color: '#f5a524', values: history.value.map((r) => r.net_out_speed ?? r.net_out ?? false) },
])
// Ping/loss history reuses /api/history/all rows (ping_ct/loss_ct etc.);
// no separate ping/loss queries. false = hide series, null = timeout.
const pingSeries = computed(() => [
  { name: site.value.customNames.ct, color: '#4c8dff', values: col('ping_ct') },
  { name: site.value.customNames.cu, color: '#30a46c', values: col('ping_cu') },
  { name: site.value.customNames.cm, color: '#f5a524', values: col('ping_cm') },
  { name: site.value.customNames.bgp, color: '#e5484d', values: history.value.map((r) => r.ping_bd ?? r.ping_bgp ?? false) },
])
const lossSeries = computed(() => [
  { name: site.value.customNames.ct, color: '#4c8dff', values: col('loss_ct') },
  { name: site.value.customNames.cu, color: '#30a46c', values: col('loss_cu') },
  { name: site.value.customNames.cm, color: '#f5a524', values: col('loss_cm') },
  { name: site.value.customNames.bgp, color: '#e5484d', values: history.value.map((r) => r.loss_bd ?? r.loss_bgp ?? false) },
])
const times = computed(() => history.value.map((r) => r.timestamp))
const hasPing = computed(() => pingSeries.value.some((s) => s.values.some((v) => v !== false)))
const hasLoss = computed(() => lossSeries.value.some((s) => s.values.some((v) => v !== false)))

// Disk IO only from the disk object; absent object -> no chart.
const diskSeries = computed(() => {
  const read = history.value.map((r) => r.disk?.read ?? r.disk?.read_bytes ?? false)
  const write = history.value.map((r) => r.disk?.write ?? r.disk?.write_bytes ?? false)
  if (!read.some((v) => v !== false) && !write.some((v) => v !== false)) return null
  return [
    { name: '读', color: '#4c8dff', values: read },
    { name: '写', color: '#f5a524', values: write },
  ]
})

// GPU only from gpu_info [{id,name,info}]; history rows carry it as a
// JSON string, current server payload as an array.
const gpus = computed(() => {
  let g = server.value?.gpu_info
  if (typeof g === 'string') { try { g = JSON.parse(g) } catch { g = [] } }
  return Array.isArray(g) ? g : []
})

async function loadHistory() {
  history.value = rows(await getHistory(id, hours.value))
}
async function switchHours(h) {
  if (h === hours.value) return
  hours.value = h
  try { await loadHistory() } catch (e) { error.value = `历史加载失败：${e.message}` }
}

onMounted(async () => {
  try {
    const data = await getServer(id)
    server.value = data?.server || data?.data || data
    await loadHistory()
  } catch (e) {
    error.value = `加载失败：${e.message}`
    return
  }
  // Detail page subscribes to this one server only, never subscribe=all.
  channel = new RealtimeChannel({
    subscribe: id,
    ids: [id],
    timeoutMinutes: site.value.wsTimeoutMinutes,
    onFlush(batch) {
      const sample = batch.get(String(id))
      if (sample && server.value) {
        mergeSample(server.value, sample)
        server.value = { ...server.value }
      }
    },
    onVisibleRefetch: async () => {
      const data = await getServer(id)
      server.value = data?.server || data?.data || data
    },
  })
  channel.connect()
})
onBeforeUnmount(() => channel?.disconnect())
</script>

<template>
  <main class="wrap">
    <button class="back" @click="router.push('/')">← 返回</button>
    <p v-if="error" class="hint err">{{ error }}</p>
    <template v-else-if="server">
      <header class="head">
        <span class="dot" :class="{ on: isOnline(server) }"></span>
        <h2>{{ server.name || server.id }}</h2>
        <span v-if="fmtPrice(server)" class="muted">{{ fmtPrice(server) }}</span>
        <span v-if="String(server.auto_renewal ?? '0') === '1'" class="muted">自动续费</span>
      </header>

      <section class="panel grid">
        <div><label>CPU</label><b>{{ fmtPct(server.cpu) }}</b></div>
        <div><label>内存</label><b>{{ fmtMB(server.ram_used ?? server.ram) }} / {{ fmtMB(server.ram_total) }}</b></div>
        <div><label>磁盘</label><b>{{ fmtMB(server.disk_used) }} / {{ fmtMB(server.disk_total) }}</b></div>
        <div><label>↓ / ↑ 速度</label><b>{{ fmtSpeed(server.net_in_speed ?? server.net_in) }} / {{ fmtSpeed(server.net_out_speed ?? server.net_out) }}</b></div>
        <div><label>流量 ↓/↑</label><b>{{ fmtBytes(server.net_rx ?? server.traffic_in) }} / {{ fmtBytes(server.net_tx ?? server.traffic_out) }}</b></div>
        <div><label>运行时间</label><b>{{ fmtUptime(server.uptime) }}</b></div>
        <div v-if="server.os"><label>系统</label><b>{{ server.os }}</b></div>
        <div v-if="String(server.ip_v4 ?? '0') === '1'"><label>IPv4</label><b>有</b></div>
        <div v-if="String(server.ip_v6 ?? '0') === '1'"><label>IPv6</label><b>有</b></div>
      </section>

      <section v-if="gpus.length" class="panel">
        <h3>GPU</h3>
        <div v-for="g in gpus" :key="g.id" class="gpu">
          <b>{{ g.name }}</b>
          <span class="muted">{{ typeof g.info === 'object' ? JSON.stringify(g.info) : g.info }}</span>
        </div>
      </section>

      <div class="ranges">
        <button
          v-for="h in ALLOWED_HOURS" :key="h"
          :class="{ active: hours === h }" @click="switchHours(h)"
        >{{ HOUR_LABELS[h] }}</button>
      </div>

      <section class="panel"><h3>CPU %</h3><LineChart :series="cpuSeries" :times="times" unit="%" /></section>
      <section class="panel"><h3>内存 %</h3><LineChart :series="memSeries" :times="times" unit="%" /></section>
      <section class="panel"><h3>网络 B/s</h3><LineChart :series="netSeries" :times="times" /></section>
      <section v-if="diskSeries" class="panel"><h3>磁盘 IO</h3><LineChart :series="diskSeries" :times="times" /></section>
      <section v-if="hasPing" class="panel"><h3>延时 ms</h3><LineChart :series="pingSeries" :times="times" unit="ms" /></section>
      <section v-if="hasLoss" class="panel"><h3>丢包 %</h3><LineChart :series="lossSeries" :times="times" unit="%" /></section>
    </template>
    <p v-else class="hint">加载中…</p>
  </main>
</template>

<style scoped>
.wrap { max-width: 960px; margin: 0 auto; padding: 20px 16px 8px; font-variant-numeric: tabular-nums; }
.back { background: none; border: none; color: var(--muted); cursor: pointer; font-size: 14px; padding: 0 0 12px; }
.back:hover { color: var(--text); }
.head { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
.head h2 { margin: 0; font-size: 20px; }
.dot { width: 9px; height: 9px; border-radius: 50%; background: #e5484d; }
.dot.on { background: #30a46c; }
.muted { color: var(--muted); font-size: 13px; }
.panel { background: var(--card); border: 1px solid var(--border); border-radius: 18px; padding: 18px; margin-bottom: 14px; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: var(--shadow); }
.panel h3 { margin: 0 0 10px; font-size: 14px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; font-size: 13px; }
.grid label { display: block; color: var(--muted); margin-bottom: 3px; }
.gpu { display: flex; gap: 12px; font-size: 13px; padding: 4px 0; }
.ranges { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.ranges button {
  border: 1px solid var(--border); background: var(--card); color: var(--muted);
  border-radius: 999px; padding: 5px 14px; cursor: pointer; font-size: 13px; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
}
.ranges button.active { color: #fff; background: var(--accent); border-color: var(--accent); }
.hint { text-align: center; color: var(--muted); padding: 48px 0; }
.hint.err { color: #e5484d; }
</style>
