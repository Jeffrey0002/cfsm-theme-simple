<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { setTurnstileToken, TURNSTILE_REVERIFY_EVENT } from '../utils/http.js'

// Rendered only when /api/config says turnstile_enabled === true and no
// cached verification exists. On 403 the http layer clears the cache and
// fires the reverify event; we reset the widget for a fresh token.
const props = defineProps({ siteKey: { type: String, required: true } })
const emit = defineEmits(['verified'])
const el = ref(null)
let widgetId = null

function render() {
  if (!window.turnstile || !el.value) return
  if (widgetId !== null) window.turnstile.reset(widgetId)
  else {
    widgetId = window.turnstile.render(el.value, {
      sitekey: props.siteKey,
      callback: (token) => { setTurnstileToken(token); emit('verified') },
    })
  }
}
function onReverify() { render() }

onMounted(() => {
  window.addEventListener(TURNSTILE_REVERIFY_EVENT, onReverify)
  if (window.turnstile) { render(); return }
  const s = document.createElement('script')
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  s.async = true
  s.onload = render
  s.onerror = () => { el.value.textContent = 'Turnstile 组件加载失败' }
  document.head.appendChild(s)
})
onBeforeUnmount(() => window.removeEventListener(TURNSTILE_REVERIFY_EVENT, onReverify))
</script>

<template>
  <div ref="el" class="turnstile"></div>
</template>

<style scoped>
.turnstile { display: flex; justify-content: center; padding: 24px 0; }
</style>
