<template>
  <a-config-provider :theme="popupTheme">
    <WeatherBanner
      :username="username" :prefs="prefs" :now="now" :scene="scene" :city-name="cityName"
      :action="action" :status="status" :paused="open" @detail="showDetails"
    >
      <slot />
      <template #scenery>
        <SceneryControls v-if="scene?.item" :scene="scene" :gallery="gallery" :prefs="prefs" />
      </template>
      <template #city>
        <a-popover v-if="canSwitch" v-model:open="picker" trigger="click" placement="bottomRight">
          <button type="button" class="switch-city" :aria-expanded="picker" :aria-label="cityName + '，切换城市'" :title="cityName + ' · 切换城市'">
            <MapPin :size="16" /><span>{{ cityName }}</span><ChevronDown :size="15" />
          </button>
          <template #content>
            <div class="city-list" @keydown.esc="picker = false">
              <a-input v-model:value="filter" placeholder="查找常用或关注城市" aria-label="查找常用或关注城市" allow-clear />
              <button v-for="item in filtered" :key="item.code" type="button" :aria-pressed="item.code === city" @click="choose(item.code)">
                <span>{{ item.name }}</span><small>{{ item.code === prefs.city ? '常用' : '关注' }}</small>
                <Check v-if="item.code === city" :size="16" />
              </button>
              <small v-if="!filtered.length">未找到匹配城市</small>
              <a-button v-if="districtError" type="link" @click="readNames">重新加载城市名称</a-button>
            </div>
          </template>
        </a-popover>
        <span v-else class="fixed-city" :title="cityName"><MapPin :size="16" /><span>{{ cityName }}</span></span>
      </template>
    </WeatherBanner>

    <a-modal v-model:open="open" title="天气预报" :width="640" :footer="null" :body-style="bodyStyle" destroy-on-close>
      <a-alert v-if="galleryError" type="warning" message="风景图库加载失败，天气预报仍可查看">
        <template #action><a-button size="small" @click="reloadGallery">重试</a-button></template>
      </a-alert>
      <WeatherPanel
        v-if="open" :prefs="prefs" :term="solarTerm" :selected="city" :report="current"
        :loading="loading" :error="error" :scene="scene" :cities="cities"
        @select="choose" @refresh="load(true)"
      />
    </a-modal>
  </a-config-provider>
</template>

<script setup>
import { computed, inject, onDeactivated, ref, shallowRef, watch } from 'vue'
import { Check, ChevronDown, MapPin } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import { getDistricts } from '@/services/location'
import { useWeather } from './useWeather'
import { solarTermKey, weatherPreferences } from './weather'
import { weatherDate, weatherScene } from './weatherScene'
import { useWeatherGallery, useWeatherScenery } from './useWeatherScenery'
import SceneryControls from './SceneryControls.vue'
import WeatherBanner from './WeatherBanner.vue'
import WeatherPanel from './WeatherPanel.vue'

defineProps({ username: String })
const auth = useAuthStore()
const solarTerm = inject(solarTermKey, '')
const open = ref(false)
const picker = ref(false)
const filter = ref('')
// 工作区最大化时会移到页面顶层，预报和城市下拉框也需要显示在工作区上方。
const popupTheme = { token: { zIndexPopupBase: 1400 } }
const bodyStyle = { overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '72dvh' }
onDeactivated(() => {
  open.value = false
  picker.value = false
})

const prefs = computed(() => weatherPreferences(auth.user?.weather))
const codes = computed(() => [...new Set([prefs.value.city, ...prefs.value.favorites].filter(Boolean))])
const city = ref(prefs.value.city)
const { report, loading, error, load, now } = useWeather(city)
// 不把手动查看同步到个人资料。弹窗和欢迎栏始终订阅同一个城市，避免打开详情时重复查询。
const current = computed(() => report.value?.adcode === city.value ? report.value : null)
const today = computed(() => current.value?.days.find(day => day.date === weatherDate(now.value)))
const { gallery, error: galleryError, reload: reloadGallery } = useWeatherGallery()
const scene = useWeatherScenery(computed(() => {
  const view = weatherScene(today.value, now.value)
  return view && { ...view, adcode: city.value }
}), prefs, gallery)
const canSwitch = computed(() => codes.value.some(code => code !== city.value))
const cityName = computed(() => current.value?.city || cities.value.find(item => item.code === city.value)?.name ||
  (city.value ? '当前城市' : canSwitch.value ? '切换城市' : ''))
const action = computed(() => {
  if (!city.value) return '选择天气城市'
  if (scene.value && (error.value || current.value?.stale)) return '缓存 · 详情'
  return '天气详情'
})
const status = computed(() => {
  if (!city.value || scene.value) return ''
  if (loading.value) return '正在获取预报…'
  return error.value ? '暂时无法更新' : '暂无今日预报'
})

const districts = shallowRef([])
const districtError = ref(false)
const cities = computed(() => {
  const rows = codes.value.map(code => {
    const full = districts.value.find(item => item.value === code)?.label || ''
    const name = full.split(' / ').at(-1) || (current.value?.adcode === code && current.value.city) || code
    return { code, name, full }
  })
  // 同名区县需要保留上级地名，避免关注列表里出现两个无法区分的选项。
  return rows.map(row => rows.some(other => other !== row && other.name === row.name) && row.full
    ? { ...row, name: row.full.split(' / ').slice(-2).join(' · ') } : row)
})
const filtered = computed(() => cities.value.filter(item =>
  [item.full, item.name, item.code].some(text => text.includes(filter.value.trim()))))

function showDetails() {
  picker.value = false
  open.value = true
}

async function readNames() {
  try {
    districts.value = await getDistricts()
    districtError.value = false
  } catch {
    districtError.value = true
  }
}
function choose(code) {
  city.value = code
  picker.value = false
}
watch(() => prefs.value.city, choose)
watch(() => prefs.value.favorites, (next, previous) => {
  if (previous.includes(city.value) && !next.includes(city.value)) choose(prefs.value.city)
  if (!canSwitch.value) picker.value = false
})
watch([picker, open], ([picking, expanded]) => {
  filter.value = ''
  if (picking || expanded) readNames()
})
</script>

<style scoped>
.switch-city, .fixed-city, .city-list button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  color: inherit;
  border: none;
  border-radius: 6px;
  font: inherit;
  text-shadow: inherit;
  padding: 0 4px;
  background: transparent;
  min-height: 38px;
}
.switch-city, .city-list button { cursor: pointer; }
.switch-city:hover { background: rgb(125 158 188 / 22%); }
.switch-city:focus-visible { outline: 2px solid currentColor; }
.switch-city span, .fixed-city span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.switch-city svg, .fixed-city svg, .city-list small { flex: none; }
.city-list { display: grid; gap: 3px; width: min(235px, calc(100vw - 60px)); max-height: min(346px, 54dvh); overflow-y: auto; color: var(--console-text); }
.city-list button { padding-inline: 10px; gap: 10px; }
.city-list button:hover, .city-list button[aria-pressed="true"] { background: var(--console-primary-soft); color: var(--console-primary); }
.city-list button svg { margin-left: auto; }
.city-list small { color: var(--console-text-secondary); }
</style>
