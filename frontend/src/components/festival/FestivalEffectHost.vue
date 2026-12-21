<template>
  <FestivalAtmosphere
    :active-festival="displayFestival"
    :is-mobile="appStore.isMobile"
    :visible="atmosphereVisible"
    @close="closeFestivalForDevice"
  />

  <Teleport v-if="countdownTargetReady" to="#festival-countdown-action">
    <FestivalCountdownPanel
      :load-state="calendarState"
      :schedule="schedule"
      :history="history"
      :solar-summary="solarSummary"
      :lunar-summary="lunarSummary"
      :active-festival="activeFestival"
      :atmosphere-enabled="festivalEnabled"
      @retry="init"
      @select="openScheduleFestival"
      @toggle-atmosphere="toggleFestivalForDevice"
    />
  </Teleport>

  <a-modal
    v-model:open="celebrationOpen"
    :title="celebrationFestival?.displayName || celebrationFestival?.name || '节日快乐'"
    centered
    :width="appStore.isMobile ? '92vw' : 420"
    :footer="null"
    wrap-class-name="festival-celebration-modal"
    @afterOpenChange="handleCelebrationVisibleChange"
  >
    <div v-if="celebrationFestival" class="festival-celebration" :style="celebrationStyle">
      <div class="festival-celebration__icon">
        <FestivalIcon :icon="celebrationFestival.icons?.[0] || '✨'" :festival="celebrationFestival" />
      </div>
      <strong>{{ celebrationFestival.text }}</strong>
      <span>{{ celebrationFestival.displaySource || celebrationFestival.source }} · {{ celebrationFestival.date }} · {{ celebrationFestival.visibilityLabel || '全站公开' }}</span>
      <small class="festival-celebration__effect">{{ getCelebrationEffectLabel(celebrationFestival) }}</small>
      <div class="festival-celebration__actions">
        <a-button @click="celebrationOpen = false">关闭本次</a-button>
        <a-button v-if="celebrationFestival.type === 'birthday'" danger @click="closeBirthdayForever">
          不再提醒生日动画
        </a-button>
      </div>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import FestivalAtmosphere from './FestivalAtmosphere.vue'
import FestivalCountdownPanel from './FestivalCountdownPanel.vue'
import { getFestivalEffectState, updateFestivalEffectState } from '@/services/http'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import {
  getActiveFestival,
  getDeviceType,
  getEffectStorageKey,
  getFestivalHistory,
  getFestivalSchedule,
  getLunarSummary,
  getSolarSummary,
  getTodayKeyFromServer
} from '@/utils/festival/festivalCalendar'
import { loadFestivalCalendar, normalizeCalendar, selectPrimaryFestival } from '@/utils/festival/festivalApi'
import { playBirthdayConfetti, playFestivalConfetti } from '@/utils/festival/confettiPlayer'
import { EFFECT_PRIORITIES, enqueueEffect } from '@/utils/effects/effectQueue'

const FestivalIcon = defineAsyncComponent(() => import('./FestivalIcon.vue'))
const emit = defineEmits(['solar-term'])
const appStore = useAppStore()
const authStore = useAuthStore()
const serverDate = ref('')
const activeFestival = ref(null)
const schedule = ref([])
const history = ref([])
const lunarSummary = ref('')
const solarSummary = ref('')
const celebrationOpen = ref(false)
const celebrationFestival = ref(null)
const blockingEffectActive = ref(false)
const festivalEnabled = ref(false)
const closedKey = ref('')
const appliedFestivalClass = ref('')
const countdownTargetReady = ref(false)
const calendarState = ref('loading')
const manualPreviewActive = ref(false)
let initialized = false
let calendarRequest = 0
let activeCelebrationFinish = null
let celebrationEffectToken = 0

const device = computed(() => getDeviceType(appStore.isMobile))
const userId = computed(() => authStore.user?.id || 'guest')
const festivalEnabledKey = computed(() => getEffectStorageKey(device.value, userId.value, 'enabled'))
const celebrationKey = computed(() => getEffectStorageKey(device.value, userId.value, `${serverDate.value}:celebration`))
const displayFestival = computed(() => celebrationFestival.value || activeFestival.value)
const atmosphereVisible = computed(() => {
  if (celebrationOpen.value && displayFestival.value && (festivalEnabled.value || manualPreviewActive.value)) return true
  return Boolean(
    // 普通节日/节气也支持由用户在倒计时面板手动打开；重点节日只影响自动庆祝弹窗。
    activeFestival.value &&
    festivalEnabled.value &&
    closedKey.value !== activeFestival.value.key &&
    !celebrationOpen.value &&
    !blockingEffectActive.value
  )
})
const celebrationStyle = computed(() => ({
  '--festival-accent': celebrationFestival.value?.accent || '#2563eb',
  '--festival-tint': celebrationFestival.value?.tint || '#eff6ff'
}))
const rootFestivalClass = computed(() => displayFestival.value ? `festival-${displayFestival.value.effect}` : '')

function isFestivalEnabled() {
  return localStorage.getItem(festivalEnabledKey.value) !== 'off'
}

