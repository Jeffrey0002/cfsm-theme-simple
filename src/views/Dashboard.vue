<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import ServerCard from '../components/ServerCard.vue'
import { getServers } from '../utils/api.js'
import { getApiBases } from '../utils/config.js'
import { RealtimeChannel, mergeSample } from '../composables/useRealtime.js'
import { site, applySysConfig } from '../composables/useTheme.js'
import { fmtSpeed, fmtBytes, monthlyUsed, trafficLimitBytes, bestPing, timeoutNets, regionCode, flagEmoji, isOnline } from '../utils/format.js'

// /api/servers is fetched ONCE on first entry; every later update
// arrives via WS batchUpdate (throttled to <=1 render/sec in the channel).
// The only extra REST call is the visibility-restore refresh.
const servers = ref([])
const stats = ref(null)
const error = ref('')
const loading = ref(true)
let channels = []

const visible = computed(() => servers.value.filter((s) => String(s.is_hidden ?? '0') !== '1'))


// ---- Display aggregates (all derived from the already-loaded list) ----
const onlineList = computed(() => visible.value.filter((s) => isOnline(s)))
const regionCount = computed(() => new Set(visible.value.map(regionCode).filter(Boolean)).size)
// Monthly total: sum of reported monthly usage; offline machines report
// null and are excluded (counted in monthlyReported), never treated as 0.
const monthlyTotal = computed(() => {
  const vals = visible.value.map(monthlyUsed).filter((v) => v != null)
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null
})
const monthlyReported = computed(() => visible.value.filter((s) => monthlyUsed(s) != null).length)
// Average of each online machine's best (smallest) net ping.
const avgBestPing = computed(() => {
  const vals = onlineList.value.map(bestPing).filter((v) => v != null)
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null
})
// Timed-out net cells among online machines (ping === null), shown as-is.
const timeoutCount = computed(() => onlineList.value.reduce((a, s) => a + timeoutNets(s), 0))
// Live speed summed from online machines so WS updates move the numbers.
const liveIn = computed(() => onlineList.value.reduce((a, s) => a + (Number(s.net_in_speed ?? s.net_in) || 0), 0))
const liveOut = computed(() => onlineList.value.reduce((a, s) => a + (Number(s.net_out_speed ?? s.net_out) || 0), 0))
// Traffic ranking by monthly usage desc. Bar = share of limit when a limit
// is set, otherwise relative to the top machine (labelled as relative).
const ranking = computed(() => {
  const rows = visible.value
    .map((s) => ({ s, used: monthlyUsed(s), limit: trafficLimitBytes(s) }))
    .filter((r) => r.used != null)
    .sort((a, b) => b.used - a.used)
    .slice(0, 5)
  const max = rows[0]?.used || 0
  return rows.map((r) => ({
    ...r,
    pct: r.limit ? (r.used / r.limit) * 100 : null,
    bar: r.limit ? Math.min((r.used / r.limit) * 100, 100) : (max ? (r.used / max) * 100 : 0),
  }))
})
const rankingHasLimit = computed(() => ranking.value.some((r) => r.limit))
const anyLimit = computed(() => visible.value.some((s) => trafficLimitBytes(s)))

function normalize(data, base) {
  const list = data?.servers || data?.data?.servers || data?.data || []
  return (Array.isArray(list) ? list : []).map((s) => ({ ...s, __base: base }))
}

async function loadOnce() {
  const bases = getApiBases()
  const all = []
  let agg = { total: 0, online: 0, offline: 0 }
  for (const base of bases) {
    const data = await getServers(base)
    if (data?.sysConfig) applySysConfig(data.sysConfig)
    all.push(...normalize(data, base))
    const st = data?.stats || data?.data?.stats
    if (st) {
      agg.total += Number(st.total || 0)
      agg.online += Number(st.online || 0)
      agg.offline += Number(st.offline || 0)
      agg.speedIn = (agg.speedIn || 0) + Number(st.globalSpeedIn || 0)
      agg.speedOut = (agg.speedOut || 0) + Number(st.globalSpeedOut || 0)
    }
  }
  servers.value = all
  stats.value = agg.total ? agg : null
  return bases
}

function connectAll(bases) {
  channels.forEach((c) => c.disconnect())
  channels = bases.map((base) => {
    // Each backend's WS subscribes only to that backend's own server IDs.
    const ids = servers.value.filter((s) => s.__base === base).map((s) => s.id)
    const ch = new RealtimeChannel({
      subscribe: 'all',
      ids,
      base,
      timeoutMinutes: site.value.wsTimeoutMinutes,
      onFlush(batch) {
        for (const [id, sample] of batch) {
          const target = servers.value.find((s) => String(s.id) === id && s.__base === base)
          if (target) mergeSample(target, sample)
        }
        servers.value = [...servers.value]
      },
      onVisibleRefetch: async () => { await loadOnce() },
    })
    ch.connect()
    return ch
  })
}

onMounted(async () => {
  try {
    const bases = await loadOnce()
    connectAll(bases)
  } catch (e) {
    error.value = `加载失败：${e.message}`
  } finally {
    loading.value = false
  }
})
onBeforeUnmount(() => channels.forEach((c) => c.disconnect()))
</script>

