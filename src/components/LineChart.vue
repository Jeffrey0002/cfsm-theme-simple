<script setup>
import { computed, ref } from 'vue'
// Multi-series SVG line chart with press-and-scrub inspection:
// touch/mouse down + slide shows a vertical guide, dots, and a tooltip
// with the time and every series value at that point.
const props = defineProps({
  series: { type: Array, default: () => [] },
  times: { type: Array, default: () => [] },
  height: { type: Number, default: 140 },
  unit: { type: String, default: '' },
})
const W = 720
const max = computed(() => {
  let m = 0
  for (const s of props.series) for (const v of s.values) if (typeof v === 'number' && v > m) m = v
  return m || 1
})
function line(values) {
  const step = W / Math.max(values.length - 1, 1)
  return values
    .map((v, i) => (typeof v === 'number' ? `${(i * step).toFixed(1)},${(props.height - 4 - (v / max.value) * (props.height - 12)).toFixed(1)}` : null))
    .filter(Boolean)
    .join(' ')
}
function fmt(v) {
  if (v === null) return 'Timeout'
  if (typeof v !== 'number') return '-'
  return `${v.toFixed(props.unit === '%' ? 2 : 1)}${props.unit}`
}
function last(values) {
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] === null) return 'Timeout'
    if (typeof values[i] === 'number') return fmt(values[i])
    if (values[i] === false || values[i] === undefined) continue
  }
  return '-'
}
const visible = computed(() => props.series.filter((s) => s.values.some((v) => v !== false && v !== undefined)))
const count = computed(() => Math.max(0, ...props.series.map((s) => s.values.length)))

const active = ref(-1)
const box = ref(null)
function pick(e) {
  const el = box.value
  if (!el || count.value < 2) return
  const r = el.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
  active.value = Math.round(ratio * (count.value - 1))
}
function onDown(e) {
  e.currentTarget.setPointerCapture?.(e.pointerId)
  pick(e)
}
function onMove(e) {
  if (e.buttons || e.pointerType === 'touch') pick(e)
}
function onUp() { active.value = -1 }
const activeX = computed(() => (active.value < 0 || count.value < 2 ? 0 : (active.value / (count.value - 1)) * 100))
const activeTime = computed(() => {
  const t = props.times[active.value]
  if (!t) return ''
  const d = new Date(t)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
})
function dotY(v) {
  return typeof v === 'number' ? props.height - 4 - (v / max.value) * (props.height - 12) : null
}
</script>

<template>
  <div class="chart">
    <div class="legend">
      <span v-for="s in visible" :key="s.name" class="item">
        <i :style="{ background: s.color }"></i>{{ s.name }}
        <b>{{ active >= 0 ? fmt(s.values[active]) : last(s.values) }}</b>
      </span>
      <span v-if="active >= 0 && activeTime" class="when">{{ activeTime }}</span>
      <span v-if="!visible.length" class="empty">无数据</span>
    </div>
    <div
      ref="box" class="plot"
      @pointerdown="onDown" @pointermove="onMove"
      @pointerup="onUp" @pointercancel="onUp" @pointerleave="onUp"
      @contextmenu.prevent
    >
      <svg :viewBox="`0 0 ${W} ${height}`" preserveAspectRatio="none" :style="{ height: height + 'px' }">
        <polyline
          v-for="s in visible" :key="s.name"
          :points="line(s.values)" fill="none" :stroke="s.color" stroke-width="1.5"
          vector-effect="non-scaling-stroke"
        />
        <template v-if="active >= 0">
          <line :x1="(activeX / 100) * W" :x2="(activeX / 100) * W" y1="0" :y2="height" stroke="rgba(255,255,255,.55)" stroke-width="1" vector-effect="non-scaling-stroke" />
          <circle
            v-for="s in visible" :key="`d-${s.name}`"
            v-show="dotY(s.values[active]) != null"
            :cx="(activeX / 100) * W" :cy="dotY(s.values[active]) || 0" r="3.5"
            :fill="s.color" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"
          />
        </template>
      </svg>
      <div
        v-if="active >= 0" class="tip"
        :style="{ left: `clamp(64px, ${activeX}%, calc(100% - 64px))` }"
      >
        <div v-if="activeTime" class="tip-time">{{ activeTime }}</div>
        <div v-for="s in visible" :key="`t-${s.name}`" class="tip-row">
          <i :style="{ background: s.color }"></i>{{ s.name }}<b>{{ fmt(s.values[active]) }}</b>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.plot { position: relative; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: crosshair; }
.chart svg { width: 100%; display: block; }
.legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--muted); margin-bottom: 4px; align-items: center; }
.legend .item { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
.legend i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.legend b { color: var(--text); font-weight: 600; min-width: 52px; }
.legend .when { color: var(--accent); font-variant-numeric: tabular-nums; }
.empty { color: var(--muted); }
.tip {
  position: absolute; top: 2px; transform: translateX(-50%); z-index: 4;
  background: rgba(10, 8, 24, .88); border: 1px solid var(--border); border-radius: 10px;
  padding: 7px 10px; font-size: 12px; color: var(--muted); pointer-events: none;
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); white-space: nowrap;
}
.tip-time { color: var(--text); font-weight: 600; margin-bottom: 3px; font-variant-numeric: tabular-nums; }
.tip-row { display: flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.tip-row i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.tip-row b { color: var(--text); margin-left: auto; padding-left: 12px; }
</style>
