<template>
  <div class="public-site" :class="{ 'public-site--exhibition': exhibition }">
    <header v-if="!exhibition" class="public-header">
      <router-link class="public-brand" to="/">
        <img class="public-brand-icon" :src="siteIcon" alt="" aria-hidden="true">
        <div>
          <strong>{{ siteStore.siteTitle }}</strong>
          <small>{{ siteStore.profile.authorName || 'Knowledge OS' }}</small>
        </div>
      </router-link>

      <nav class="public-nav">
        <router-link v-if="!isHome || authStore.isLoggedIn || hasArticles" to="/search">搜索文章</router-link>
        <router-link v-if="authStore.isLoggedIn" class="public-console-link" to="/console">进入知识库</router-link>
        <router-link v-else class="public-console-link" :to="{ path: '/login', query: route.path === '/' ? {} : { redirect: route.fullPath } }">登录 / 注册</router-link>
      </nav>
    </header>

    <main class="public-main">
      <router-view v-slot="{ Component }">
        <component :is="Component" v-if="isHome"
          @exhibition="galleryReady = $event" @has-articles="hasArticles = $event" />
        <component :is="Component" v-else />
      </router-view>
    </main>

    <footer v-if="!exhibition" class="public-footer">
      <SiteBeianLinks show-copyright />
    </footer>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { buildDocumentTitle } from '@/utils/siteProfile'
import SiteBeianLinks from '@/components/SiteBeianLinks.vue'

const authStore = useAuthStore()
const siteIcon = '/favicon.svg'
const appStore = useAppStore()
const siteStore = useSiteStore()
const route = useRoute()
const isHome = computed(() => route.name === 'Home')
const galleryReady = ref(false)
const hasArticles = ref(false)
const exhibition = computed(() => isHome.value && galleryReady.value && !authStore.isLoggedIn)

watch(isHome, () => {
  galleryReady.value = false
  hasArticles.value = false
}, { flush: 'sync' })

onMounted(async () => {
  const profile = await siteStore.loadProfile()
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
.public-site--exhibition > .public-main {
  padding: 0;
}
</style>
