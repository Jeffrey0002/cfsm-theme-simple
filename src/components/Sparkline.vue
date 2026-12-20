<script setup>
import { computed } from 'vue'
// Tiny inline SVG sparkline. Values: number|null|false.
// false/absent = gap (not configured), null = timeout (gap + marker), 0 = valid.
const props = defineProps({
  values: { type: Array, default: () => [] },
  width: { type: Number, default: 120 },
  height: { type: Number, default: 28 },
  stroke: { type: String, default: 'currentColor' },
})
const points = computed(() => {
  const nums = props.values.filter((v) => typeof v === 'number')
  if (!nums.length) return ''
  const max = Math.max(...nums, 1)
  const step = props.width / Math.max(props.values.length - 1, 1)
  return props.values
    .map((v, i) => (typeof v === 'number' ? `${(i * step).toFixed(1)},${(props.height - 2 - (v / max) * (props.height - 4)).toFixed(1)}` : null))
    .filter(Boolean)
    .join(' ')
})
const timeouts = computed(() => {
  const step = props.width / Math.max(props.values.length - 1, 1)
  return props.values.map((v, i) => (v === null ? i * step : null)).filter((v) => v !== null)
})
</script>

<template>
  <svg :width="width" :height="height" class="spark" aria-hidden="true">
    <polyline v-if="points" :points="points" fill="none" :stroke="stroke" stroke-width="1.5" />
    <circle v-for="(x, i) in timeouts" :key="i" :cx="x" :cy="height - 2" r="1.6" fill="#e5484d" />
  </svg>
</template>

<style scoped>
.spark { display: block; }
</style>
