<template>
  <div class="weather-panel" :class="{ 'weather-panel--standalone': standalone }">
    <div class="weather-picker">
      <div v-if="!standalone && cities.length" class="saved-cities" aria-label="常用与关注城市">
        <button v-for="item in cities" :key="item.code" type="button" :aria-pressed="city === item.code" :title="item.full || item.name" @click="previewCity(item.code)">
          <House v-if="item.code === prefs.city" :size="14" aria-label="常用城市" />{{ item.name }}
        </button>
      </div>
      <CityPicker v-if="standalone" :model-value="city" @update:model-value="previewCity" />
      <a-tooltip v-else title="搜索其他城市">
        <a-button type="text" aria-label="搜索其他城市" @click="searching = !searching">
          <template #icon><Search :size="16" /></template>
        </a-button>
      </a-tooltip>
      <a-tooltip :title="manualRemaining ? '手动更新 ' + Math.ceil(manualRemaining / 60) + ' 分钟后可用' : '手动更新预报，同城间隔 5 分钟'">
        <a-button type="text" aria-label="更新天气预报" :loading="busy" :disabled="!city || busy || manualRemaining > 0 || blocked" @click="refresh">
          <template #icon><RefreshCw :size="16" /></template>
        </a-button>
      </a-tooltip>
      <a-tooltip v-if="!standalone" title="本站按城市缓存预报 8 小时。风景取自中国名胜，按预报配图，不代表所选城市实况。在个人中心的天气与出行中管理关注城市、背景和动效。">
        <a-button type="text" aria-label="查看天气预报说明"><template #icon><CircleHelp :size="16" /></template></a-button>
      </a-tooltip>
    </div>
    <CityPicker v-if="!standalone && (searching || !city)" :model-value="city" @update:model-value="previewCity" />
    <a-alert
      v-if="locationMessage"
      class="weather-location-notice"
      type="info"
      show-icon
      :message="locationMessage"
    >
      <template #action>
        <a-button v-if="!prefs.city" size="small" :loading="requestingLocation" @click="locateCurrentCity">
          {{ requestingLocation ? '正在定位' : '重新获取位置' }}
        </a-button>
      </template>
    </a-alert>
    <span v-if="blocked && shown?.manualLimitReached" class="weather-note">今日手动更新预报次数已用完。</span>
    <span v-if="blocked && shown?.dailyLimitReached" class="weather-note">本站今日高德额度已用完，明天恢复更新。</span>
    <span v-if="blocked && shown?.monthlyLimitReached" class="weather-note">本站本月高德额度已用完。</span>
    <span v-if="problem" class="weather-note" role="status">{{ problem }}{{ shown ? '，当前显示上次结果' : '' }}</span>
    <a-skeleton v-if="busy && !shown" active :paragraph="{ rows: 4 }" />
    <WeatherReport v-if="shown" :report="shown" :term="term" :motion="prefs.motion" :tint="prefs.tint" :standalone="standalone" :scene="scene" />
    <div v-if="preview" class="weather-actions">
      <a-button v-if="prefs.city" size="small" @click="previewCity(prefs.city)">返回常用城市</a-button>
      <a-button size="small" type="primary" :loading="saving" :disabled="!shown" @click="save">设为常用城市</a-button>
    </div>
    <small v-if="standalone">只查询天气预报，自动缓存 8 小时。{{ manualRemaining ? '手动更新 ' + Math.ceil(manualRemaining / 60) + ' 分钟后可用。' : '' }}</small>
    <div class="weather-actions">
      <a-button type="link" size="small" @click="$router.push('/console/profile?section=weather')">天气与出行设置</a-button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { message } from 'ant-design-vue'
import { updateProfile } from '@/services/http'
import { useAuthStore } from '@/stores/auth'
import { resolveCurrentCity } from '@/services/location'
import { useWeather } from './useWeather'
import CityPicker from './CityPicker.vue'
import WeatherReport from './WeatherReport.vue'
import { CircleHelp, House, RefreshCw, Search } from '@lucide/vue'
import { getBrowserPosition } from './weather'

const props = defineProps({
  prefs: Object, report: Object, error: String, loading: Boolean, term: String, standalone: Boolean,
  selected: String, cities: { type: Array, default: () => [] }, scene: Object
})
const emit = defineEmits(['refresh', 'select'])
const auth = useAuthStore()
const searching = ref(false)
const localCity = ref(props.prefs.city)
const city = computed(() => props.standalone ? localCity.value : props.selected)
const preview = computed(() => city.value !== props.prefs.city ? city.value : '')
// 独立天气页可单独预览，工作台弹窗由横条持有预报和请求生命周期。
const local = props.standalone ? useWeather(preview) : null
const saving = ref(false)
const requestingLocation = ref(false)
const locationMessage = ref('')
const clock = ref(Date.now())
let clockTimer
const shown = computed(() => city.value && (local && preview.value ? local.report.value : props.report))
const problem = computed(() => city.value && (local && preview.value ? local.error.value : props.error))
const busy = computed(() => local && preview.value ? local.loading.value : props.loading)
let generation = 0

