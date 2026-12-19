<template>
  <div class="weather-panel" :class="{ 'weather-panel--standalone': standalone }">
    <div class="weather-picker">
      <CityPicker :model-value="city" @update:model-value="previewCity" />
      <a-tooltip title="手动刷新实况，同城间隔 5 分钟">
        <a-button type="text" aria-label="刷新实况" :loading="busy" :disabled="!city || busy || manualRemaining > 0 || blocked" @click="refresh">
          <template #icon><RefreshCw :size="16" /></template>
        </a-button>
      </a-tooltip>
    </div>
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
    <span v-if="blocked && shown?.manualLimitReached" class="weather-note">今日手动刷新次数已用完，自动更新仍会继续。</span>
    <span v-if="blocked && shown?.dailyLimitReached" class="weather-note">本站今日高德额度已用完，明天恢复刷新。</span>
    <span v-if="blocked && shown?.monthlyLimitReached" class="weather-note">本站本月高德额度已用完。</span>
    <span v-if="problem" class="weather-note" role="status">{{ problem }}{{ shown ? '，当前显示上次结果' : '' }}</span>
    <WeatherReport v-if="shown" :report="shown" :term="term" :motion="prefs.motion" :tint="prefs.tint" />
    <div v-if="preview" class="weather-actions">
      <a-button v-if="prefs.city" size="small" @click="city = prefs.city">返回常用城市</a-button>
      <a-button size="small" type="primary" :loading="saving" :disabled="!shown" @click="save">设为常用城市</a-button>
    </div>
    <small>按需更新，实况每 12 小时一次，预报每 24 小时一次。{{ manualRemaining ? '手动刷新 ' + Math.ceil(manualRemaining / 60) + ' 分钟后可用。' : '' }}</small>
    <small>在「个人信息 → 界面偏好」中设置温度、动效与关注城市。</small>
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
import { RefreshCw } from '@lucide/vue'
import { getBrowserPosition } from './weather'

const props = defineProps({ prefs: Object, report: Object, error: String, loading: Boolean, term: String, standalone: Boolean })
const emit = defineEmits(['refresh'])
const auth = useAuthStore()
const city = ref(props.prefs.city)
const preview = computed(() => city.value !== props.prefs.city ? city.value : '')
const { report, loading, error, load } = useWeather(preview)
const saving = ref(false)
const requestingLocation = ref(false)
const locationMessage = ref('')
const clock = ref(Date.now())
let clockTimer
const shown = computed(() => city.value && (preview.value ? report.value : props.report))
const problem = computed(() => city.value && (preview.value ? error.value : props.error))
const busy = computed(() => preview.value ? loading.value : props.loading)
let generation = 0

function previewCity(code) {
  generation++
  city.value = code
  locationMessage.value = ''
  requestingLocation.value = false
}
defineExpose({ previewCity })

// 从顶部或偏好页修改常用城市后，已挂载的页面也应同步，不再展示旧城市。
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
  if (!props.prefs.city) {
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
  if (preview.value) load(true)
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
.weather-panel { width: min(352px, calc(100vw - 48px)); max-height: calc(100dvh - 116px); overflow: auto; display: grid; gap: 14px; color: var(--console-text); }
.weather-picker, .weather-actions { display: flex; align-items: center; gap: 8px; justify-content: flex-end; }
.weather-panel--standalone { width: 100%; max-height: none; overflow: visible; }
.weather-panel--standalone .weather-picker { max-width: 560px; }
.weather-picker :deep(.ant-select-selector) { width: 100%; }
.weather-location-notice { font-size: 12px; }
small, .weather-note { color: var(--console-text-secondary); font-size: 12px; }
</style>
