<script setup>
import { ref, computed, onMounted } from 'vue'
import AppFooter from './components/AppFooter.vue'
import TurnstileWidget from './components/TurnstileWidget.vue'
import { getConfig } from './utils/api.js'
import { applyConfig, site } from './composables/useTheme.js'

// /api/config is fetched exactly once for the whole page lifecycle
// (cached in utils/api.js); route changes never refetch it.
const ready = ref(false)
const error = ref('')
const turnstilePassed = ref(!!localStorage.getItem('turnstile_verified'))

const needTurnstile = computed(() =>
  site.value.turnstileEnabled && site.value.turnstileSiteKey && !turnstilePassed.value,
)
const bgStyle = computed(() =>
  site.value.background ? { backgroundImage: `url(${site.value.background})` } : {},
)

onMounted(async () => {
  try {
    applyConfig(await getConfig())
    ready.value = true
  } catch (e) {
    // Surface the error; never silently redirect elsewhere.
    error.value = `配置加载失败：${e.message}`
  }
})
</script>

<template>
  <div class="app" :style="bgStyle">
    <header class="topbar">
      <router-link to="/" class="title">{{ site.title || 'CF Server Monitor' }}</router-link>
      <a class="admin" href="/admin#/admin">管理</a>
    </header>
    <p v-if="error" class="hint err">{{ error }}</p>
    <TurnstileWidget
      v-else-if="ready && needTurnstile"
      :site-key="site.turnstileSiteKey"
      @verified="turnstilePassed = true"
    />
    <router-view v-else-if="ready" />
    <p v-else class="hint">加载中…</p>
    <AppFooter />
  </div>
</template>

<style>
/* Glassmorphism theme modelled on a dark "live network" dashboard:
   deep purple-black base in dark mode, light glass in light mode.
   The light/dark mechanism itself is unchanged (backend preference). */
:root {
  --bg: #eef0f7; --card: rgba(255, 255, 255, .62); --text: #17142b; --muted: #6a6785;
  --border: rgba(80, 70, 160, .16); --track: rgba(80, 70, 160, .14); --accent: #6d5cff;
  --accent2: #00b8a9; --ok: #12a150; --bad: #e5484d; --warn: #e8930c;
  --cell: rgba(255, 255, 255, .5); --cell-bad: rgba(229, 72, 77, .12);
  --glow1: rgba(109, 92, 255, .22); --glow2: rgba(0, 184, 169, .16);
  --shadow: 0 10px 30px rgba(60, 50, 140, .12);
  --scrim1: rgba(255, 255, 255, .34); --scrim2: rgba(255, 255, 255, .52);
}
:root[data-theme='dark'] {
  --bg: #eef0f7; --card: rgba(255, 255, 255, .62); --text: #17142b; --muted: #5d5a78;
  --border: rgba(255, 255, 255, .55); --track: rgba(80, 70, 160, .14); --accent: #6d5cff;
  --accent2: #00a896; --ok: #12a150; --bad: #e5484d; --warn: #d97706;
  --cell: rgba(255, 255, 255, .5); --cell-bad: rgba(229, 72, 77, .12);
  --glow1: rgba(109, 92, 255, .22); --glow2: rgba(0, 184, 169, .16);
  --shadow: 0 10px 30px rgba(60, 50, 140, .16);
  --scrim1: rgba(255, 255, 255, .34); --scrim2: rgba(255, 255, 255, .52);
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-variant-numeric: tabular-nums;
}
.app {
  min-height: 100vh; background-size: cover; background-position: center; background-attachment: fixed;
  background-image:
    linear-gradient(var(--scrim1), var(--scrim2)),
    radial-gradient(900px 480px at 12% -8%, var(--glow1), transparent 60%),
    radial-gradient(800px 440px at 88% -6%, var(--glow2), transparent 60%);
}
.topbar {
  max-width: 1240px; margin: 0 auto; padding: 18px 20px 0;
  display: flex; align-items: center; justify-content: space-between;
}
.topbar .title { font-size: 15px; font-weight: 700; letter-spacing: .04em; color: var(--text); text-decoration: none; }
.topbar .admin {
  font-size: 13px; color: var(--muted); text-decoration: none;
  border: 1px solid var(--border); border-radius: 999px; padding: 5px 14px;
  background: var(--card); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
}
.topbar .admin:hover { color: var(--text); border-color: var(--accent); }
.hint { text-align: center; color: var(--muted); padding: 48px 0; }
.hint.err { color: var(--bad); }
</style>
