<template>
  <div class="public-site" :class="{ 'public-site--exhibition': exhibition }">
    <header v-if="!exhibition" class="public-header">
      <router-link class="public-brand" to="/">
        <SiteLogo class="public-brand-icon" />
        <div>
          <strong>{{ siteStore.siteTitle }}</strong>
          <small>{{ siteStore.profile.authorName || siteStore.profile.brandName }}</small>
        </div>
      </router-link>

      <nav class="public-nav">
        <router-link v-if="authStore.isLoggedIn" to="/console/search">搜索文章</router-link>
        <router-link v-if="authStore.isLoggedIn" class="public-console-link" :to="resolveConsoleHome(authStore, router)">进入工作台</router-link>
        <router-link v-else class="public-console-link" :to="{ path: '/login', query: route.path === '/' ? {} : { redirect: route.fullPath } }">
          {{ siteStore.profile.registrationEnabled === false ? '登录' : '登录 / 注册' }}
        </router-link>
      </nav>
    </header>

    <main class="public-main">
      <router-view v-slot="{ Component }">
        <component :is="Component" v-if="isHome" @exhibition="galleryActive = $event" />
        <component :is="Component" v-else />
      </router-view>
    </main>

    <footer v-if="!exhibition" class="public-footer">
      <SiteBeianLinks show-copyright />
    </footer>
  </div>
</template>

<script setup>
import SiteLogo from '@/components/SiteLogo.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resolveConsoleHome } from '@/utils/consoleHome'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { buildDocumentTitle } from '@/utils/siteProfile'
import SiteBeianLinks from '@/components/SiteBeianLinks.vue'

const authStore = useAuthStore()
const appStore = useAppStore()
const siteStore = useSiteStore()
const route = useRoute()
const router = useRouter()
const isHome = computed(() => route.name === 'Home')
const galleryActive = ref(null)
// 在首页组件挂载前就按站点配置选择外壳，避免浏览器预先拉取经典首页的字体和图片。
const exhibition = computed(() => isHome.value && !authStore.isLoggedIn &&
  (galleryActive.value ?? siteStore.profile.homeGalleryEnabled))

watch(isHome, () => {
  galleryActive.value = null
}, { flush: 'sync' })

onMounted(async () => {
  const profile = await siteStore.loadProfile().catch(() => siteStore.profile)
  appStore.setSiteDefaultTheme(profile.defaultTheme)
})

watch(
  () => [route.meta.title, siteStore.siteTitle],
  ([routeTitle, siteTitle]) => {
    document.title = buildDocumentTitle(routeTitle, siteTitle)
  },
  { immediate: true }
)
</script>

<style scoped>
:global(body:has(.public-site--exhibition)) {
  font-family: 'PingFang SC', 'Microsoft YaHei UI', system-ui, sans-serif;
}
.public-site--exhibition > .public-main {
  padding: 0;
}
</style>
