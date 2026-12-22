<template>
  <section class="weather-settings">
    <strong>常用地点与工作台展示</strong>
    <label><span>常用城市</span><CityPicker v-model="value.city" /></label>
    <label><span>关注城市</span><CityPicker v-model="value.favorites" multiple placeholder="工作台可快速切换，最多 4 个" /></label>
    <div>
      <span class="weather-label">
        工作台欢迎栏天气
        <a-tooltip title="在工作台欢迎栏查看预报，点击城市名可切换关注城市。关闭后仍可从「天气与地图」查看预报。">
          <button type="button" aria-label="查看工作台天气说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-radio-group v-model:value="value.mode" size="small">
        <a-radio-button value="off">关闭</a-radio-button>
        <a-radio-button value="icon">天气</a-radio-button>
        <a-radio-button value="temperature">天气和温度</a-radio-button>
      </a-radio-group>
    </div>
    <div>
      <span class="weather-label">
        天气动效
        <a-tooltip title="按预报展示雨丝、飘雪、波光等细节和天气图标动效。系统开启减少动态效果时保持静止。">
          <button type="button" aria-label="查看天气动效说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-switch v-model:checked="value.motion" aria-label="天气动效" />
    </div>
    <div>
      <span class="weather-label">
        天气实景背景
        <a-tooltip title="用中国名胜照片表现昼夜和天气。配图不代表所选城市的实时景象。关闭后沿用工作台主题。">
          <button type="button" aria-label="查看天气实景背景说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-switch v-model:checked="value.tint" aria-label="天气实景背景" />
    </div>
    <div>
      <span class="weather-label">
        风景缓慢切换
        <a-tooltip title="停留时间和渐显速度可在自定义风景中调整。关闭后保留一张照片，系统减少动态效果时暂停切换。">
          <button type="button" aria-label="查看风景切换说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-switch :checked="value.sceneryChange" @change="changeRotation" :disabled="!value.tint || value.mode === 'off' || !rotationAvailable" aria-label="风景缓慢切换" />
    </div>
    <a-alert v-if="error" type="warning" :message="error"><template #action><a-button size="small" @click="reload">重试</a-button></template></a-alert>
    <template v-else-if="!loading">
      <a-alert v-if="gallery.playback.mode === 'off'" type="info" show-icon message="站点已关闭工作台背景，重新启用后将沿用你的风景偏好。" />
      <SceneryPreference :prefs="value" :gallery="gallery" />
    </template>
    <div class="weather-sample">
      <span v-if="value.mode === 'off'">欢迎栏天气已隐藏</span>
      <a-spin v-else-if="loading" />
      <SceneryPreview v-else :gallery="gallery" :prefs="value" />
    </div>
    <div>
      <span class="weather-label">
        出行日期和清单显示天气
        <a-tooltip title="在待办清单和节日倒计时中，显示已设置目的地且预报覆盖出行日期的天气。">
          <button type="button" aria-label="查看出行天气说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-switch v-model:checked="value.trips" aria-label="出行天气" />
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import CityPicker from '@/components/weather/CityPicker.vue'
import SceneryPreference from '@/components/weather/SceneryPreference.vue'
import SceneryPreview from '@/components/weather/SceneryPreview.vue'
import { useWeatherGallery } from '@/components/weather/useWeatherScenery'

const props = defineProps({ value: { type: Object, required: true } })
const { gallery, loading, error, reload } = useWeatherGallery()
const rotationAvailable = computed(() => {
  const site = gallery.value?.playback
  const personal = props.value.scenery
  if (!site || site.mode === 'off') return false
  if (personal?.custom) return !['fixed', 'off'].includes(personal.playback?.mode)
  return site.mode !== 'fixed' && site.rotate
})

function changeRotation(enabled) {
  props.value.sceneryChange = enabled
  const choice = props.value.scenery
  if (choice?.custom && choice.playback) choice.playback.rotate = enabled
}
</script>

<style scoped>
.weather-settings { margin: 16px 0; padding: 16px; display: grid; gap: 14px; background: var(--console-surface-muted); border: 1px solid var(--console-border); border-radius: 8px; color: var(--console-text); }
.weather-settings > label { display: grid; grid-template-columns: minmax(96px, 1fr) minmax(0, 2fr); align-items: center; gap: 12px; min-width: 0; }
.weather-settings > div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.weather-label { display: inline-flex; align-items: center; gap: 4px; }
.weather-label button { display: inline-flex; padding: 4px; border: none; background: transparent; color: var(--console-text-secondary); cursor: help; }
.weather-sample { min-height: 30px; min-width: 0; font-size: 13px; color: var(--console-text-secondary); }
/* 限定到选择器根节点和可见输入框，不能把内部搜索框、标签容器也变成布局行。 */
.weather-settings :deep(.ant-select-selector) { width: 100%; }
.weather-settings :deep(.ant-select.city-picker) { width: 100%; min-width: 0; grid-column: 2; }
@media (max-width: 640px) {
  .weather-settings > label { grid-template-columns: minmax(0, 1fr); }
  .weather-settings :deep(.ant-select.city-picker) { grid-column: 1; }
}
</style>
