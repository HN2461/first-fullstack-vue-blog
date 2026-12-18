<template>
  <section class="weather-report" :class="tint && live ? sky(live.weather, live.time) : ''" aria-live="polite">
    <div v-if="live" class="conditions">
      <WeatherIcon :size="54" :motion="motion" :weather="live.weather" :time="live.time" />
      <div>
        <strong>{{ live.temperature }}°C</strong> {{ live.weather }}
        <div class="details">{{ report.city }} · 湿度 {{ live.humidity }}% · {{ live.winddirection }}风 {{ live.windpower }} 级</div>
      </div>
    </div>
    <span v-else>{{ report.city }} · 实况暂不可用</span>
    <div v-if="report.days.length" class="forecast">
      <div v-for="day in report.days" :key="day.date" class="forecast-day">
        <span>{{ day.date === report.today ? '今天' : day.date.slice(5).replace('-', '/') }}</span>
        <WeatherIcon :weather="day.dayweather" :size="26" />
        <span>{{ forecastLabel(day) }}</span>
        <b>{{ temperatureRange(day) }}</b>
      </div>
    </div>
    <span v-else>暂无近期预报</span>
    <div v-if="tip" class="tip">{{ tip }}</div>
    <footer>
      <span>高德天气{{ report.stale ? ' · 缓存数据' : '' }}</span>
      <span v-if="report.liveCheckedAt">本站获取 {{ formatTime(report.liveCheckedAt) }}</span>
      <span v-if="live">高德实况 {{ live.time.slice(5, 16) }}</span>
      <span v-if="report.forecastCheckedAt">预报获取 {{ formatTime(report.forecastCheckedAt) }}</span>
      <span v-if="report.forecastTime">高德预报 {{ report.forecastTime.slice(5, 16) }}</span>
    </footer>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import WeatherIcon from './WeatherIcon.vue'
import { forecastLabel, sky, temperatureRange, weatherTip } from './weather'

const props = defineProps({
  report: { type: Object, required: true },
  term: String,
  motion: Boolean,
  tint: Boolean
})
const live = computed(() => props.report.live)
const tip = computed(() => weatherTip(props.report, props.term))
function formatTime(value) {
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}
</script>

<style scoped>
.weather-report { display: grid; gap: 14px; color: var(--console-text); font-size: 14px; }
.sun, .partly { --sky: #eca829; }
.cloud, .fog, .wind { --sky: #86a2ae; }
.rain { --sky: #478ccd; }
.snow { --sky: #78bbd8; }
.night, .storm { --sky: #857fc4; }
.conditions { display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: 6px; background: color-mix(in srgb, var(--sky, transparent) 14%, var(--console-surface)); }
.conditions strong { font-size: 28px; font-weight: 600; margin-right: 4px; line-height: 1.35; }
.details, footer { font-size: 12px; color: var(--console-text-secondary); }
.forecast { display: flex; justify-content: space-around; flex-wrap: wrap; row-gap: 8px; }
.forecast-day { display: flex; align-items: center; flex-direction: column; gap: 5px; font-size: 12px; flex: 1 0 68px; text-align: center; }
.forecast-day b { font-variant-numeric: tabular-nums; font-weight: 600; }
.tip { border-inline-start: 3px solid var(--sky, var(--console-border)); padding-inline: 10px; font-size: 13px; }
footer { display: flex; flex-wrap: wrap; gap: 4px 10px; padding-top: 10px; border-top: 1px solid var(--console-border); }
</style>
