import { ref, onMounted, onUnmounted, watch } from 'vue'
import { getWeather } from '@/services/location'

// 组件只保留当前城市的数据；切换城市、关闭面板后丢弃迟到响应。
export function useWeather(city) {
  const report = ref(null)
  const error = ref('')
  const loading = ref(false)
  let revision = 0
  let fetchedAt = 0
  let timer

  async function load(refresh = false) {
    const id = ++revision
    const code = city.value
    loading.value = Boolean(code)
    error.value = ''
    if (report.value?.adcode !== code) report.value = null
    if (!code) return
    try {
      const result = await getWeather(code, refresh)
      if (id === revision) report.value = result
    } catch (cause) {
      if (id !== revision) return
      error.value = ({
        WEATHER_BUDGET: '今天的天气查询已达上限',
        DAILY_WEATHER_LIMIT: '今日天气查询已达上限，明天会自动恢复',
        MANUAL_WEATHER_LIMIT: '今日手动刷新次数已达上限',
        MANUAL_WEATHER_COOLDOWN: '刚刷新过这个城市，请稍后再试',
        LOCATION_UNCONFIGURED: '尚未配置高德 Web 服务',
        INVALID_CITY: '暂不支持该地区，请重新选择',
        LOCATION_RATE_LIMIT: '查询过于频繁，请稍后再试'
      })[cause.code] || '天气暂时无法更新'
    } finally {
      if (id === revision) {
        loading.value = false
        fetchedAt = Date.now()
      }
    }
  }

  function check() {
    if (city.value && !document.hidden && !loading.value && Date.now() - fetchedAt >= 8 * 60 * 60000) load()
  }
  watch(city, () => load(), { immediate: true })
  onMounted(() => {
    timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
  })
  onUnmounted(() => {
    revision++
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  })
  return { report, error, loading, load }
}
