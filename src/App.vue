<script setup>
import { ref, computed, onMounted } from 'vue'
import AppFooter from './components/AppFooter.vue'
import TurnstileWidget from './components/TurnstileWidget.vue'
import SakuraCanvas from './components/SakuraCanvas.vue'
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
    <SakuraCanvas />
    <header class="topbar">
      <span></span>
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
  --bg: #07040f; --card: rgba(10, 8, 24, .42); --text: #f2f0ff; --muted: #c3bfe0;
  --border: rgba(255, 255, 255, .14); --track: rgba(255, 255, 255, .14); --accent: #a78bfa;
  --accent2: #2dd4bf; --ok: #34d399; --bad: #fb7185; --warn: #fbbf24;
  --cell: rgba(10, 8, 24, .38); --cell-bad: rgba(251, 113, 133, .18);
  --glow1: rgba(109, 92, 255, .32); --glow2: rgba(45, 212, 191, .14);
  --shadow: 0 14px 36px rgba(0, 0, 0, .35);
  --scrim1: rgba(7, 4, 15, .26); --scrim2: rgba(7, 4, 15, .40);
}
:root[data-theme='dark'] {
  --bg: #07040f; --card: rgba(10, 8, 24, .42); --text: #f2f0ff; --muted: #c3bfe0;
  --border: rgba(255, 255, 255, .14); --track: rgba(255, 255, 255, .14); --accent: #a78bfa;
  --accent2: #2dd4bf; --ok: #34d399; --bad: #fb7185; --warn: #fbbf24;
  --cell: rgba(10, 8, 24, .38); --cell-bad: rgba(251, 113, 133, .18);
  --glow1: rgba(109, 92, 255, .32); --glow2: rgba(45, 212, 191, .14);
  --shadow: 0 14px 36px rgba(0, 0, 0, .35);
  --scrim1: rgba(7, 4, 15, .26); --scrim2: rgba(7, 4, 15, .40);
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-variant-numeric: tabular-nums;
}
.app { min-height: 100vh; position: relative; }
.app::before {
  content: ''; position: fixed; left: 0; right: 0; top: -160px; bottom: -160px; z-index: 0; pointer-events: none;
  transform: translateZ(0); will-change: transform;
  background-image:
    linear-gradient(var(--scrim1), var(--scrim2)),
    radial-gradient(900px 480px at 12% -8%, var(--glow1), transparent 60%),
    radial-gradient(800px 440px at 88% -6%, var(--glow2), transparent 60%);
}
.app > *:not(.sakura) { position: relative; z-index: 1; }
.topbar { display: flex; justify-content: flex-end; align-items: center; padding: 10px 20px 0; max-width: 1240px; margin: 0 auto; }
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
