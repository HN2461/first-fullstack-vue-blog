<template>
  <a-popover v-if="!mobile" v-model:open="open" placement="bottomRight" trigger="click" overlay-class-name="weather-popover">
    <a-tooltip :title="open ? '' : title">
      <a-button type="text" class="enterprise-icon-action" :class="{ 'with-temperature': showTemp }" :aria-label="title">
        <template #icon>
          <WeatherIcon v-if="live" :weather="live.weather" :time="live.time" :motion="prefs.motion" />
          <CloudSun v-else :size="18" />
        </template>
        <span v-if="showTemp">{{ live.temperature }}°</span>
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

const props = defineProps({ mobile: Boolean, term: String })
const auth = useAuthStore()
const open = ref(false)
const prefs = computed(() => weatherPreferences(auth.user?.weather))
const city = computed(() => prefs.value.city)
const { report, loading, error, load } = useWeather(city)
const live = computed(() => report.value?.live)
const showTemp = computed(() => live.value && prefs.value.mode === 'temperature')
const title = computed(() => {
  if (!live.value) return city.value ? '查看天气' : '天气 · 选择常用城市'
  const current = live.value
  return [report.value.city, current.weather, current.temperature + '°C', '湿度 ' + current.humidity + '%',
    report.value.liveCheckedAt && ('获取于 ' + new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(report.value.liveCheckedAt))),
    (report.value.stale || error.value) ? '缓存数据' : current.time.slice(11, 16)].join(' · ')
})

// 电脑浮层和窄屏抽屉共用同一份默认城市实况，只有预览其他城市才另发请求。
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
