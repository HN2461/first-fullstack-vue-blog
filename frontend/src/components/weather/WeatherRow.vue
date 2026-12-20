<template>
  <button type="button" class="weather-row">
    <template v-if="report">
      <strong>{{ report.city }}</strong>
      <WeatherIcon :weather="today?.dayweather" />
      <span>{{ today ? forecastLabel(today) + ' ' + temperatureRange(today) : '暂无预报' }}</span>
      <span v-for="day in report.days.slice(0, 2)" :key="day.date">
        {{ day.date === report.today ? '今天' : day.date.slice(5) }} {{ forecastLabel(day) }} {{ temperatureRange(day) }}
      </span>
      <small v-if="report.stale || error">缓存</small>
    </template>
    <span v-else>{{ city }} · {{ error || '查询中…' }}</span>
  </button>
</template>
<script setup>
import { computed } from 'vue'
import WeatherIcon from './WeatherIcon.vue'
import { useWeather } from './useWeather'
import { forecastLabel, temperatureRange } from './weather'
const props = defineProps({ city: String })
const { report, error } = useWeather(computed(() => props.city))
const today = computed(() => report.value?.days.find(day => day.date === report.value.today) || report.value?.days[0] || null)
</script>
<style scoped>
.weather-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; background: var(--console-surface); color: var(--console-text); border: none; border-bottom: 1px solid var(--console-border); cursor: pointer; padding: 8px; }
.weather-row:hover { background: var(--console-surface-muted); }
.weather-row strong { min-width: 100px; text-align: left; }
</style>
