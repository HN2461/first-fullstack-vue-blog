<template>
  <section class="welcome-section" :class="{ sample: preview }">
    <div class="welcome-content" :class="{ scenic, enabled: prefs }">
      <WeatherScene v-if="scenic" :scene="scene" :motion="prefs.motion && !paused" />
      <slot v-if="scenic" name="scenery" />
      <div class="welcome-text">
        <h1 :title="username">{{ greeting }}，{{ username || '管理员' }}</h1>
        <time>{{ dateLabel }} <span>{{ weekday }}</span></time>
      </div>
      <div class="welcome-actions">
        <slot>
          <template v-if="preview"><span>新建文章</span><span>知识库</span></template>
        </slot>
      </div>
      <div v-if="prefs" class="weather-summary">
        <div v-if="cityName" class="city">
          <slot name="city"><MapPin :size="16" />{{ cityName }}</slot>
        </div>
        <button
          class="welcome-weather" type="button" :disabled="preview" aria-haspopup="dialog"
          :aria-label="[cityName, scene?.label, showTemperature && scene?.temperature, action].filter(Boolean).join('，')"
          @click="$emit('detail')"
        >
          <span class="detail-link">{{ action }} <ChevronRight :size="15" /></span>
          <span v-if="scene" class="reading" aria-live="polite">
            <WeatherIcon v-if="!scenic" :weather="scene.weather" :motion="prefs.motion" :size="24" :night="scene.night" />
            <span :title="scene.label">{{ scene.label }}</span>
            <b v-if="showTemperature">{{ scene.temperature }}</b>
          </span>
          <span v-else-if="status" class="status" role="status">{{ status }}</span>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { ChevronRight, MapPin } from '@lucide/vue'
import WeatherScene from './WeatherScene.vue'
import WeatherIcon from './WeatherIcon.vue'

const props = defineProps({
  username: String, prefs: Object, scene: Object, cityName: String, preview: Boolean, paused: Boolean,
  now: { type: Number, default: () => Date.now() },
  action: { type: String, default: '天气详情' }, status: String
})
defineEmits(['detail'])
const scenic = computed(() => Boolean(props.scene?.photo && props.prefs?.tint))
const showTemperature = computed(() => props.prefs?.mode === 'temperature')
const date = computed(() => new Date(props.now))
const dateLabel = computed(() => date.value.getFullYear() + '年' + (date.value.getMonth() + 1) + '月' + date.value.getDate() + '日')
const weekday = computed(() => '星期' + '日一二三四五六'[date.value.getDay()])
const greeting = computed(() => {
  const h = date.value.getHours()
  if (h < 6) return '夜深了'
  if (h < 9) return '早上好'
  if (h < 12) return '上午好'
  if (h < 14) return '中午好'
  if (h < 17) return '下午好'
  return h < 22 ? '晚上好' : '夜深了'
})
</script>