/**
 * 临时查看城市，取消尚未返回的首次定位。
 * @param {string} code 行政区编码，工作台清空时回到已有常用城市。
 * @returns {void} 仅切换视图，不自动保存偏好。
 */
function previewCity(code) {
  generation++
  if (props.standalone) localCity.value = code
  else emit('select', code || props.prefs.city)
  searching.value = false
  locationMessage.value = ''
  requestingLocation.value = false
}
defineExpose({ previewCity })

// 从工作台或偏好页修改常用城市后，已挂载的页面也应同步，不再展示旧城市。
watch(() => props.prefs.city, code => previewCity(code))
const blocked = computed(() => {
  const data = shown.value
  if (!data) return false
  // 页面可能跨午夜常驻。跨日后允许重新询问后端，不能被昨日的提示锁住。
  const today = new Date(clock.value + 8 * 3600000).toISOString().slice(0, 10)
  if (data.monthlyLimitReached) return data.today?.slice(0, 7) === today.slice(0, 7)
  return data.today === today && (data.manualLimitReached || data.dailyLimitReached)
})
const manualRemaining = computed(() => Math.max(0, Math.ceil(((Date.parse(shown.value?.manualAvailableAt) || 0) - clock.value) / 1000)))

onMounted(() => {
  clockTimer = setInterval(() => { clock.value = Date.now() }, 1000)
  if (!props.prefs.city && !city.value) {
    if (markLocationPrompted()) locateCurrentCity()
    else locationMessage.value = '尚未设置常用城市，可搜索选择，或重新获取当前位置。'
  }
})
onUnmounted(() => {
  generation++
  clearInterval(clockTimer)
})

function markLocationPrompted() {
  const userId = auth.user?.id
  if (!userId) return false
  try {
    const key = 'weather-location-prompted:' + userId
    if (localStorage.getItem(key)) return false
    localStorage.setItem(key, '1')
    return true
  } catch {
    return false
  }
}

async function locateCurrentCity() {
  if (requestingLocation.value || props.prefs.city) return
  const id = auth.user?.id
  const ticket = ++generation
  const valid = () => ticket === generation && id && auth.user?.id === id && !auth.user.weather?.city
  requestingLocation.value = true
  locationMessage.value = '首次设置会请求一次浏览器定位，只保存识别出的城市，不保存经纬度。'
  try {
    const position = await getBrowserPosition()
    if (!valid()) return
    const resolved = await resolveCurrentCity(position)
    if (!valid()) return
    const result = await updateProfile({ weather: { ...props.prefs, city: resolved.city } })
    if (!valid()) return
    auth.user.weather = result.weather
    message.success('已将' + resolved.label + '设为常用城市')
  } catch (cause) {
    if (!valid()) return
    locationMessage.value = cause.status === 429 ? cause.message : ({
      LOCATION_UNSUPPORTED: '此设备暂不支持定位，请搜索选择常用城市。',
      GEO_PERMISSION_DENIED: '未获得定位权限。可在浏览器地址栏允许定位，或搜索选择城市。',
      GEO_TIMEOUT: '定位超时，请重试或搜索选择城市。',
      GEO_POSITION_UNAVAILABLE: '暂时无法取得当前位置，请重试或搜索选择城市。',
      LOCATION_CITY_UNRESOLVED: '无法识别当前位置所属地区，请手动搜索选择城市。'
    })[cause.code] || '当前位置暂不可用，请重试或手动搜索选择城市。'
  } finally {
    if (ticket === generation) requestingLocation.value = false
  }
}

function refresh() {
  if (local && preview.value) local.load(true)
  else emit('refresh')
}
async function save() {
  const id = auth.user?.id
  saving.value = true
  try {
    const result = await updateProfile({ weather: { ...props.prefs, city: city.value } })
    if (!id || auth.user?.id !== id) return
    auth.user.weather = result.weather
    message.success('已设为常用城市')
  } catch (cause) {
    message.error(cause.message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.weather-panel { width: 100%; min-width: 0; min-height: 0; max-height: 72dvh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; color: var(--console-text); }
.weather-panel > * { flex: none; }
.saved-cities { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; flex: 1; min-width: 0; }
.saved-cities button { display: flex; gap: 5px; align-items: center; border-radius: 6px; border: 0; background: transparent; padding: 6px 10px; color: inherit; min-height: 34px; cursor: pointer; }
.saved-cities button:hover, .saved-cities button[aria-pressed=true] { color: var(--console-primary); background: var(--console-primary-soft); }
.weather-picker, .weather-actions { display: flex; align-items: center; gap: 8px; justify-content: flex-end; }
.weather-panel--standalone { width: 100%; max-height: none; overflow: visible; }
.weather-panel--standalone .weather-picker { max-width: 560px; }
.weather-panel--standalone .weather-picker .city-picker { flex: 1; }
.weather-picker :deep(.ant-btn) { padding-inline: 6px; }
@media (max-width: 520px) {
  .weather-picker { align-items: flex-start; gap: 2px; }
  .saved-cities button { padding-inline: 6px; font-size: 13px; }
}
.weather-picker :deep(.ant-select-selector) { width: 100%; }
.weather-location-notice { font-size: 12px; }
small, .weather-note { color: var(--console-text-secondary); font-size: 12px; }
</style>
