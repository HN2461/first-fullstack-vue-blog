<template>
  <a-popover
    v-model:open="open"
    trigger="click"
    placement="bottomRight"
    overlay-class-name="festival-countdown-popover"
  >
    <a-tooltip :title="tooltipTitle">
      <a-button
        class="enterprise-icon-action festival-countdown__trigger"
        :class="{ 'festival-countdown__trigger--today': todayReminder }"
        type="text"
        :aria-label="todayReminder ? `节日倒计时，${tooltipTitle}` : '节日倒计时'"
        :aria-expanded="open"
      >
        <template #icon><CalendarOutlined /></template>
      </a-button>
    </a-tooltip>

    <template #content>
      <div v-if="loadState === 'loading'" class="festival-countdown__loading" role="status">
        <a-spin size="small" /> 正在加载节日倒计时
      </div>
      <a-alert v-else-if="loadState === 'error'" type="warning" message="节日倒计时加载失败" show-icon>
        <template #action><a-button type="link" size="small" @click="$emit('retry')">重试</a-button></template>
      </a-alert>
      <section v-else class="festival-countdown__panel" :style="panelStyle">
        <div class="festival-countdown__scroll">
          <header class="festival-countdown__hero">
            <div class="festival-countdown__hero-main">
              <span class="festival-countdown__eyebrow">今日</span>
              <strong>{{ solarSummary || '公历日期' }}</strong>
              <small>{{ lunarSummary || '农历日期' }}</small>
            </div>
            <div class="festival-countdown__hero-next">
              <strong>{{ nextFestival?.displayName || nextFestival?.name || '节日倒计时' }}</strong>
              <small>{{ nextFestivalSummary }}</small>
            </div>
            <button
              v-if="activeFestival"
              class="festival-countdown__atmosphere"
              type="button"
              @click="$emit('toggle-atmosphere')"
            >
              {{ atmosphereEnabled ? '关闭氛围' : '打开氛围' }}
            </button>
          </header>

          <div v-if="nextFestival" class="festival-countdown__focus">
            <div class="festival-countdown__orbit" aria-hidden="true">
              <FestivalIcon :icon="nextFestival.icons?.[0] || '✨'" :festival="nextFestival" />
            </div>
            <div class="festival-countdown__focus-copy">
              <strong>{{ nextFestival.daysUntil === 0 ? '就是今天' : `还有 ${nextFestival.daysUntil} 天` }}</strong>
              <span>{{ getFestivalLabel(nextFestival) }} · {{ formatFriendlyDate(nextFestival.date) }}</span>
              <div class="festival-countdown__progress" aria-hidden="true">
                <i :style="{ width: `${progressPercent}%` }"></i>
              </div>
            </div>
          </div>

          <div class="festival-countdown__stats">
            <span>
              <strong>{{ todayCount }}</strong>
              <small>今日</small>
            </span>
            <span>
              <strong>{{ monthCount }}</strong>
              <small>30 天内</small>
            </span>
            <span :title="majorFestivalLabel">
              <strong>{{ majorCount }}</strong>
              <small>重点节日</small>
            </span>
          </div>

          <div class="festival-countdown__view-tabs" role="tablist" aria-label="倒计时视图">
            <button
              type="button"
              :class="{ active: activeView === 'upcoming' }"
              @click="activeView = 'upcoming'"
            >
              即将到来
            </button>
            <button
              type="button"
              :class="{ active: activeView === 'history' }"
              @click="activeView = 'history'"
            >
              已度过
            </button>
          </div>

          <p class="festival-countdown__major-note">重点节日：{{ majorFestivalLabel }}</p>

          <div class="festival-countdown__filters" role="tablist" aria-label="节日类型筛选">
            <button
              v-for="filter in availableFilters"
              :key="filter.key"
              type="button"
              :class="{ active: activeFilter === filter.key }"
              @click="activeFilter = filter.key"
            >
              {{ filter.label }}
            </button>
          </div>

          <div class="festival-countdown__list">
            <button
              v-for="item in visibleItems"
              :key="`${item.key}-${item.date}`"
              class="festival-countdown__item"
              type="button"
              @click="$emit('select', item)"
            >
              <span class="festival-countdown__icon">
                <FestivalIcon :icon="item.icons?.[0] || '✨'" :festival="item" />
              </span>
              <span class="festival-countdown__body">
                <strong>{{ item.displayName || item.name }}</strong>
                <small>{{ getFestivalLabel(item) }} · {{ formatFestivalDate(item) }}</small>
              <TripWeather v-if="open && item.destination && item.daysUntil >= 0 && item.daysUntil <= 3"
                :city="item.destination" :date="item.date" compact />
              </span>
              <span class="festival-countdown__days">
                {{ formatDistance(item) }}
              </span>
            </button>
            <a-empty v-if="!visibleItems.length" description="暂无匹配节日" :image-style="{ height: '42px' }" />
          </div>
        </div>
      </section>
    </template>
  </a-popover>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import TripWeather from '@/components/weather/TripWeather.vue'
import { CalendarOutlined } from '@ant-design/icons-vue'
import { MAJOR_FESTIVAL_LABEL } from '@/utils/festival/festivalCalendar'
import './FestivalCountdownPanel.css'

// 打开节日面板时再加载主题图案，避免把整套 SVG 加入首页首屏包。
const FestivalIcon = defineAsyncComponent(() => import('./FestivalIcon.vue'))

const props = defineProps({
  loadState: { type: String, default: 'ready' },
  schedule: { type: Array, default: () => [] },
  history: { type: Array, default: () => [] },
  solarSummary: { type: String, default: '' },
  lunarSummary: { type: String, default: '' },
  activeFestival: { type: Object, default: null },
  atmosphereEnabled: { type: Boolean, default: false }
})

