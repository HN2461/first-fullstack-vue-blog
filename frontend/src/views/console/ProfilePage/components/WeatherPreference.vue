<template>
  <section class="weather-settings">
    <strong>天气与出行</strong>
    <label><span>常用城市</span><CityPicker v-model="value.city" /></label>
    <label><span>关注城市</span><CityPicker v-model="value.favorites" multiple placeholder="天气页对比城市，最多 4 个" /></label>
    <div>
      顶部天气
      <a-radio-group v-model:value="value.mode" size="small">
        <a-radio-button value="off">关闭</a-radio-button>
        <a-radio-button value="icon">图标</a-radio-button>
        <a-radio-button value="temperature">图标和温度</a-radio-button>
      </a-radio-group>
    </div>
    <div>图标动效<a-switch v-model:checked="value.motion" aria-label="图标动效" /></div>
    <div>面板随天气配色<a-switch v-model:checked="value.tint" aria-label="面板随天气配色" /></div>
    <div>出行日期和清单显示天气<a-switch v-model:checked="value.trips" aria-label="出行天气" /></div>
  </section>
</template>

<script setup>
import CityPicker from '@/components/weather/CityPicker.vue'
defineProps({ value: { type: Object, required: true } })
</script>

<style scoped>
.weather-settings { margin: 16px 0; padding: 16px; display: grid; gap: 14px; background: var(--console-surface-muted); border: 1px solid var(--console-border); border-radius: 8px; color: var(--console-text); }
.weather-settings > label { display: grid; grid-template-columns: minmax(96px, 1fr) minmax(0, 2fr); align-items: center; gap: 12px; min-width: 0; }
.weather-settings > div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
/* 限定到选择器根节点和可见输入框，不能把内部搜索框、标签容器也变成布局行。 */
.weather-settings :deep(.ant-select-selector) { width: 100%; }
.weather-settings :deep(.ant-select.city-picker) { width: 100%; min-width: 0; grid-column: 2; }
@media (max-width: 640px) {
  .weather-settings > label { grid-template-columns: minmax(0, 1fr); }
  .weather-settings :deep(.ant-select.city-picker) { grid-column: 1; }
}
</style>
