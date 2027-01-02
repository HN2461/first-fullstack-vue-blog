<template>
  <main class="personal-board" :aria-busy="loading">
    <component :is="weather ? WeatherTrigger : WeatherBanner" :key="account" :username="auth.user?.username">
      <a-button type="primary" @click="openFinder">统一查找</a-button>
      <a-button :disabled="!layout" @click="settings = true">工作台设置</a-button>
      <a-tooltip title="刷新工作台">
        <a-button aria-label="刷新工作台" :loading="loading" @click="load"><template #icon><ReloadOutlined /></template></a-button>
      </a-tooltip>
    </component>
    <a-alert v-if="error || result?.failed?.length" type="warning" :message="error || '部分数据未能加载，请刷新工作台'" show-icon />
    <a-skeleton v-if="loading && !layout" active />
    <template v-if="layout">
      <template v-for="key in visible" :key="key">
        <div v-if="key === 'stats' && counters.length" class="personal-counts">
          <button v-for="item in counters" :key="item.label" @click="go(item.path)">
            <span>{{ item.label }}</span><strong>{{ item.value }}</strong>
          </button>
        </div>
        <section v-else-if="key !== 'stats'" class="personal-block">
          <header>
            <h2>{{ labels[key] }}</h2>
            <a-button v-if="key === 'quick'" type="link" size="small" @click="settings = true">设置</a-button>
            <a-button v-else-if="links[key]" type="link" size="small" @click="go(links[key])">全部</a-button>
          </header>
          <a-button v-if="result.failed.includes(key)" type="link" @click="load">重新加载</a-button>
          <template v-else-if="key === 'todos'">
            <form class="personal-add" @submit.prevent="add">
              <a-input v-model:value="text" placeholder="添加到今日待办" :maxlength="160" :disabled="busy" />
              <a-button html-type="submit" :disabled="!text.trim()" :loading="busy">添加</a-button>
            </form>
            <div v-for="item in data.todos?.items" :key="item._id" class="personal-row">
              <a-checkbox :aria-label="'完成' + item.title" :checked="false" :disabled="busy" @change="finish(item)" />
              <button :title="item.title" @click="go(links.todos + '?list=' + item.listId)">{{ item.title }}</button>
              <small>{{ item.list }}</small>
            </div>
            <p v-if="!data.todos?.items.length">今日事项已清空</p>
          </template>
          <div v-else-if="key === 'quick'" class="personal-quick">
            <button v-for="item in actions" :key="item.path" :title="item.label" @click="openMenuRoute(router, item, item.path)">
              <ArrowUpRight :size="15" />{{ item.name }}
            </button>
            <p v-if="!actions.length">在设置中选择常用菜单</p>
          </div>
          <template v-else-if="key === 'reading'">
            <button v-for="row in data.reading?.items" :key="row.id" class="personal-row" :title="row.article.title"
              @click="go(getReadingHistoryArticlePath(row.article.slug, { resume: true }))">
              <span>{{ row.article.title }}</span>
              <a-progress :percent="Math.round(row.progressPercent)" size="small" />
            </button>
            <p v-if="!data.reading?.items.length">暂无未读完的文章</p>
          </template>
          <template v-else-if="key === 'memos'">
            <button v-for="row in data.memos" :key="row._id" class="personal-row" @click="go(links.memos + '?record=' + row._id)">
              <span :title="row.title">{{ row.title }}</span><small>{{ formatReadingHistoryTime(row.updatedAt) }}</small>
            </button>
            <a-button type="link" size="small" @click="go(links.memos + '?create=1')">＋ 快速记录</a-button>
          </template>
          <template v-else-if="key === 'journal'">
            <button v-for="row in data.journal" :key="row._id" class="personal-row" @click="go(links.journal + '?logId=' + row._id)">
              <span>{{ row.title }}</span><small>{{ row.workHours }} 小时 · {{ row.status === 'final' ? '已定稿' : '草稿' }}</small>
            </button>
            <a-button v-if="!data.journal?.length" type="link" @click="go(links.journal + '?create=1')">记录今天的工作</a-button>
          </template>
          <template v-else-if="key === 'notices'">
            <button v-for="row in data.notices?.items" :key="row.id" class="personal-row" @click="notice = row">
              <span>{{ row.title }}</span><small>{{ row.isRead ? '已读' : '未读' }}</small>
            </button>
            <p v-if="!data.notices?.items.length">暂无公告</p>
          </template>
          <a-button v-else-if="key === 'learning'" type="link" @click="go(links.learning)">有 {{ data.learning }} 道题到期复习</a-button>
        </section>
      </template>
      <a-empty v-if="!visible.length" description="可在工作台设置中启用模块" />
      <BoardSettings v-if="settings" :layout="layout" :labels="labels" @close="settings = false" @saved="settings = false; load()" />
    </template>
    <a-modal :open="!!notice" :title="notice?.title" :footer="null" :body-style="{ maxHeight: '60vh', overflowY: 'auto', whiteSpace: 'pre-wrap' }" @cancel="notice = null">{{ notice?.content }}</a-modal>
  </main>
