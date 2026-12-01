<template>
  <section v-if="current" class="gallery-portal" aria-label="首页作品">
    <HomeGalleryArtwork :work="current" />
    <div class="gallery-portal__toolbar">
      <form role="search" class="gallery-portal__search" @submit.prevent="search">
        <a-input v-model:value="keyword" allow-clear placeholder="搜索文章标题、摘要、正文"
                 aria-label="搜索文章" @focus="editing = true" @blur="editing = false" />
        <a-button html-type="submit" type="primary">搜索</a-button>
      </form>
      <div v-if="canSwitch" class="gallery-portal__buttons">
        <a-tooltip v-if="intervalMs" :title="paused ? '继续轮播' : '暂停轮播'">
          <a-button shape="circle" :aria-label="paused ? '继续轮播' : '暂停轮播'"
                    :aria-pressed="paused" @click="paused = !paused">
            <template #icon><component :is="paused ? Play : Pause" :size="16" /></template>
          </a-button>
        </a-tooltip>
        <a-button :loading="loading" @click="advance(true)">
          <template #icon><Shuffle :size="15" /></template> 换一件
        </a-button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Pause, Play, Shuffle } from '@lucide/vue'
import { BUILTIN_HOME_WORKS, drawHomeGalleryWork, resolveHomeGalleryPool } from '@/utils/homeGalleryCatalog'
import HomeGalleryArtwork from './HomeGalleryArtwork.vue'

const props = defineProps({ config: { type: Object, required: true } })
const emit = defineEmits(['ready', 'unavailable'])
const router = useRouter()
const keyword = ref('')
const current = shallowRef(null)
const loading = ref(false)
const paused = ref(false)
const editing = ref(false)
const canSwitch = ref(false)
const intervalMs = Number(props.config.intervalMinutes || 0) * 60000
const works = new Map([...BUILTIN_HOME_WORKS, ...(props.config.works || [])].map(work => [work.id, work]))
// 进入首页时确定北京时间段；停留过程中不会因跨过时段边界而打断访客。
const pool = resolveHomeGalleryPool(props.config, new Date()).filter(id => works.has(id))
const failed = new Set()
const storageKey = 'blog-home-gallery-shuffle'
let memoryState = null
let timer = null
let startedAt = 0
let remaining = intervalMs
let pendingImage = null
let prepared = null
let disposed = false

function search() {
  const q = keyword.value.trim()
  router.push({ path: '/search', query: q ? { q } : {} })
}

function readState() {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || 'null') || memoryState
  } catch {
    return memoryState
  }
}

function saveState(state) {
  memoryState = state
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // 禁用本地存储的访客仍然可以在本次访问中轮换。
  }
}

function stopTimer() {
  if (timer === null) return
  clearTimeout(timer)
  timer = null
  remaining = Math.max(0, remaining - (performance.now() - startedAt))
}

function syncPlayback() {
  stopTimer()
  if (disposed || document.hidden || editing.value) return
  // 图片请求期间也可能切到后台、开始输入或暂停；只有真正展示后才消耗洗牌序号。
  if (prepared && (!paused.value || prepared.manual)) {
    const { work, state } = prepared
    prepared = null
    current.value = work
    if (state) saveState(state)
    emit('ready')
  }
  if (!canSwitch.value || !intervalMs || paused.value || loading.value) return
  startedAt = performance.now()
  timer = setTimeout(advance, remaining)
}

function advance(manual = false) {
  if (disposed || loading.value) return
  stopTimer()
  remaining = intervalMs
  if (prepared) {
    prepared.manual = manual
    syncPlayback()
    return
  }
  const ids = pool.filter(id => !failed.has(id))
  canSwitch.value = props.config.mode === 'shuffle' && ids.length > 1
  if (!ids.length) {
    if (!current.value) emit('unavailable')
    return
  }
  const next = props.config.mode === 'shuffle'
    ? drawHomeGalleryWork(ids, readState(), Math.random, id => works.get(id)?.category)
    : { id: ids[0], state: null }
  const work = works.get(next.id)

  function ready(loadedWork) {
    if (disposed) return
    pendingImage = null
    loading.value = false
    prepared = { work: loadedWork, state: next.state, manual }
    syncPlayback()
  }

  // 只加载本次抽中的封面；加载完成后才替换屏幕上的作品。
  loading.value = true
  if (work.id === current.value?.id) return ready(current.value)
  if (!work.imageUrl) return ready(work)
  pendingImage = new Image()
  pendingImage.onload = () => ready(work)
  pendingImage.onerror = () => {
    if (disposed) return
    // 链接作品的封面可选，图片故障时仍保留可访问的原作入口。
    if (work.kind === 'link') return ready({ ...work, imageUrl: '' })
    failed.add(work.id)
    pendingImage = null
    loading.value = false
    advance(manual)
  }
  pendingImage.src = work.imageUrl
}

watch([paused, editing], syncPlayback, { flush: 'sync' })
onMounted(() => {
  document.addEventListener('visibilitychange', syncPlayback)
  advance()
})
onBeforeUnmount(() => {
  disposed = true
  document.removeEventListener('visibilitychange', syncPlayback)
  stopTimer()
  if (pendingImage) {
    pendingImage.onload = null
    pendingImage.onerror = null
    pendingImage.removeAttribute('src')
  }
})
</script>

<style scoped>
.gallery-portal { max-width: 1280px; margin: 0 auto; padding: 24px 0 0; }
.gallery-portal__toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding: 14px 0 8px; }
.gallery-portal__search { display: flex; align-items: center; gap: 8px; flex: 1 1 240px; max-width: 460px; min-width: 0; }
.gallery-portal__buttons { display: flex; align-items: center; gap: 8px; }
.gallery-portal__buttons :deep(svg) { vertical-align: middle; }
@media (max-width: 760px) {
  .gallery-portal { padding: 12px 12px 0; }
}
</style>
