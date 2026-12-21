<template>
  <svg viewBox="0 0 48 48" :width="size" :height="size" aria-hidden="true" :class="['sky', kind, { moving: motion }]">
    <g v-if="kind === 'sun' || kind === 'partly'" :transform="kind === 'partly' ? 'translate(3 1) scale(.72)' : ''">
      <circle cx="24" cy="24" r="12" fill="#f6b73c"/>
      <g class="rays" stroke="#eaa126" stroke-width="3.2" stroke-linecap="round">
        <path v-for="i in 8" :key="i" d="M24 3v4" :transform="'rotate(' + i * 45 + ' 24 24)'"/>
      </g>
    </g>
    <g v-if="kind === 'night'">
      <path fill="#869bd7" d="M30 4a20 20 0 1 0 14 26A17 17 0 0 1 30 4Z"/>
      <path fill="#e5af49" d="m36 6 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>
    </g>
    <g v-else-if="kind === 'wind'" fill="none" stroke="#60a5ac" stroke-width="4" stroke-linecap="round">
      <path d="M4 16h18a6 6 0 1 0-6-6M7 24h30a6 6 0 1 0-6-6M5 32h19a5 5 0 1 1-5 5"/>
    </g>
    <g v-else-if="kind !== 'sun'" :transform="['cloud','partly'].includes(kind) ? 'translate(0 7)' : ''">
      <path class="cloud-shape" fill="currentColor" d="M12 30a9 9 0 1 1 1-18 13 13 0 0 1 25 3 8 8 0 0 1-1 16H12Z"/>
      <path v-if="kind === 'storm'" fill="#efb634" d="M24 22h9l-8 10h6L17 47l4-12h-6Z"/>
      <g v-if="kind === 'rain' || kind === 'snow'" class="drops" stroke="currentColor" stroke-linecap="round" stroke-width="4">
        <path v-for="x in [14,25,36]" :key="x" :transform="'translate(' + x + ' 36)'" :d="kind === 'snow' ? 'M-2 2h4M0 0v4' : 'M0 0l-3 6'"/>
      </g>
      <path v-if="kind === 'fog'" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M7 36h30M15 42h26"/>
    </g>
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { sky } from './weather'
const props = defineProps({ weather: String, time: String, night: Boolean, size: { type: Number, default: 23 }, motion: Boolean })
const kind = computed(() => {
  if (props.night && props.weather === '晴') return 'night'
  if (props.night && props.weather === '多云') return 'cloud'
  return sky(props.weather, props.time)
})
</script>

<style scoped>
.sky { display: block; color: #8ba2bc; flex: none; }
.rain { color: #498dc7; }
.storm { color: #8079b8; }
.snow { color: #65aaca; }
.fog { color: #8ca4a6; }
@media (prefers-reduced-motion: no-preference) {
  .moving .rays { transform-origin: center; animation: rays 22s linear infinite; }
  .moving .drops { animation: fall 2s ease-in infinite; }
  .moving .cloud-shape, .moving.wind path { animation: drift 3s ease-in-out infinite alternate; }
}
@keyframes rays { to { transform: rotate(360deg); } }
@keyframes fall { 0% { transform: translateY(-3px); opacity: .2; } 45% { opacity: 1; } 100% { transform: translateY(3px); opacity: .3; } }
@keyframes drift { from { transform: translateX(-2px); } to { transform: translateX(2px); } }
</style>
