<script setup>
import { computed } from 'vue'
// Minimal multi-series SVG line chart for history rows.
// Series: [{ name, color, values: (number|null|false)[] }]
const props = defineProps({
  series: { type: Array, default: () => [] },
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
function last(values) {
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] === null) return 'Timeout'
    if (typeof values[i] === 'number') return `${values[i].toFixed(1)}${props.unit}`
    if (values[i] === false || values[i] === undefined) continue
  }
  return '-'
}
const visible = computed(() => props.series.filter((s) => s.values.some((v) => v !== false && v !== undefined)))
</script>

<template>
  <div class="chart">
    <div class="legend">
      <span v-for="s in visible" :key="s.name" class="item">
        <i :style="{ background: s.color }"></i>{{ s.name }}
        <b>{{ last(s.values) }}</b>
      </span>
      <span v-if="!visible.length" class="empty">无数据</span>
    </div>
    <svg :viewBox="`0 0 ${W} ${height}`" preserveAspectRatio="none" :style="{ height: height + 'px' }">
      <polyline
        v-for="s in visible" :key="s.name"
        :points="line(s.values)" fill="none" :stroke="s.color" stroke-width="1.5"
        vector-effect="non-scaling-stroke"
      />
    </svg>
  </div>
</template>

<style scoped>
.chart svg { width: 100%; display: block; }
.legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.legend .item { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
.legend i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.legend b { color: var(--text); font-weight: 600; min-width: 52px; }
.empty { color: var(--muted); }
</style>
