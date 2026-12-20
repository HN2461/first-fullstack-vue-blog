<template>
  <section class="weather-settings">
    <strong>天气与出行</strong>
    <label><span>常用城市</span><CityPicker v-model="value.city" /></label>
    <label><span>关注城市</span><CityPicker v-model="value.favorites" multiple placeholder="天气页对比城市，最多 4 个" /></label>
    <div>
      <span class="weather-label">
        工作台欢迎栏天气
        <a-tooltip title="在管理工作台的日期旁显示天气。关闭后仍可从「天气与地图」查看预报。">
          <button type="button" aria-label="查看工作台天气说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-radio-group v-model:value="value.mode" size="small">
        <a-radio-button value="off">关闭</a-radio-button>
        <a-radio-button value="icon">图标</a-radio-button>
        <a-radio-button value="temperature">图标和温度</a-radio-button>
      </a-radio-group>
    </div>
    <div>
      <span class="weather-label">
        天气图标动效
        <a-tooltip title="欢迎栏和预报详情中的主图标会随天气变化。系统开启减少动态效果时保持静止。">
          <button type="button" aria-label="查看天气动效说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-switch v-model:checked="value.motion" aria-label="天气图标动效" />
    </div>
    <div>
      <span class="weather-label">
        天气组件配色
        <a-tooltip title="按当日预报改变欢迎栏天气按钮和预报详情的底色与边框，其余工作台区域保持原主题。">
          <button type="button" aria-label="查看天气配色说明"><QuestionCircleOutlined /></button>
        </a-tooltip>
      </span>
      <a-switch v-model:checked="value.tint" aria-label="天气配色" />
    </div>
    <div class="weather-sample">
      <span>欢迎栏预览 · 小雨示例（保存后生效）</span>
      <span v-if="value.mode === 'off'">已隐藏</span>
      <WeatherBadge v-else :day="example" :temperature="value.mode === 'temperature'" :motion="value.motion" :tint="value.tint" />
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
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import CityPicker from '@/components/weather/CityPicker.vue'
import WeatherBadge from '@/components/weather/WeatherBadge.vue'
defineProps({ value: { type: Object, required: true } })
const example = { dayweather: '小雨', daytemp: '16', nighttemp: '9' }
</script>

<style scoped>
.weather-settings { margin: 16px 0; padding: 16px; display: grid; gap: 14px; background: var(--console-surface-muted); border: 1px solid var(--console-border); border-radius: 8px; color: var(--console-text); }
.weather-settings > label { display: grid; grid-template-columns: minmax(96px, 1fr) minmax(0, 2fr); align-items: center; gap: 12px; min-width: 0; }
.weather-settings > div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.weather-label { display: inline-flex; align-items: center; gap: 4px; }
.weather-label button { display: inline-flex; padding: 4px; border: none; background: transparent; color: var(--console-text-secondary); cursor: help; }
.weather-sample { min-height: 30px; font-size: 13px; color: var(--console-text-secondary); }
/* 限定到选择器根节点和可见输入框，不能把内部搜索框、标签容器也变成布局行。 */
.weather-settings :deep(.ant-select-selector) { width: 100%; }
.weather-settings :deep(.ant-select.city-picker) { width: 100%; min-width: 0; grid-column: 2; }
@media (max-width: 640px) {
  .weather-settings > label { grid-template-columns: minmax(0, 1fr); }
  .weather-settings :deep(.ant-select.city-picker) { grid-column: 1; }
}
</style>
