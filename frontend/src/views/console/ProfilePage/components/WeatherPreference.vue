<template>
  <section class="weather-settings">
    <strong>天气与出行</strong>
    <label>常用城市<CityPicker v-model="value.city" /></label>
    <label>关注城市<CityPicker v-model="value.favorites" multiple placeholder="工具箱对比天气，最多 4 个" /></label>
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
.weather-settings label, .weather-settings div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.weather-settings .city-picker { flex: 0 1 340px; }
</style>
