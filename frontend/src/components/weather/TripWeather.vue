<template>
  <span v-if="enabled" :class="['trip-weather', { compact }]">
    <template v-if="day">
      <WeatherIcon :weather="day.dayweather" :size="18" />
      {{ report.city }} · {{ forecastLabel(day) }} {{ temperatureRange(day) }}{{ report.stale ? '（缓存）' : '' }}
      <a-button v-if="!compact && canSuggest && suggestion" size="small" type="link" @click="$emit('suggest', suggestion)">
        将「{{ suggestion }}」填入待办
      </a-button>
    </template>
    <template v-else-if="!compact">
      {{ error || (loading ? '正在查询目的地天气…' : (report?.city || destinationName) + ' · 暂无计划日预报') }}
    </template>
    <router-link v-if="!compact" :to="{ path: '/console/weather-map', query: { city, view: 'route' } }">
      规划路线
    </router-link>
  </span>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { getDistricts } from '@/services/location'
import WeatherIcon from './WeatherIcon.vue'
import { forecastLabel, temperatureRange } from './weather'
import { useWeather } from './useWeather'

const props = defineProps({ city: String, date: String, compact: Boolean, canSuggest: Boolean, items: Array })
defineEmits(['suggest'])
const auth = useAuthStore()
const enabled = computed(() => auth.canAccessPath('/console/weather-map') && auth.user?.weather?.trips !== false)
const destinationName = ref('目的地')
const { report, error, loading } = useWeather(computed(() => {
  if (!enabled.value) return ''
  // 远期出行没有可用的高德天气预报，避免无效请求。
  const delta = Date.parse(props.date) - Date.now()
  return delta > 4 * 86400000 || delta < -2 * 86400000 ? '' : props.city
}))
watch(() => props.city, async city => {
  destinationName.value = '目的地'
  if (!enabled.value || props.compact) return
  const rows = await getDistricts().catch(() => [])
  if (city === props.city) destinationName.value = rows.find(row => row.value === city)?.label || '目的地'
}, { immediate: true })

const day = computed(() => report.value?.days.find(row => row.date === (props.date || report.value.today)))
const suggestion = computed(() => {
  const weather = forecastLabel(day.value)
  const item = /雨/.test(weather) ? '带雨伞' : /雪/.test(weather) ? '带防滑鞋' :
    Number(day.value?.daytemp) - Number(day.value?.nighttemp) >= 12 ? '带外套' : ''
  return props.items?.some(row => row.title === item) ? '' : item
})
</script>

<style scoped>
.trip-weather { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--console-text-secondary); font-size: 13px; padding-top: 10px; }
.compact { font-size: 12px; padding-top: 2px; }
.compact:empty { display: none; }
</style>
