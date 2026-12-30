<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'

// Lightweight falling-sakura overlay. Pure canvas, no network, pauses
// when the tab is hidden, and stays off for reduced-motion users.
const canvas = ref(null)
let raf = 0
let petals = []
let w = 0
let h = 0

function resize() {
  const c = canvas.value
  if (!c) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  w = window.innerWidth
  h = window.innerHeight
  c.width = w * dpr
  c.height = h * dpr
  c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
}

function spawn(initial) {
  return {
    x: Math.random() * w,
    y: initial ? Math.random() * h : -20,
    size: 5 + Math.random() * 7,
    speed: 0.35 + Math.random() * 0.75,
    sway: 0.6 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.02,
    alpha: 0.35 + Math.random() * 0.45,
  }
}

function draw(t) {
  const c = canvas.value
  if (!c) return
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, w, h)
  for (const p of petals) {
    p.y += p.speed
    p.x += Math.sin(t / 900 + p.phase) * p.sway * 0.35 + 0.18
    p.rot += p.rotSpeed
    if (p.y > h + 24 || p.x > w + 24) Object.assign(p, spawn(false), { x: Math.random() * w * 0.9 })
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.rot)
    ctx.globalAlpha = p.alpha
    ctx.fillStyle = '#ffb7c5'
    // Petal: two quadratic curves meeting at a notched tip.
    ctx.beginPath()
    ctx.moveTo(0, -p.size)
    ctx.quadraticCurveTo(p.size * 0.9, -p.size * 0.35, 0, p.size)
    ctx.quadraticCurveTo(-p.size * 0.9, -p.size * 0.35, 0, -p.size)
    ctx.fill()
    ctx.restore()
  }
  raf = requestAnimationFrame(draw)
}

function onVisibility() {
  cancelAnimationFrame(raf)
  if (!document.hidden) raf = requestAnimationFrame(draw)
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  resize()
  const count = Math.min(34, Math.max(16, Math.floor(w / 42)))
  petals = Array.from({ length: count }, () => spawn(true))
  raf = requestAnimationFrame(draw)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<template>
  <canvas ref="canvas" class="sakura" aria-hidden="true"></canvas>
</template>

<style scoped>
.sakura {
  position: fixed; inset: 0; width: 100%; height: 100%;
  pointer-events: none; z-index: 3;
}
</style>
