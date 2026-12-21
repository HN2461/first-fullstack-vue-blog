<template>
  <section class="weather-report" :class="{ 'weather-colored': tint && today }" :data-sky="today && sky(today.dayweather)" aria-live="polite">
    <div v-if="!standalone && scene" class="summary" :class="{ scenic: tint && scene.photo }">
      <WeatherScene v-if="tint && scene.photo" :scene="scene" :motion="motion" dialog />
      <small>{{ report.city }}　{{ report.today.slice(5).replace('-', '/') }} {{ scene.night ? '夜间预报' : '今日预报' }}</small>
      <div class="forecast-summary">{{ scene.label }} <strong>{{ scene.temperature }}</strong></div>
      <span v-if="tip">{{ tip }}</span>
    </div>
    <div v-else-if="standalone && today" class="conditions">
      <WeatherIcon :size="54" :motion="motion" :weather="today.dayweather" />
      <div>
        <strong>{{ temperatureRange(today) }}</strong>
        <span>{{ forecastLabel(today) }}</span>
        <div class="details">{{ report.city }} · {{ today.date === report.today ? '今天' : today.date }}</div>
      </div>
    </div>
    <template v-if="!standalone">
      <span v-if="!scene">{{ report.city }} · 暂无今日预报</span>
      <table v-if="report.days.length" aria-label="逐日天气预报">
        <thead><tr><th>日期</th><th>白天</th><th>夜间</th></tr></thead>
        <tbody>
          <tr v-for="day in report.days" :key="day.date">
            <td>{{ dayTitle(day.date) }} <small>{{ day.date.slice(5).replace('-', '/') }}</small></td>
            <td v-for="period in ['day', 'night']" :key="period">
              <div class="period">
                <WeatherIcon :weather="day[period + 'weather']" :size="21" :night="period === 'night'" />
                <span>{{ day[period + 'weather'] || '—' }}</span>
                <b>{{ forecastTemperature(day[period + 'temp']) }}</b>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </template>
    <div v-else-if="report.days.length" class="forecast">
      <div v-for="day in report.days" :key="day.date" class="forecast-day">
        <span>{{ day.date === report.today ? '今天' : day.date.slice(5).replace('-', '/') }}</span>
        <WeatherIcon :weather="day.dayweather" :size="26" />
        <span>{{ forecastLabel(day) }}</span>
        <b>{{ temperatureRange(day) }}</b>
      </div>
    </div>
    <span v-else>暂无近期预报</span>
    <div v-if="standalone && tip" class="tip">{{ tip }}</div>
    <footer>
      <span>高德天气预报{{ report.stale ? ' · 缓存数据' : '' }}</span>
      <span v-if="report.forecastCheckedAt">本站获取 {{ formatTime(report.forecastCheckedAt) }}</span>
      <span v-if="report.forecastTime">高德发布时间 {{ report.forecastTime.slice(5, 16) }}</span>
    </footer>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import WeatherIcon from './WeatherIcon.vue'
import WeatherScene from './WeatherScene.vue'
import { forecastTemperature } from './weatherScene'
import './weatherTint.css'
import { forecastLabel, sky, temperatureRange, weatherTip } from './weather'

const props = defineProps({
  report: { type: Object, required: true },
  term: String,
  motion: Boolean,
  tint: Boolean,
  standalone: Boolean,
  scene: Object
})
const today = computed(() => props.report.days.find(day => day.date === props.report.today) || props.report.days[0] || null)
const tip = computed(() => weatherTip(props.report, props.term))
function dayTitle(date) {
  if (date === props.report.today) return '今天'
  if (Date.parse(date) - Date.parse(props.report.today) === 86400000) return '明天'
  return '周' + '日一二三四五六'[new Date(date).getUTCDay()]
}
function formatTime(value) {
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}
</script>

<style scoped>
.weather-report { display: grid; gap: 14px; color: var(--console-text); font-size: 14px; }
.summary {
  position: relative;
  isolation: isolate;
  display: grid;
  gap: 5px;
  align-content: center;
  min-height: 138px;
  padding: 16px 20px;
  border-radius: 8px;
  background: var(--console-surface-muted);
  font-size: 13px;
}
.scenic { color: white; text-shadow: 0 1px 2px #031725, 0 0 4px #04182a, 0 1px 9px #081826; }
.summary small { font-size: 13px; }
.forecast-summary { font-size: 19px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
.forecast-summary strong { font: 500 29px/1.25 'Segoe UI', sans-serif; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th { font-weight: 400; text-align: left; color: var(--console-text-secondary); font-size: 13px; padding-bottom: 8px; }
th:first-child { width: 27%; }
td { padding: 11px 0; border-top: 1px solid var(--console-border); }
td small { color: var(--console-text-secondary); margin-left: 6px; display: inline-block; }
td:nth-child(2) { padding-right: 6%; }
.period { display: flex; align-items: center; gap: 7px; }
.period b { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; margin-left: auto; }
@media (max-width: 540px) {
  .summary { padding: 12px; }
  .forecast-summary strong { font-size: 24px; }
  th:first-child { width: 20%; }
  td { font-size: 13px; }
  td small { display: block; margin: 0; }
  td:nth-child(2) { padding-right: 3%; }
  .period { gap: 3px; flex-wrap: wrap; }
  .period b { margin-left: 0; }
}
.conditions {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px;
  border: 1px solid var(--weather-border, var(--console-border));
  border-inline-start: 4px solid var(--weather-accent, var(--console-border));
  border-radius: 6px;
  background: var(--weather-fill, var(--console-surface));
}
.conditions strong { font-size: 28px; font-weight: 600; margin-right: 4px; line-height: 1.35; }
.details, footer { font-size: 12px; color: var(--console-text-secondary); }
.forecast { display: flex; justify-content: space-around; flex-wrap: wrap; row-gap: 8px; }
.forecast-day { display: flex; align-items: center; flex-direction: column; gap: 5px; font-size: 12px; flex: 1 0 68px; text-align: center; }
.forecast-day b { font-variant-numeric: tabular-nums; font-weight: 600; }
.tip { border-inline-start: 3px solid var(--weather-accent, var(--console-border)); padding-inline: 10px; font-size: 13px; }
footer { display: flex; flex-wrap: wrap; gap: 4px 10px; padding-top: 10px; border-top: 1px solid var(--console-border); }
</style>