defineEmits(['select', 'toggle-atmosphere', 'retry'])

const open = ref(false)
const activeFilter = ref('all')
const activeView = ref('upcoming')
const majorFestivalLabel = MAJOR_FESTIVAL_LABEL
const filterDefinitions = [
  { key: 'all', label: '全部' },
  { key: 'legal-holiday', label: '法定假期' },
  { key: 'make-up-workday', label: '补班' },
  { key: 'traditional', label: '民俗纪日' },
  { key: 'solar-term', label: '节气' },
  { key: 'national', label: '国家纪念日' },
  { key: 'industry', label: '行业纪念日' },
  { key: 'international', label: '国际纪念日' },
  { key: 'social', label: '社会节日' },
  { key: 'system-broadcast', label: '系统广播纪念日' },
  { key: 'personal', label: '我的日期' }
]

const nextFestival = computed(() => props.schedule[0] || null)
// 同一天可能先列出普通节气，提醒需查看当天所有记录，不能只判断第一条。
const todayReminder = computed(() => props.schedule.find(item =>
  item.daysUntil === 0 && (item.level === 'major' || item.type === 'birthday' || item.type === 'personal')
))
const todayCount = computed(() => props.schedule.filter((item) => item.daysUntil === 0).length)
const monthCount = computed(() => props.schedule.filter((item) => item.daysUntil <= 30).length)
const majorCount = computed(() => props.schedule.filter((item) => item.level === 'major').length)
const availableFilters = computed(() => {
  const types = new Set([...props.schedule, ...props.history].map((item) => item.type))
  return filterDefinitions.filter((filter) => filter.key === 'all' || types.has(filter.key) || (filter.key === 'personal' && types.has('birthday')))
})
const progressPercent = computed(() => {
  const days = nextFestival.value?.daysUntil ?? 60
  return Math.max(8, Math.round((1 - Math.min(days, 60) / 60) * 100))
})
const filteredSchedule = computed(() => {
  const source = activeView.value === 'history' ? props.history : props.schedule
  if (activeFilter.value === 'all') return source
  if (activeFilter.value === 'personal') return source.filter((item) => item.type === 'personal' || item.type === 'birthday')
  return source.filter((item) => item.type === activeFilter.value)
})
const visibleItems = computed(() => groupHolidayRanges(filteredSchedule.value, activeView.value === 'history'))
const panelStyle = computed(() => ({
  '--festival-countdown-accent': nextFestival.value?.accent || '#1677ff',
  '--festival-countdown-tint': nextFestival.value?.tint || '#eff6ff'
}))
const nextFestivalSummary = computed(() => {
  if (!nextFestival.value) return '暂无即将到来的节日'
  if (nextFestival.value.daysUntil === 0) return `${getFestivalLabel(nextFestival.value)} · 今天`
  return `${getFestivalLabel(nextFestival.value)} · ${formatFriendlyDate(nextFestival.value.date)}`
})
const tooltipTitle = computed(() => {
  if (todayReminder.value) return `${todayReminder.value.displayName || todayReminder.value.name} · 今天`
  if (!nextFestival.value) return '节日倒计时'
  return nextFestival.value.daysUntil === 0
    ? `${nextFestival.value.displayName || nextFestival.value.name} · 今天`
    : `${nextFestival.value.displayName || nextFestival.value.name} · 还有 ${nextFestival.value.daysUntil} 天`
})

watch(availableFilters, (nextFilters) => {
  if (!nextFilters.some((filter) => filter.key === activeFilter.value)) activeFilter.value = 'all'
}, { deep: true })

function formatFriendlyDate(dateKey) {
  const [year, month, day] = String(dateKey || '').split('-')
  if (!year || !month || !day) return dateKey || ''
  return `${Number(month)}月${Number(day)}日`
}

function formatDistance(item) {
  if (item.daysUntil === 0) return '今天'
  if (item.daysUntil > 0) return `${item.daysUntil}天`
  return `已过${Math.abs(item.daysUntil)}天`
}

function formatFestivalDate(item) {
  const start = formatFriendlyDate(item.date)
  return item.endDate ? `${start} - ${formatFriendlyDate(item.endDate)}` : start
}

function dateDistance(left, right) {
  return Math.round((new Date(`${left}T00:00:00`) - new Date(`${right}T00:00:00`)) / 86400000)
}

function groupHolidayRanges(items, history) {
  const ordered = [...items].sort((left, right) => left.date.localeCompare(right.date))
  const groups = []

  ordered.forEach((item) => {
    const previous = groups.at(-1)
    const isSameHolidayRange = previous && item.isHoliday && previous.isHoliday &&
      item.name === previous.name && item.type === previous.type &&
      dateDistance(item.date, previous.endDate || previous.date) === 1

    if (isSameHolidayRange) {
      previous.endDate = item.date
      previous.rangeDays = (previous.rangeDays || 1) + 1
      return
    }

    groups.push({ ...item })
  })

  return history
    ? groups.sort((left, right) => right.daysUntil - left.daysUntil)
    : groups
}

function getFestivalLabel(item) {
  if (item.isHoliday) return '法定假期'
  if (item.type === 'make-up-workday' || item.isWorkday) return '调休补班'
  const labels = {
    traditional: '农历民俗日',
    lunar: '农历民俗日',
    'solar-term': '二十四节气',
    national: '国家纪念日',
    industry: '行业纪念日',
    international: '国际纪念日',
    social: '社会节日',
    'system-broadcast': '系统广播纪念日',
    project: '系统广播纪念日',
    personal: '我的日期',
    birthday: '我的生日'
  }
  return labels[item.type] || '纪念日'
}
</script>