<template>
  <main class="wrap">
    <section class="hero">
      <p class="eyebrow">Server Network · Live</p>
      <h1>{{ site.title || 'CF Server Monitor' }}</h1>
      <p class="subtitle">全球服务器 · 三网延迟 · 流量</p>
      <p v-if="stats" class="big">{{ stats.online }} <span>/ {{ stats.total }} 台在线</span></p>
      <p v-if="stats" class="summary">
        {{ regionCount }} 个地区 · 本月已用 {{ fmtBytes(monthlyTotal) }} ·
        在线机器平均最优延迟 {{ avgBestPing == null ? '—' : `${avgBestPing}ms` }} ·
        当前 {{ timeoutCount }} 路超时，全部如实显示
      </p>
    </section>

    <p v-if="loading" class="hint">加载中…</p>
    <p v-else-if="error" class="hint err">{{ error }}</p>
    <template v-else>
      <section class="metrics">
        <div class="metric">
          <label>本月总流量</label>
          <b>{{ fmtBytes(monthlyTotal) }}</b>
          <span>{{ monthlyReported }} / {{ visible.length }} 台已上报{{ anyLimit ? '' : ' · 未设限额' }}</span>
        </div>
        <div class="metric">
          <label>实时下行</label>
          <b>{{ fmtSpeed(liveIn) }}</b>
          <span>上行 {{ fmtSpeed(liveOut) }}</span>
        </div>
        <div class="metric">
          <label>平均最优延迟</label>
          <b>{{ avgBestPing == null ? '—' : `${avgBestPing} ms` }}</b>
          <span>在线机器三网最优的平均</span>
        </div>
        <div class="metric">
          <label>超时线路</label>
          <b :class="{ bad: timeoutCount > 0 }">{{ timeoutCount }} 路</b>
          <span>红色格子就是它</span>
        </div>
      </section>

      <section v-if="ranking.length" class="panel">
        <h2>流量用量排行
          <span>本月已用 {{ fmtBytes(monthlyTotal) }}{{ rankingHasLimit ? '' : ' · 进度条为相对用量（未设限额）' }}</span>
        </h2>
        <ol class="rank">
          <li v-for="(r, i) in ranking" :key="`${r.s.__base}-${r.s.id}`">
            <span class="no">{{ i + 1 }}</span>
            <span class="flag">{{ flagEmoji(r.s) }}</span>
            <span class="name">{{ r.s.name || r.s.id }}</span>
            <div class="bar"><i :style="{ width: r.bar + '%' }"></i></div>
            <span class="used">{{ r.pct == null ? '' : `${r.pct.toFixed(1)}% · ` }}{{ fmtBytes(r.used) }}</span>
          </li>
        </ol>
      </section>

      <p v-if="!visible.length" class="hint">暂无服务器</p>
      <div v-else class="cards">
        <ServerCard v-for="s in visible" :key="`${s.__base}-${s.id}`" :server="s" />
      </div>
    </template>
  </main>
</template>

<style scoped>
.wrap { max-width: 1240px; margin: 0 auto; padding: 8px 20px 8px; }
.hero { padding: 26px 2px 20px; }
.eyebrow { margin: 0; font-size: 12px; letter-spacing: .28em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.hero h1 { margin: 8px 0 2px; font-size: clamp(30px, 5vw, 46px); line-height: 1.1; letter-spacing: -.01em; }
.subtitle { margin: 0; color: var(--muted); font-size: 15px; }
.big { margin: 22px 0 6px; font-size: clamp(40px, 7vw, 64px); font-weight: 800; line-height: 1; }
.big span { font-size: clamp(18px, 3vw, 26px); font-weight: 600; color: var(--muted); }
.summary { margin: 0; color: var(--muted); font-size: 14px; }
.metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 14px; }
.metric, .panel {
  background: var(--card); border: 1px solid var(--border); border-radius: 18px;
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: var(--shadow);
}
.metric { padding: 16px 18px; }
.metric label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
.metric b { display: block; font-size: 26px; line-height: 1.15; }
.metric b.bad { color: var(--bad); }
.metric span { display: block; margin-top: 5px; font-size: 12px; color: var(--muted); }
.panel { padding: 18px; margin-bottom: 14px; }
.panel h2 { margin: 0 0 14px; font-size: 16px; }
.panel h2 span { font-size: 12px; font-weight: 400; color: var(--muted); margin-left: 8px; }
.rank { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.rank li { display: flex; align-items: center; gap: 10px; font-size: 13px; }
.rank .no { width: 18px; text-align: center; color: var(--muted); font-weight: 700; flex: none; }
.rank .flag { flex: none; }
.rank .name { width: 150px; flex: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rank .bar { flex: 1; height: 8px; border-radius: 4px; background: var(--track); overflow: hidden; }
.rank .bar i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, var(--accent), var(--accent2)); transition: width .6s; }
.rank .used { width: 150px; text-align: right; color: var(--muted); flex: none; white-space: nowrap; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px; }
.hint { text-align: center; color: var(--muted); padding: 48px 0; }
.hint.err { color: var(--bad); }
@media (max-width: 720px) {
  .metrics { grid-template-columns: 1fr 1fr; }
  .cards { grid-template-columns: 1fr; }
  .rank .name { width: 104px; }
  .rank .used { width: 104px; }
}
</style>
