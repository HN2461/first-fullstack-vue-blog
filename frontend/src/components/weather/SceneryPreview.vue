<template>
  <div class="preview">
    <div class="preview-controls">
      <span>欢迎栏预览</span>
      <a-select v-if="!selected" v-model:value="group" :options="groupOptions" aria-label="预览天气" show-search option-filter-prop="label" size="small" style="width: 118px" />
      <a-button v-if="scene.count > 1" size="small" @click="transition">预览切换效果</a-button>
      <small v-if="scene.item">{{ scene.item.title }}</small>
    </div>
    <WeatherBanner preview :prefs="prefs" :scene="scene" username="访客" city-name="示例城市" />
    <small v-if="!scene.photo && prefs.tint">当前规则没有可展示的风景，使用普通欢迎栏。</small>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { groupOptions } from './weatherGallery'
import { weatherScene } from './weatherScene'
import { useWeatherScenery } from './useWeatherScenery'
import WeatherBanner from './WeatherBanner.vue'
const props = defineProps({ gallery: Object, prefs: Object, selected: String })
const group = ref(props.selected || 'rain')
watch(() => props.selected, value => { if (value) group.value = value })
const samples = {
  sun: '晴', partly: '多云', cloud: '阴', fog: '雾', rain: '小雨', storm: '雷阵雨', snow: '中雪',
  dusk: '晴', night: '晴', 'night-cloud': '多云', 'night-rain': '小雨', 'night-snow': '小雪'
}
const example = computed(() => {
  const sky = samples[group.value]
  const hour = group.value.startsWith('night') ? 21 : group.value === 'dusk' ? 17 : 10
  const cold = sky.includes('雪')
  return { ...weatherScene({
    dayweather: sky, nightweather: sky, daytemp: cold ? '-9' : '16', nighttemp: cold ? '-18' : '9'
  }, (hour - 8) * 3600000), adcode: props.prefs.city }
})
const scene = useWeatherScenery(example, computed(() => props.prefs), computed(() => props.gallery))
function transition() { scene.value.previewNext() }
</script>

<style scoped>
.preview { display: grid; min-width: 0; gap: 8px; width: 100%; }
.preview-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 13px; }
small { color: var(--console-text-secondary); }
</style>
