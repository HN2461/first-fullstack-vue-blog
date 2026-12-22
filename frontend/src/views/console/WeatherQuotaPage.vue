<template>
  <section class="weather-quota-page">
    <header class="quota-toolbar">
      <h2>高德用量</h2>
      <span class="quota-caption">仅统计本站请求，每 15 秒读取一次</span>
      <a-tooltip title="立即读取当前计数">
        <a-button aria-label="刷新用量" :loading="loading" @click="refresh">
          <template #icon><ReloadOutlined /></template>
        </a-button>
      </a-tooltip>
    </header>

    <a-alert
      message="预报优先，实况查询已关闭"
      :description="usage ? '本站天气与地点请求共用额度，每天最多 ' + usage.daily.limit + ' 次，每月最多 ' + usage.monthly.limit + ' 次。' : '正在读取本站调用额度。'"
      type="info"
      show-icon
    />
    <a-alert v-if="usage && !usage.monthly.remaining" type="warning" show-icon message="已达本站月上限，下月恢复。重置今日计数不会恢复月额度。" />
    <a-alert v-else-if="usage && !usage.daily.remaining" type="warning" show-icon message="已达本站日上限，明日恢复。仍可查看缓存的天气。" />

    <div class="quota-grid">
      <section class="quota-section">
        <div class="quota-section__heading">
          <strong>今日用量</strong>
          <b>{{ usage?.daily.used ?? '—' }} / {{ usage?.daily.limit ?? '—' }}</b>
        </div>
        <a-progress :percent="dailyPercent" :show-info="false" :status="usage?.daily.remaining === 0 ? 'exception' : 'normal'" />
        <div class="quota-section__detail">
          <span>剩余 {{ usage?.daily.remaining ?? '—' }} 次</span>
          <span>天气 {{ usage?.daily.weatherCalls ?? '—' }} 次</span>
          <span>地点与坐标 {{ usage?.daily.locationCalls ?? '—' }} 次</span>
          <span>手动刷新 {{ usage?.daily.manualUsed ?? '—' }} / {{ usage?.daily.manualLimit ?? '—' }}</span>
        </div>
        <div class="quota-section__detail">
          <span>统计日期 {{ usage?.date || '—' }}</span>
          <span>最近请求 {{ formatTime(usage?.daily.lastRequestAt) }}</span>
        </div>
        <div v-if="usage?.daily.resetAt" class="quota-section__detail">
          <span>今日计数重置于 {{ formatTime(usage.daily.resetAt) }}</span>
        </div>
      </section>

      <section class="quota-section">
        <div class="quota-section__heading">
          <strong>本月累计</strong>
          <b>{{ usage?.monthly.used ?? '—' }} / {{ usage?.monthly.limit ?? '—' }}</b>
        </div>
        <a-progress :percent="monthlyPercent" :show-info="false" :status="usage?.monthly.remaining === 0 ? 'exception' : 'normal'" />
        <div class="quota-section__detail">
          <span>剩余 {{ usage?.monthly.remaining ?? '—' }} 次</span>
          <span>统计月份 {{ usage?.month || '—' }}</span>
        </div>
        <div class="quota-section__detail">
          <span>天气 {{ usage?.monthly.weatherCalls ?? '—' }} 次</span>
          <span>地点与坐标 {{ usage?.monthly.locationCalls ?? '—' }} 次</span>
        </div>
        <div class="quota-reference">
          <strong>高德公开个人月配额参考</strong>
          <span>天气 {{ usage?.monthly.weatherCalls ?? '—' }} / {{ usage?.amapReference?.weatherMonthlyQuota ?? '—' }} 次</span>
          <a-progress :percent="weatherReferencePercent" :show-info="false" />
          <span>基础 LBS {{ usage?.monthly.locationCalls ?? '—' }} / {{ usage?.amapReference?.locationMonthlyQuota ?? '—' }} 次</span>
          <a-progress :percent="locationReferencePercent" :show-info="false" />
          <small>公开配额仅供参考，个人优惠资格和实际用量以高德控制台为准。</small>
        </div>
        <div class="quota-price">
          <span>按标准单价折算的毛费用</span>
          <strong>约 ¥{{ (usage?.monthly.estimatedStandardCost ?? 0).toFixed(3) }}</strong>
          <small v-if="usage?.amapReference">按每万次 {{ usage.amapReference.standardPricePer10K }} 元估算，未扣除优惠，不含其他应用的用量。</small>
        </div>
        <p>历史天气计数可能含旧版实况与预报。从本次更新起，天气接口只查询预报。<a href="https://lbs.amap.com/upgrade" target="_blank" rel="noopener noreferrer">查看高德官方配额与定价</a>，实际费用以高德账单为准。</p>
      </section>
    </div>

    <div class="quota-actions">
      <span v-if="updatedAt">最近读取 {{ formatTime(updatedAt) }}</span>
      <a-popconfirm v-if="auth.isSuperAdmin"
        title="重置今日计数？"
        description="只清零本站今日计数和手动刷新冷却，本月累计及高德侧配额不会恢复。"
        ok-text="重置今日计数"
        cancel-text="取消"
        @confirm="resetToday"
      >
        <a-button danger :disabled="loading || !usage">重置今日计数</a-button>
      </a-popconfirm>
    </div>

    <a-alert v-if="error" type="error" show-icon :message="error" />
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, onActivated, onDeactivated, ref } from 'vue'
import { message } from 'ant-design-vue'
import { ReloadOutlined } from '@ant-design/icons-vue'
import { useAuthStore } from '@/stores/auth'
import { getWeatherUsage, resetDailyWeatherUsage } from '@/services/location'

