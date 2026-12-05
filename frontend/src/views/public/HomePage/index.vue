<template>
  <component
    :is="galleryView"
    v-if="galleryView && galleryConfig"
    :config="galleryConfig"
    :site-title="siteStore.siteTitle"
    :author-name="siteStore.profile.authorName"
    @ready="galleryPhase = 'ready'"
    @unavailable="showClassicHome"
  />
  <section v-if="galleryPhase === 'loading'" class="gallery-wait">
    <span role="status">正在加载作品…</span>
    <router-link to="/login?redirect=/console">登录知识库</router-link>
  </section>
  <component :is="appStore.isMobile ? MobileView : PcView" v-else-if="galleryPhase === 'classic'"
    :home="home" :loading="loading" :error-message="errorMessage" @retry="loadHome" />
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { getPublicHome, getPublicHomeGallery } from '@/services/public'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
const siteStore = useSiteStore()
const authStore = useAuthStore()
const emit = defineEmits(['exhibition'])
const emptyHome = { stats: { articleCount: 0, categoryCount: 0, tagCount: 0 }, recentArticles: [], recommendedArticles: [] }
const home = shallowRef(emptyHome)
const loading = ref(false)
const errorMessage = ref('')
const galleryView = shallowRef(null)
const galleryConfig = shallowRef(null)
const galleryPhase = ref('classic')
const enabled = computed(() => siteStore.profile.homeGalleryEnabled && !authStore.isLoggedIn)
let pageController

// 等待首件作品时也使用展览外壳，避免经典栏目的文字和封面触发额外下载。
watch(() => galleryPhase.value !== 'classic', (active) => emit('exhibition', active), { flush: 'sync' })

async function loadHome() {
  const { signal } = pageController
  if (signal.aborted || loading.value) return
  loading.value = true
  errorMessage.value = ''
  try {
    const result = await getPublicHome(signal)
    if (!signal.aborted) home.value = result
  } catch (error) {
    if (!signal.aborted) errorMessage.value = error.message || '首页加载失败'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function showClassicHome() {
  galleryConfig.value = null
  galleryPhase.value = 'classic'
  return loadHome()
}

watch([() => siteStore.ready, enabled, () => authStore.user?.id], async ([ready, active], _, onCleanup) => {
  home.value = emptyHome
  loading.value = false
  errorMessage.value = ''
  galleryConfig.value = null
  galleryPhase.value = active ? 'loading' : 'classic'
  if (!ready) return
  const controller = new AbortController()
  pageController = controller
  onCleanup(() => controller.abort())
  if (!active) return loadHome()
  try {
    // 正常展览只请求播放器、目录与当前作品，统计和文章留给真正显示的经典首页。
    const [config, view] = await Promise.all([
      getPublicHomeGallery(controller.signal),
      import('./HomeGalleryPlayer.vue')
    ])
    if (controller.signal.aborted) return
    if (!['fixed', 'shuffle'].includes(config?.mode)) return showClassicHome()
    galleryView.value = view.default
    galleryConfig.value = config
  } catch {
    if (!controller.signal.aborted) return showClassicHome()
  }
}, { immediate: true })
</script>

<style scoped>
.gallery-wait {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 100vh;
  min-height: 100svh;
  background: #171b21;
  color: #c7cbd2;
  font: 400 14px/1.5 'PingFang SC', 'Microsoft YaHei UI', system-ui, sans-serif;
}
.gallery-wait a {
  position: absolute;
  top: max(16px, env(safe-area-inset-top));
  right: max(clamp(18px, 4.6vw, 94px), env(safe-area-inset-right));
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid #7e858d;
  border-radius: 4px;
  color: #f1f3f6;
  text-decoration: none;
}
.gallery-wait a:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
</style>
