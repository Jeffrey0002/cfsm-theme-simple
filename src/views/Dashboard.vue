<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import ServerCard from '../components/ServerCard.vue'
import { getServers } from '../utils/api.js'
import { getApiBases } from '../utils/config.js'
import { RealtimeChannel, mergeSample } from '../composables/useRealtime.js'
import { site, applySysConfig } from '../composables/useTheme.js'
import { fmtSpeed } from '../utils/format.js'

// /api/servers is fetched ONCE on first entry; every later update
// arrives via WS batchUpdate (throttled to <=1 render/sec in the channel).
// The only extra REST call is the visibility-restore refresh.
const servers = ref([])
const stats = ref(null)
const error = ref('')
const loading = ref(true)
let channels = []

const visible = computed(() => servers.value.filter((s) => String(s.is_hidden ?? '0') !== '1'))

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
    <div v-if="stats" class="stats">
      <span>共 <b>{{ stats.total }}</b> 台</span>
      <span class="on">在线 <b>{{ stats.online }}</b></span>
      <span class="off">离线 <b>{{ stats.offline }}</b></span>
      <span>↓ <b>{{ fmtSpeed(stats.speedIn) }}</b> ↑ <b>{{ fmtSpeed(stats.speedOut) }}</b></span>
    </div>
    <p v-if="loading" class="hint">加载中…</p>
    <p v-else-if="error" class="hint err">{{ error }}</p>
    <p v-else-if="!visible.length" class="hint">暂无服务器</p>
    <div v-else class="cards">
      <ServerCard v-for="s in visible" :key="`${s.__base}-${s.id}`" :server="s" />
    </div>
  </main>
</template>

<style scoped>
.wrap { max-width: 1200px; margin: 0 auto; padding: 20px 16px 8px; }
.stats { display: flex; gap: 20px; font-size: 14px; color: var(--muted); margin-bottom: 16px; font-variant-numeric: tabular-nums; }
.stats b { color: var(--text); }
.stats .on b { color: #30a46c; }
.stats .off b { color: #e5484d; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
.hint { text-align: center; color: var(--muted); padding: 48px 0; }
.hint.err { color: #e5484d; }
</style>
