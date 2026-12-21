<template>
  <div class="playback">
    <div class="wide">
      <a-radio-group v-model:value="rules.mode" size="small" aria-label="背景展示模式">
        <a-radio-button value="weather">按天气匹配</a-radio-button>
        <a-radio-button value="fixed">固定风景</a-radio-button>
        <a-radio-button value="selected">指定风景</a-radio-button>
        <a-radio-button value="off">关闭背景</a-radio-button>
      </a-radio-group>
    </div>
    <template v-if="rules.mode !== 'off'">
      <label v-if="rules.mode === 'fixed'" class="wide">固定风景
        <a-select :value="rules.fixedId || undefined" show-search option-filter-prop="label" placeholder="选择一张风景" :options="options" @change="rules.fixedId = $event" />
      </label>
      <label v-if="rules.mode === 'selected'" class="wide">指定风景（按选择顺序）
        <a-select v-model:value="rules.selectedIds" mode="multiple" show-search option-filter-prop="label" allow-clear :max-tag-count="4" :options="options" />
      </label>
      <template v-if="rules.mode !== 'fixed'">
        <label class="toggle">风景缓慢切换<a-switch v-model:checked="rules.rotate" aria-label="自动切换风景" /></label>
        <label class="toggle">随机时避免连续重复<a-switch v-model:checked="rules.avoidRepeat" :disabled="rules.order !== 'random'" /></label>
        <label>每张停留
          <a-input-number v-model:value="rules.stay" aria-label="每张停留秒数" :min="5" :max="600" :precision="0" addon-after="秒" />
        </label>
        <label>渐显时长
          <a-input-number v-model:value="rules.transition" aria-label="渐显秒数" :min="1" :max="20" :step="0.5" addon-after="秒" />
        </label>
        <label>切换方式
          <a-select v-model:value="rules.direction" show-search option-filter-prop="label" :options="directions" />
        </label>
        <label>图片顺序
          <a-select v-model:value="rules.order" show-search option-filter-prop="label" :options="orders" />
        </label>
      </template>
      <template v-if="rules.mode === 'weather'">
        <label class="toggle">按昼夜匹配<a-switch v-model:checked="rules.dayNight" /></label>
        <label class="toggle">同城、同省优先<a-switch v-model:checked="rules.localFirst" /></label>
      </template>
      <a-collapse class="wide" ghost>
        <a-collapse-panel key="effects" header="雨雪、波光与夜景">
          <div class="playback">
            <label>雨丝强度<a-radio-group v-model:value="rules.rain" size="small" :options="effects" option-type="button" /></label>
            <label>飘雪强度<a-radio-group v-model:value="rules.snow" size="small" :options="effects" option-type="button" /></label>
            <label class="toggle">水面波光<a-switch v-model:checked="rules.glimmer" /></label>
            <label>夜景亮度 {{ rules.brightness }}%<a-slider v-model:value="rules.brightness" :min="30" :max="100" /></label>
          </div>
        </a-collapse-panel>
      </a-collapse>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { placeName } from './weatherGallery'

const props = defineProps({ rules: { type: Object, required: true }, photos: { type: Array, required: true } })
const options = computed(() => props.photos.filter(row => row.enabled && row.imageUrl)
  .map(row => ({ value: row.id, label: row.title + ' · ' + placeName(row) })))
const directions = [{ value: 'right', label: '从左向右渐显' }, { value: 'left', label: '从右向左渐显' }, { value: 'fade', label: '淡入淡出' }]
const orders = [{ value: 'sequence', label: '按配置顺序' }, { value: 'random', label: '随机' }]
const effects = [{ value: 'light', label: '轻柔' }, { value: 'normal', label: '适中' }, { value: 'strong', label: '明显' }]
</script>

<style scoped>
.playback { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px 24px; }
label { display: grid; gap: 5px; font-size: 13px; min-width: 0; }
.toggle { display: flex; align-items: center; justify-content: space-between; }
.wide { grid-column: 1 / -1; min-width: 0; }
.playback :deep(.ant-select), .playback :deep(.ant-input-number-group-wrapper) { width: 100%; min-width: 0; }
@media (max-width: 620px) { .playback { grid-template-columns: minmax(0,1fr); } }
</style>
