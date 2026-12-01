<template>
  <component
    :is="galleryView"
    v-if="galleryView && galleryConfig"
    :config="galleryConfig"
    :site-title="siteStore.siteTitle"
    :author-name="siteStore.profile.authorName"
    :show-public-search="hasArticles"
    @ready="galleryVisible = true"
    @unavailable="galleryVisible = false"
  />
  <component :is="appStore.isMobile ? MobileView : PcView" v-if="!galleryVisible"
    :home="home" :loading="loading" :error-message="errorMessage" @retry="loadHome" />
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { getPublicHome, getPublicHomeGallery } from '@/services/public'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
const siteStore = useSiteStore()
const authStore = useAuthStore()
const emit = defineEmits(['exhibition', 'has-articles'])
const emptyHome = { stats: { articleCount: 0, categoryCount: 0, tagCount: 0 }, recentArticles: [], recommendedArticles: [] }
const home = shallowRef(emptyHome)
const loading = ref(false)
const errorMessage = ref('')
let requestVersion = 0
const hasArticles = computed(() => home.value.stats.articleCount > 0)
const galleryView = shallowRef(null)
const galleryConfig = shallowRef(null)
const galleryVisible = ref(false)
const enabled = computed(() => siteStore.ready && siteStore.profile.homeGalleryEnabled && !authStore.isLoggedIn)

// 桌面、手机和展览共用按当前访问者过滤的结果；只在作品真正就绪时切换整页外壳。
watch(galleryVisible, (ready) => emit('exhibition', ready), { flush: 'sync' })
watch(hasArticles, (value) => emit('has-articles', value), { immediate: true, flush: 'sync' })
watch(() => authStore.user?.id, loadHome, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { requestVersion++ })

async function loadHome() {
  const version = ++requestVersion
  home.value = emptyHome
  loading.value = true
  errorMessage.value = ''
  try {
    const result = await getPublicHome()
    if (version === requestVersion) home.value = result
  } catch (error) {
    if (version === requestVersion) errorMessage.value = error.message || '首页加载失败'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

watch(enabled, async (active, _, onCleanup) => {
  galleryConfig.value = null
  galleryVisible.value = false
  if (!active) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    // 经典模式不请求图库或下载播放器。首件作品就绪前保留可用的经典入口。
    const [config, view] = await Promise.all([
      getPublicHomeGallery(controller.signal),
      import('./HomeGalleryPlayer.vue')
    ])
    if (controller.signal.aborted || !['fixed', 'shuffle'].includes(config?.mode)) return
    galleryView.value = view.default
    galleryConfig.value = config
  } catch {
    // 作品库是门户的可选展示，网络失败时经典入口继续可用。
  }
}, { immediate: true })
</script>
