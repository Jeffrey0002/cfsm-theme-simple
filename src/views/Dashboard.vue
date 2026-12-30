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
    </section>

    <p v-if="loading" class="hint">加载中…</p>
    <p v-else-if="error" class="hint err">{{ error }}</p>
    <template v-else>
      <section class="metrics">
        <div class="metric down">
          <label><span class="arrow">↓</span>实时下行</label>
          <b>{{ fmtSpeed(liveIn) }}</b>
          <span>在线机器合计下载</span>
        </div>
        <div class="metric up">
          <label><span class="arrow">↑</span>实时上行</label>
          <b>{{ fmtSpeed(liveOut) }}</b>
          <span>在线机器合计上传</span>
        </div>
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
.hero { padding: 10px 2px 16px; }
.eyebrow { margin: 0; font-size: 12px; letter-spacing: .28em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.hero h1 { margin: 6px 0 2px; font-size: clamp(28px, 4.5vw, 40px); line-height: 1.1; letter-spacing: -.01em; }
.subtitle { margin: 0; color: var(--muted); font-size: 15px; }
.metrics { display: flex; gap: 14px; margin-bottom: 14px; width: 100%; box-sizing: border-box; }
.metric {
  background: var(--card); border: 1px solid var(--border); border-radius: 18px;
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: var(--shadow);
}
.metric { padding: 20px 12px; text-align: center; flex: 1 1 0; width: 0; min-width: 0; height: 138px; overflow: hidden; box-sizing: border-box; }
.metric .arrow { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; font-size: 13px; flex: none; line-height: 1; }
.metric.down .arrow { background: rgba(167,139,250,.22); color: var(--accent); }
.metric.up .arrow { background: rgba(45,212,191,.18); color: var(--accent2); }
.metric b { font-size: clamp(18px, 5.2vw, 34px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.metric label { display: flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; overflow: hidden; max-width: 100%; }
.metric span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.metric label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
.metric b { display: block; font-size: 26px; line-height: 1.15; }
.metric b.bad { color: var(--bad); }
.metric span { display: block; margin-top: 5px; font-size: 12px; color: var(--muted); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px; }
.hint { text-align: center; color: var(--muted); padding: 48px 0; }
.hint.err { color: var(--bad); }
@media (max-width: 720px) {
  .cards { grid-template-columns: 1fr; }
}
</style>
