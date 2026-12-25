<template>
  <GalleryScene v-if="current" :work="current" :site-title="siteTitle" :author-name="authorName" :paused="paused">
    <template #actions>
      <router-link class="scene-primary" to="/login?redirect=/console" @pointerenter="prepareLogin"
                   @pointerdown="prepareLogin" @focus="prepareLogin">登录工作台</router-link>
    </template>
    <template #controls>
      <button v-if="canAnimate || (canSwitch && intervalMs)" type="button" :aria-label="pauseLabel" :title="pauseLabel"
              :aria-pressed="paused" @click="paused = !paused">
        <component :is="paused ? Play : Pause" :size="16" aria-hidden="true" />
      </button>
      <button v-if="canSwitch" type="button" :disabled="loading" :aria-busy="loading" aria-label="换个风景" title="换个风景" @click="advance(true)">
        <Shuffle :size="16" aria-hidden="true" /> <span>{{ loading ? '切换中…' : '换个风景' }}</span>
      </button>
    </template>
    <template #footer><SiteBeianLinks tone="auth" /></template>
  </GalleryScene>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Pause, Play, Shuffle } from '@lucide/vue'
import { BUILTIN_HOME_WORKS, GALLERY_PORTRAIT_MEDIA, drawHomeGalleryWork, resolveHomeGalleryPool } from '@/utils/homeGalleryCatalog'
import GalleryScene from './GalleryScene.vue'
import SiteBeianLinks from '@/components/SiteBeianLinks.vue'

const props = defineProps({
  config: { type: Object, required: true },
  siteTitle: { type: String, required: true },
  authorName: { type: String, default: '' }
})
const emit = defineEmits(['ready', 'unavailable'])
const current = shallowRef(null)
const loading = ref(false)
const paused = ref(false)
const canAnimate = computed(() => Boolean(current.value?.sceneKey || current.value?.videoUrl))
const pauseLabel = computed(() => paused.value ? '继续播放' : '暂停播放')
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
let loginRequested = false

function prepareLogin() {
  if (loginRequested) return
  loginRequested = true
  // 鼠标、键盘或触摸明确指向登录时才预热路由，首次看作品无需加载认证页。
  import('@/views/auth/LoginPage/index.vue').catch(() => { loginRequested = false })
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
  if (disposed || document.hidden) return
  // 图片请求期间也可能切到后台或暂停；只有真正展示后才消耗洗牌序号。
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
    ? drawHomeGalleryWork(ids, readState(), Math.random, id => works.get(id)?.category, 'builtin-' + (props.config.weatherScene || ''))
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
  let portrait = work.portraitImageUrl && window.matchMedia?.(GALLERY_PORTRAIT_MEDIA).matches
  pendingImage = new Image()
  pendingImage.onload = () => ready(work)
  pendingImage.onerror = () => {
    if (disposed) return
    if (portrait) {
      portrait = false
      pendingImage.onload = () => ready({ ...work, portraitImageUrl: '' })
      pendingImage.src = work.imageUrl
      return
    }
    // 链接作品的封面可选，图片故障时仍保留可访问的原作入口。
    if (work.kind === 'link') return ready({ ...work, imageUrl: '' })
    failed.add(work.id)
    pendingImage = null
    loading.value = false
    advance(manual)
  }
  pendingImage.src = portrait ? work.portraitImageUrl : work.imageUrl
}

watch(paused, syncPlayback, { flush: 'sync' })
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
