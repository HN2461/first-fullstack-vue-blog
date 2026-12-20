<template>
  <a-popover v-if="!mobile" v-model:open="open" placement="bottomRight" trigger="click" overlay-class-name="weather-popover">
    <a-tooltip :title="open ? '' : title">
      <a-button type="text" class="enterprise-icon-action" :class="{ 'with-temperature': showTemp }" :aria-label="title">
        <template #icon>
          <WeatherIcon v-if="todayForecast" :weather="todayForecast.dayweather" :motion="prefs.motion" />
          <CloudSun v-else :size="18" />
        </template>
        <span v-if="showTemp">{{ temperatureRange(todayForecast) }}</span>
      </a-button>
    </a-tooltip>
    <template #content><Panel v-if="open" /></template>
  </a-popover>
  <a-drawer v-else v-model:open="open" title="天气" :width="'min(390px, 100vw)'" :body-style="{ padding: '14px' }">
    <Panel v-if="open" />
  </a-drawer>
</template>

<script setup>
import { computed, ref } from 'vue'
import { CloudSun } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import { useWeather } from './useWeather'
import { weatherPreferences } from './weather'
import WeatherIcon from './WeatherIcon.vue'
import WeatherPanel from './WeatherPanel.vue'
import { h } from 'vue'
import { forecastLabel, temperatureRange } from './weather'

const props = defineProps({ mobile: Boolean, term: String })
const auth = useAuthStore()
const open = ref(false)
const prefs = computed(() => weatherPreferences(auth.user?.weather))
const city = computed(() => prefs.value.city)
const { report, loading, error, load } = useWeather(city)
const todayForecast = computed(() => report.value?.days.find(day => day.date === report.value.today) || report.value?.days[0])
const showTemp = computed(() => todayForecast.value && prefs.value.mode === 'temperature')
const title = computed(() => {
  if (!todayForecast.value) return city.value ? '天气预报' : '天气预报 · 选择常用城市'
  return [
    report.value.city,
    forecastLabel(todayForecast.value),
    temperatureRange(todayForecast.value),
    report.value.forecastCheckedAt && ('本站获取 ' + new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    }).format(new Date(report.value.forecastCheckedAt))),
    report.value.forecastTime && ('高德发布 ' + report.value.forecastTime.slice(11, 16)),
    (report.value.stale || error.value) ? '缓存数据' : ''
  ].filter(Boolean).join(' · ')
})

// 顶部和天气页共享同一城市预报缓存，打开两处不会重复访问高德。
const Panel = () => h(WeatherPanel, {
  prefs: prefs.value, report: report.value, loading: loading.value, error: error.value,
  term: props.term, onRefresh: () => load(true)
})
defineExpose({ show: () => { open.value = true } })
</script>

<style>
.weather-popover .ant-popover-inner { background: var(--console-surface); border: 1px solid var(--console-border); border-radius: 8px; }
.enterprise-topnav-actions .ant-btn.enterprise-icon-action.with-temperature { width: auto; min-width: 56px; padding-inline: 4px; font-variant-numeric: tabular-nums; }
</style>
