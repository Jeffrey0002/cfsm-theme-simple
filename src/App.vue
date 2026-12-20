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
:root {
  --bg: #f6f7f9; --card: #ffffff; --text: #1a1d21; --muted: #6b7280;
  --border: #e5e7eb; --track: #eceef1; --accent: #4c8dff;
}
:root[data-theme='dark'] {
  --bg: #111417; --card: #1a1e23; --text: #e8eaed; --muted: #9aa3ad;
  --border: #2a2f36; --track: #262b31; --accent: #5b9dff;
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.app { min-height: 100vh; background-size: cover; background-position: center; background-attachment: fixed; }
.topbar {
  max-width: 1200px; margin: 0 auto; padding: 18px 16px 4px;
  display: flex; align-items: center; justify-content: space-between;
}
.topbar .title { font-size: 18px; font-weight: 700; color: var(--text); text-decoration: none; }
.topbar .admin { font-size: 13px; color: var(--muted); text-decoration: none; }
.topbar .admin:hover { color: var(--text); }
.hint { text-align: center; color: var(--muted); padding: 48px 0; }
.hint.err { color: #e5484d; }
</style>