function closeFestivalForDevice() {
  localStorage.setItem(festivalEnabledKey.value, 'off')
  festivalEnabled.value = false
  closedKey.value = activeFestival.value?.key || ''
  message.success(appStore.isMobile ? '已关闭移动端节日氛围' : '已关闭 PC 端节日氛围')
}

function openFestivalForDevice() {
  localStorage.setItem(festivalEnabledKey.value, 'on')
  festivalEnabled.value = true
  closedKey.value = ''
  message.success(appStore.isMobile ? '已打开移动端节日氛围' : '已打开 PC 端节日氛围')
}

function toggleFestivalForDevice() {
  if (!activeFestival.value) return
  if (festivalEnabled.value) {
    closeFestivalForDevice()
    return
  }
  openFestivalForDevice()
}

function markCelebrationShown(key) {
  localStorage.setItem(celebrationKey.value, key)
}

function hasShownCelebration(key) {
  return localStorage.getItem(celebrationKey.value) === key
}

function openCelebration(festival, autoMark = true, manualPreview = false) {
  if (!festival) return
  enqueueEffect({
    id: `${festival.type === 'birthday' ? 'birthday' : 'festival'}:${festival.key}:${festival.date}`,
    priority: manualPreview
      ? EFFECT_PRIORITIES.manual
      : festival.type === 'birthday' ? EFFECT_PRIORITIES.birthday : EFFECT_PRIORITIES.majorFestival,
    replaceKey: manualPreview ? 'festival-preview' : '',
    start: (finish) => {
      let cancelled = false
      activeCelebrationFinish = finish
      celebrationFestival.value = festival
      celebrationOpen.value = true
      manualPreviewActive.value = manualPreview
      if (autoMark) markCelebrationShown(festival.key)

      const closeTimer = window.setTimeout(() => {
        if (cancelled) return
        celebrationOpen.value = false
        finish()
      }, festival.type === 'birthday' ? 6500 : 5000)

      return () => {
        cancelled = true
        window.clearTimeout(closeTimer)
        celebrationOpen.value = false
        celebrationFestival.value = null
        manualPreviewActive.value = false
        activeCelebrationFinish = null
      }
    }
  })
}

async function handleCelebrationVisibleChange(visible) {
  if (!visible) celebrationEffectToken += 1
}

function openScheduleFestival(item) {
  openCelebration(item, false, true)
}

function getCelebrationEffectLabel(festival) {
  const labels = {
    lantern: '灯笼灯串', 'night-fire': '新年火花', moon: '月影微光', starfield: '星河闪烁',
    radiant: '节庆光芒', spark: '暖色火花', river: '水波流光', drizzle: '清明细雨',
    snow: '冰雪微光', autumn: '秋叶暖光', breeze: '春风绿意', petal: '花瓣轻舞',
    balloon: '彩色气球', candle: '烛光追思'
  }
  return `对应氛围：${labels[festival?.atmosphere?.theme] || '节日微光'}`
}

async function playCelebrationEffect(festival) {
  const token = ++celebrationEffectToken
  if (festival.type === 'birthday') await playBirthdayConfetti(appStore.isMobile)
  else await playFestivalConfetti(festival, { isMobile: appStore.isMobile })
  if (token !== celebrationEffectToken) return
}

async function closeBirthdayForever() {
  try {
    const user = await updateFestivalEffectState('close-birth-effect')
    authStore.user = { ...authStore.user, ...user }
    celebrationOpen.value = false
    message.success('已关闭生日动画提醒')
  } catch (error) {
    message.error(error.message || '关闭失败')
  }
}

async function loadFestivalState(request) {
  if (!authStore.isLoggedIn) return
  const state = await getFestivalEffectState()
  if (request !== calendarRequest) return
  const date = state.serverDate || getTodayKeyFromServer(state.serverTime)
  const birthdayOptions = {
    birthday: state.birthday,
    birthdayCalendar: state.birthdayCalendar || 'solar'
  }
  const calendar = state.calendar ? normalizeCalendar(state.calendar) : await loadFestivalCalendar(date)
  // 手动重试、修改个人日期和切换账号时，旧响应不得覆盖新日历。
  if (request !== calendarRequest) return
  serverDate.value = date
  activeFestival.value = selectPrimaryFestival(calendar.today)
  festivalEnabled.value = isFestivalEnabled()
  // 先保留当前年度完整数据，再由弹框内部滚动展示，避免生日等较晚节日被前置截断。
  emit('solar-term', calendar.today.find(item => item.type === 'solar-term')?.name || '')
  const birthdaySchedule = getFestivalSchedule(serverDate.value, Number.POSITIVE_INFINITY, birthdayOptions).filter((item) => item.type === 'birthday')
  const birthdayHistory = getFestivalHistory(serverDate.value, Number.POSITIVE_INFINITY, birthdayOptions).filter((item) => item.type === 'birthday')
  schedule.value = [...calendar.upcoming, ...birthdaySchedule].sort((left, right) => left.daysUntil - right.daysUntil)
  history.value = [...calendar.history, ...birthdayHistory].sort((left, right) => right.daysUntil - left.daysUntil)
  solarSummary.value = getSolarSummary(serverDate.value)
  lunarSummary.value = getLunarSummary(serverDate.value)
  // 日历已可阅读，后续庆祝动画或已读状态回写失败不应隐藏倒计时。
  calendarState.value = 'ready'

  const birthdayFestival = schedule.value.find((item) => item.type === 'birthday' && item.daysUntil === 0)
  if (birthdayFestival && !state.closeBirthEffect && state.lastBirthEffectDate !== serverDate.value) {
    if (!hasShownCelebration(birthdayFestival.key)) {
      openCelebration(birthdayFestival)
      await updateFestivalEffectState('birth-shown')
      if (request !== calendarRequest) return
    }
  }

  // 重大节日提醒使用独立偏好，不再复用管理员配置的网站入场欢迎开关。
  const majorFestival = activeFestival.value && activeFestival.value.daysUntil === 0
    ? activeFestival.value
    : null
  if (majorFestival && !authStore.user?.closeMajorFestivalEffect && !hasShownCelebration(majorFestival.key)) {
    openCelebration(majorFestival)
  }
}

