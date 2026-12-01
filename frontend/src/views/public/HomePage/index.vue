<template>
  <component
    :is="galleryView"
    v-if="galleryView && galleryConfig"
    :config="galleryConfig"
    @ready="galleryVisible = true"
    @unavailable="galleryVisible = false"
  />
  <component :is="appStore.isMobile ? MobileView : PcView" :show-intro="!galleryVisible" />
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { getPublicHomeGallery } from '@/services/public'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
const siteStore = useSiteStore()
const authStore = useAuthStore()
const galleryView = shallowRef(null)
const galleryConfig = shallowRef(null)
const galleryVisible = ref(false)
const enabled = computed(() => siteStore.ready && siteStore.profile.homeGalleryEnabled && !authStore.isLoggedIn)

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
