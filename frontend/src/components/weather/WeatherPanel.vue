<template>
  <div class="weather-panel">
    <div class="weather-picker">
      <CityPicker v-model="city" />
      <a-tooltip title="刷新实况（5 分钟内复用已有数据）">
        <a-button type="text" aria-label="刷新实况" :loading="busy" :disabled="!city || busy || manualRemaining > 0 || shown?.manualLimitReached || shown?.dailyLimitReached" @click="refresh">
          <template #icon><RefreshCw :size="16" /></template>
        </a-button>
      </a-tooltip>
    </div>
    <span v-if="!city" class="weather-note">选择常用城市后，顶部会显示当地天气。无需定位。</span>
    <span v-if="shown?.manualLimitReached" class="weather-note">今日手动刷新次数已用完，自动更新仍会继续。</span>
    <span v-if="shown?.dailyLimitReached" class="weather-note">今日天气查询额度已用完，明天恢复刷新。</span>
    <span v-if="problem" class="weather-note" role="status">{{ problem }}{{ shown ? '，当前显示上次结果' : '' }}</span>
    <WeatherReport v-if="shown" :report="shown" :term="term" :motion="prefs.motion" :tint="prefs.tint" />
    <div v-if="preview" class="weather-actions">
      <a-button v-if="prefs.city" size="small" @click="city = prefs.city">返回常用城市</a-button>
      <a-button size="small" type="primary" :loading="saving" :disabled="!shown" @click="save">设为常用城市</a-button>
    </div>
    <small>自动更新约每 8 小时一次。实况本次获取 {{ checkedAt }}。{{ manualRemaining ? '手动刷新 ' + Math.ceil(manualRemaining / 60) + ' 分钟后可用。' : '' }}</small>
    <small>在「个人信息 → 界面偏好」中设置温度、动效与关注城市。</small>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { message } from 'ant-design-vue'
import { updateProfile } from '@/services/http'
import { useAuthStore } from '@/stores/auth'
import { useWeather } from './useWeather'
import CityPicker from './CityPicker.vue'
import WeatherReport from './WeatherReport.vue'
import { RefreshCw } from '@lucide/vue'

const props = defineProps({ prefs: Object, report: Object, error: String, loading: Boolean, term: String })
const emit = defineEmits(['refresh'])
const auth = useAuthStore()
const city = ref(props.prefs.city)
const preview = computed(() => city.value !== props.prefs.city ? city.value : '')
const { report, loading, error, load } = useWeather(preview)
const saving = ref(false)
const clock = ref(Date.now())
let clockTimer
const shown = computed(() => city.value && (preview.value ? report.value : props.report))
const problem = computed(() => city.value && (preview.value ? error.value : props.error))
const busy = computed(() => preview.value ? loading.value : props.loading)
const checkedAt = computed(() => {
  const time = shown.value?.liveCheckedAt
  return time ? new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(time)) : '—'
})
const manualRemaining = computed(() => Math.max(0, Math.ceil((Date.parse(shown.value?.manualAvailableAt || '') - clock.value) / 1000)))

onMounted(() => { clockTimer = setInterval(() => { clock.value = Date.now() }, 1000) })
onUnmounted(() => clearInterval(clockTimer))

function refresh() {
  if (preview.value) load(true)
  else emit('refresh')
}
async function save() {
  const id = auth.user?.id
  saving.value = true
  try {
    const result = await updateProfile({ weather: { ...props.prefs, city: city.value } })
    if (auth.user?.id === id) auth.user.weather = result.weather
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
small, .weather-note { color: var(--console-text-secondary); font-size: 12px; }
</style>