function applyFestivalClass(nextClass, previousClass = '') {
  if (typeof document === 'undefined') return
  const classToRemove = previousClass || appliedFestivalClass.value
  if (classToRemove && classToRemove !== nextClass) {
    document.documentElement.classList.remove(classToRemove)
    appliedFestivalClass.value = ''
  }
  if (nextClass && atmosphereVisible.value) {
    document.documentElement.classList.add(nextClass)
    appliedFestivalClass.value = nextClass
    return
  }
  if (appliedFestivalClass.value) {
    document.documentElement.classList.remove(appliedFestivalClass.value)
    appliedFestivalClass.value = ''
  }
}

async function init() {
  if (initialized || !authStore.ready || !authStore.isLoggedIn) return
  initialized = true
  const request = ++calendarRequest
  if (calendarState.value !== 'ready') calendarState.value = 'loading'
  try {
    await loadFestivalState(request)
  } catch (error) {
    if (request !== calendarRequest) return
    if (calendarState.value !== 'ready') {
      calendarState.value = 'error'
      initialized = false
    }
    console.warn('节日氛围加载失败:', error)
  }
}

watch(() => authStore.ready, init, { immediate: true })
watch(() => authStore.user?.id, () => {
  calendarRequest += 1
  activeFestival.value = null
  calendarState.value = 'loading'
  schedule.value = []
  history.value = []
  initialized = false
  init()
})

watch(device, () => {
  festivalEnabled.value = isFestivalEnabled()
  closedKey.value = ''
})

watch(celebrationOpen, (visible) => {
  if (visible) return
  const finish = activeCelebrationFinish
  activeCelebrationFinish = null
  finish?.()
})

watch([celebrationOpen, celebrationFestival], ([visible, festival]) => {
  if (visible && festival) playCelebrationEffect(festival)
})

watch(() => [
  authStore.user?.birthday,
  authStore.user?.birthdayCalendar,
  authStore.user?.personalDates,
  authStore.user?.closeBirthEffect,
  authStore.user?.closeMajorFestivalEffect
], () => {
  if (!authStore.ready || !authStore.isLoggedIn) return
  initialized = false
  init()
})

function handleEffectQueueChange(event) {
  blockingEffectActive.value = Boolean(event.detail?.activeType)
}

watch(rootFestivalClass, (nextClass, previousClass) => {
  applyFestivalClass(nextClass, previousClass)
})

watch(atmosphereVisible, () => {
  applyFestivalClass(rootFestivalClass.value)
})

onMounted(init)
onMounted(() => window.addEventListener('effect-queue-change', handleEffectQueueChange))
onMounted(() => {
  countdownTargetReady.value = Boolean(document.querySelector('#festival-countdown-action'))
})

onUnmounted(() => {
  calendarRequest += 1
  window.removeEventListener('effect-queue-change', handleEffectQueueChange)
  applyFestivalClass('', rootFestivalClass.value)
})
</script>

<style scoped>
.festival-celebration {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 8px 0 4px;
  color: var(--console-text);
  text-align: center;
}

.festival-celebration__icon {
  display: grid;
  place-items: center;
  width: 62px;
  height: 62px;
  border-radius: 50%;
  background: var(--festival-tint);
  color: var(--festival-accent);
  font-size: 34px;
}

.festival-celebration strong {
  color: var(--festival-accent);
  font-size: 18px;
}

.festival-celebration span {
  color: var(--console-text-secondary);
  font-size: 13px;
}

.festival-celebration__effect {
  color: var(--festival-accent);
  font-size: 12px;
  font-weight: 700;
}

.festival-celebration__icon .festival-icon {
  --festival-icon-size: 52px;
}

.festival-celebration__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 6px;
}
</style>

<style>
.festival-celebration-modal .ant-modal-content {
  overflow: hidden;
}
</style>
