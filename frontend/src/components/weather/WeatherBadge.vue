<template>
  <span class="weather-badge" :class="{ 'weather-colored': tint && day }" :data-sky="day && sky(day.dayweather)">
    <WeatherIcon v-if="day" :weather="day.dayweather" :motion="motion" :size="22" />
    <CloudSun v-else :size="18" />
    <span v-if="day && temperature">{{ temperatureRange(day) }}</span>
    <slot v-else-if="!day" />
  </span>
</template>

<script setup>
import { CloudSun } from '@lucide/vue'
import WeatherIcon from './WeatherIcon.vue'
import { sky, temperatureRange } from './weather'
import './weatherTint.css'

// 设置页与工作台共用同一个展示组件。预览只接收样例，不会定位或查询高德。
defineProps({ day: Object, motion: Boolean, tint: Boolean, temperature: Boolean })
</script>

<style scoped>
.weather-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 30px;
  padding-inline: 8px;
  border: 1px solid var(--weather-border, var(--console-border));
  border-radius: 6px;
  background: var(--weather-fill, var(--console-surface));
  color: var(--console-text);
  font-size: 13px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