const auth = useAuthStore()
const usage = ref(null)
const error = ref('')
const loading = ref(false)
const updatedAt = ref(null)
const dailyPercent = computed(() => percent(usage.value?.daily.used, usage.value?.daily.limit))
const monthlyPercent = computed(() => percent(usage.value?.monthly.used, usage.value?.monthly.limit))
const weatherReferencePercent = computed(() => percent(
  usage.value?.monthly.weatherCalls,
  usage.value?.amapReference?.weatherMonthlyQuota
))
const locationReferencePercent = computed(() => percent(
  usage.value?.monthly.locationCalls,
  usage.value?.amapReference?.locationMonthlyQuota
))
let timer

function percent(used, limit) {
  return Number.isFinite(used) && limit > 0 ? Math.min(100, Math.round(used / limit * 100)) : 0
}

function formatTime(value) {
  if (!value) return '暂无'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).format(new Date(value))
}

async function refresh() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    usage.value = await getWeatherUsage()
    updatedAt.value = Date.now()
  } catch (cause) {
    error.value = cause.message || '读取配额失败'
  } finally {
    loading.value = false
  }
}

async function resetToday() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    usage.value = await resetDailyWeatherUsage()
    updatedAt.value = Date.now()
    message.success('今日计数已重置，本月累计保持不变')
  } catch (cause) {
    error.value = cause.message || '重置失败'
  } finally {
    loading.value = false
  }
}

let active = true
onActivated(() => {
  if (!active) refresh()
  active = true
})
onDeactivated(() => { active = false })

function poll() {
  if (active && !document.hidden) refresh()
}

onMounted(() => {
  refresh()
  timer = setInterval(poll, 15000)
  document.addEventListener('visibilitychange', poll)
})
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', poll)
})
</script>

<style scoped>
.weather-quota-page { height: 100%; overflow: auto; display: grid; align-content: start; gap: 16px; padding: 14px 18px; color: var(--console-text); }
.quota-toolbar { display: flex; align-items: center; justify-content: space-between; }
.quota-caption { margin-left: auto; margin-right: 10px; color: var(--console-text-secondary); font-size: 12px; }
.quota-toolbar h2 { flex-shrink: 0; margin: 0; font-size: 18px; color: var(--console-text); }
.quota-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.quota-section { min-width: 0; padding: 16px; border: 1px solid var(--console-border); border-radius: 6px; background: var(--console-surface); }
.quota-section__heading, .quota-section__detail { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.quota-section__heading { margin-bottom: 12px; }
.quota-section__heading strong { font-size: 15px; color: var(--console-text); }
.quota-section__heading b { font-size: 20px; font-variant-numeric: tabular-nums; color: var(--console-text); }
.quota-section__detail, .quota-section p, .quota-actions > span { font-size: 12px; color: var(--console-text-secondary); }
.quota-section__detail { margin-top: 10px; }
.quota-reference, .quota-price { display: grid; gap: 7px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--console-border); font-size: 12px; color: var(--console-text-secondary); }
.quota-reference strong, .quota-price strong { color: var(--console-text); }
.quota-price strong { font-size: 18px; font-variant-numeric: tabular-nums; }
.quota-reference small, .quota-price small { color: var(--console-text-secondary); line-height: 1.5; }
.quota-section p { margin: 10px 0 0; }
.quota-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
@media (max-width: 720px) {
  .quota-grid { grid-template-columns: 1fr; }
  .weather-quota-page { padding: 10px 12px; }
}
</style>
