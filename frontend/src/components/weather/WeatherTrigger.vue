<template>
  <a-config-provider :theme="popupTheme">
    <a-popover v-if="!mobile" v-model:open="open" placement="bottomLeft" trigger="click" overlay-class-name="weather-popover">
      <a-tooltip :title="open ? '' : title">
        <button class="welcome-weather" type="button" :aria-label="title" :aria-expanded="open">
          <Badge />
        </button>
      </a-tooltip>
      <template #content><Panel v-if="open" /></template>
    </a-popover>
    <template v-else>
      <button class="welcome-weather" type="button" :aria-label="title" :aria-expanded="open" @click="open = true">
        <Badge />
      </button>
      <a-drawer v-model:open="open" title="天气预报" :width="'min(390px, 100vw)'" :body-style="{ padding: '14px' }">
        <Panel v-if="open" />
      </a-drawer>
    </template>
  </a-config-provider>
</template>

<script setup>
import { computed, h, onDeactivated, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useWeather } from './useWeather'
import { forecastLabel, temperatureRange, weatherPreferences } from './weather'
import WeatherBadge from './WeatherBadge.vue'
import WeatherPanel from './WeatherPanel.vue'

const props = defineProps({ mobile: Boolean, term: String })
const auth = useAuthStore()
const open = ref(false)
// 工作区最大化时会移到页面顶层，预报和城市下拉框也需要显示在工作区上方。
const popupTheme = { token: { zIndexPopupBase: 1400 } }
onDeactivated(() => { open.value = false })
const prefs = computed(() => weatherPreferences(auth.user?.weather))
const city = computed(() => prefs.value.city)
const { report, loading, error, load } = useWeather(city)
const todayForecast = computed(() => report.value?.days.find(day => day.date === report.value.today) || report.value?.days[0])
const title = computed(() => {
  if (!todayForecast.value) return city.value ? '天气预报' : '天气预报 · 选择常用城市'
  return [
    '查看天气预报',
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

const Badge = () => h(WeatherBadge, {
  day: todayForecast.value,
  temperature: prefs.value.mode === 'temperature',
  motion: prefs.value.motion,
  tint: prefs.value.tint
}, () => !city.value ? '设置天气' : error.value ? '查看天气' : '天气预报')

// 欢迎栏与详情面板复用已读预报，点击入口不触发额外查询。
const Panel = () => h(WeatherPanel, {
  prefs: prefs.value, report: report.value, loading: loading.value, error: error.value,
  term: props.term, onRefresh: () => load(true)
})
</script>

<style>
.weather-popover .ant-popover-inner { background: var(--console-surface); border: 1px solid var(--console-border); border-radius: 8px; }
.welcome-weather {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  padding: 0;
}
.welcome-weather:hover .weather-badge,
.welcome-weather[aria-expanded='true'] .weather-badge { border-color: var(--console-primary); }
.welcome-weather:focus-visible { outline: 2px solid var(--console-primary); outline-offset: 2px; }
@media (max-width: 1024px) {
  .welcome-weather { min-width: 40px; min-height: 40px; }
}
</style>