</template>

<script setup>
import { computed, onActivated, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { ReloadOutlined } from '@ant-design/icons-vue'
import { ArrowUpRight } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import WeatherTrigger from '@/components/weather/WeatherTrigger.vue'
import WeatherBanner from '@/components/weather/WeatherBanner.vue'
import { getReadingHistoryArticlePath, formatReadingHistoryTime } from '@/utils/readingHistory'
import { navigateMenu, openMenuRoute } from '@/utils/menuNavigation'
import { updateTodoItem } from '@/services/todo'
import { markAnnouncementRead } from '@/services/public'
import http from '@/services/http'
import BoardSettings from './BoardSettings.vue'
import './personal.css'

const auth = useAuthStore()
const account = computed(() => auth.user?.id)
const router = useRouter()
const weather = computed(() => auth.menuPaths.includes('/console/weather-map') && auth.user?.weather?.mode !== 'off')
const labels = { stats: '个人统计', todos: '今日待办', quick: '快捷操作', reading: '继续阅读', memos: '最近记录', journal: '今日工作日记', notices: '系统公告', learning: '学习进度' }
const links = { todos: '/console/todos', reading: '/console/articles', memos: '/console/memos', journal: '/console/work-journal/daily', learning: '/console/question-bank/review' }
const loading = ref(false)
const error = ref('')
const result = ref(null)
const busy = ref(false)
const settings = ref(false)
const text = ref('')
const notice = ref(null)
const layout = computed(() => result.value?.layout)
const data = computed(() => result.value?.data || {})
const visible = computed(() => layout.value.order.filter(key => !layout.value.hidden.includes(key)))
const actions = computed(() => layout.value.quick.map(path => layout.value.targets.find(item => item.path === path)).filter(Boolean))
const counters = computed(() => [
  { label: '今日待办', value: data.value.todos?.count, path: links.todos },
  { label: '已逾期', value: data.value.todos?.overdue, path: links.todos + '?overdue=1' },
  { label: '我的收藏', value: data.value.favorites, path: links.reading + '?favorites=1' },
  { label: '本月阅读', value: data.value.monthlyReading, path: links.reading },
  { label: '个人记录', value: data.value.memoCount, path: links.memos }
].filter(item => item.value != null))
let request
const go = path => navigateMenu(router, path)
const openFinder = () => window.dispatchEvent(new Event('personal-find'))

async function load() {
  request?.abort()
  const current = new AbortController()
  request = current
  loading.value = true
  error.value = ''
  try {
    const response = await http.get('/api/personal/workbench', { signal: current.signal })
    if (!current.signal.aborted) result.value = response
  } catch (e) {
    if (!current.signal.aborted) {
      result.value = null
      error.value = e.message || '工作台加载失败'
    }
  } finally {
    if (!current.signal.aborted) loading.value = false
  }
}

async function changeTask(save) {
  if (busy.value) return
  busy.value = true
  try {
    await save()
    await load()
  } catch (e) {
    message.error(e.message || '待办保存失败')
  } finally {
    busy.value = false
  }
}

function add() {
  if (text.value.trim()) changeTask(async () => {
    await http.post('/api/personal/today', { title: text.value.trim() })
    text.value = ''
  })
}

function finish(row) {
  changeTask(() => updateTodoItem(row.listId, row._id, { completed: true }))
}

watch(notice, async row => {
  if (row && !row.isRead) {
    try {
      await markAnnouncementRead(row.id)
      row.isRead = true
    } catch {
      message.warning('公告已打开，已读状态同步失败')
    }
  }
})
watch([account, () => auth.menuPaths.join('|')], () => {
  request?.abort()
  result.value = notice.value = null
  settings.value = false
  text.value = ''
  if (account.value && auth.menuPaths.includes('/console/workbench')) load()
}, { immediate: true })
onActivated(() => { if (result.value && !loading.value) load() })
onBeforeUnmount(() => request?.abort())
</script>