<style scoped>
.welcome-section { container: welcome / inline-size; margin-bottom: 20px; }
.sample { margin: 0; width: 100%; pointer-events: none; }
.welcome-content {
  position: relative;
  isolation: isolate;
  display: flex;
  gap: 14px 20px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: 22px 28px;
  border-radius: 8px;
  background: var(--console-surface);
  box-shadow: inset 0 0 0 1px var(--console-border);
  color: var(--console-text);
}
.welcome-text { min-width: 0; }
.welcome-text h1 { max-width: 100%; font-size: 22px; font-weight: 600; line-height: 1.45; margin: 0; color: inherit; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.welcome-text time { font-size: 13px; color: var(--console-text-secondary); white-space: nowrap; }
.welcome-text time span { margin-left: 4px; }
.welcome-actions { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.welcome-actions :deep(.ant-btn), .sample .welcome-actions span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  border-radius: 6px;
  padding-inline: 13px;
}
.enabled {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'intro weather' 'actions weather';
  align-content: center;
  min-height: 146px;
  padding-block: 16px 32px;
}
.enabled .welcome-text { grid-area: intro; display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 16px; }
.enabled .welcome-actions { grid-area: actions; }
.scenic {
  color: white;
  background: #254e70;
  text-shadow: 0 1px 2px #031725, 0 0 4px #04182a, 0 1px 9px #081826;
}
.scenic time { color: inherit; }
.scenic :deep(.city svg), .scenic .detail-link svg { filter: drop-shadow(0 1px 2px #031725); }
.scenic .welcome-actions :deep(.ant-btn-default),
.sample .scenic .welcome-actions span {
  background: rgb(5 27 45 / 42%);
  border: 1px solid rgb(255 255 255 / 58%);
  color: white;
}
.scenic .welcome-actions :deep(.ant-btn-primary), .sample .scenic .welcome-actions span:first-child {
  color: #12446d;
  font-weight: 600;
  background: #f9fcff;
  border: 1px solid transparent;
  text-shadow: none;
}
.scenic .welcome-actions :deep(.ant-btn:hover) { color: #093662; background: #e2f3ff; border-color: white; }
.weather-summary { grid-area: weather; position: relative; min-width: 212px; max-width: 330px; }
.city { position: absolute; left: -4px; top: 0; z-index: 1; display: flex; align-items: center; gap: 5px; height: 38px; max-width: calc(100% - 94px); font-size: 16px; font-weight: 600; }
.welcome-weather {
  display: grid;
  width: 100%;
  color: inherit;
  text-shadow: inherit;
  border: none;
  border-radius: 6px;
  background: transparent;
  padding: 0;
  font-size: 14px;
  cursor: pointer;
}
.detail-link { display: inline-flex; align-items: center; gap: 3px; justify-self: end; min-height: 38px; }
.welcome-weather:hover .detail-link { text-decoration: underline; text-underline-offset: 4px; }
.welcome-weather:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.reading { display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 46px; white-space: nowrap; font-size: 19px; }
.reading span { text-overflow: ellipsis; overflow: hidden; }
.reading b { margin-left: auto; font: 500 29px/1.2 'Segoe UI', sans-serif; font-variant-numeric: tabular-nums; }
.status { justify-self: end; color: var(--console-text-secondary); }
@container welcome (max-width: 920px) {
  .welcome-content { padding-inline: 18px; }
  .welcome-actions { gap: 6px; }
  .welcome-actions :deep(.ant-btn) { padding-inline: 9px; }
  .reading b { font-size: 25px; }
  .reading { font-size: 17px; }
  .enabled .welcome-text { flex-direction: column; }
}
@container welcome (max-width: 710px) {
  .welcome-content { justify-content: center; text-align: center; padding: 16px 12px; }
  .enabled {
    grid-template-areas: 'intro weather' 'actions actions';
    gap: 42px 6px;
    padding-block: 14px 16px;
    min-height: 184px;
    text-align: left;
  }
  .welcome-text h1 { font-size: 18px; }
  .welcome-text time { white-space: normal; font-size: 12px; }
  .welcome-text time span { display: inline-block; margin: 0; }
  .welcome-actions { justify-content: center; }
  .welcome-actions :deep(.ant-btn) { height: 38px; flex: 1 0 auto; padding-inline: 6px; font-size: 13px; }
  .weather-summary { min-width: 162px; max-width: min(60cqw, 250px); }
  .city { font-size: 14px; max-width: calc(100% - 74px); }
  .detail-link { font-size: 12px; gap: 0; }
  .reading { font-size: 15px; gap: 6px; min-height: 40px; flex-wrap: wrap; }
  .reading b { font-size: 21px; }
}
@container welcome (max-width: 360px) {
  .welcome-text h1 { font-size: 16px; }
  .weather-summary { min-width: 150px; }
  .reading { font-size: 14px; }
  .reading b { font-size: 18px; }
  .welcome-actions :deep(.ant-btn) { padding-inline: 4px; font-size: 12px; }
}
</style>
