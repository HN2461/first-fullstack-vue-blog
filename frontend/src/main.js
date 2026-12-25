import { createPinia } from 'pinia'
import { computed, createApp, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import Antd from 'ant-design-vue'
import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import { useAppStore } from './stores/app'
import { useSiteStore } from './stores/site'
import { buildDocumentTitle, SITE_PROFILE_STORAGE_KEY } from './utils/siteProfile'
import { siteLogoKey, updateFavicon } from './utils/siteIcons'
import { setAuthExpiredHandler } from './services/http'
import { getAuthExpiredRedirect } from './utils/authRedirect'
import 'ant-design-vue/dist/reset.css'
import './styles/index.css'
import './styles/console.css'
import './styles/console-dark.css'
import './styles/console-light.css'
import './styles/admin-workspaces.css'
import './styles/article-reader-light.css'
import './styles/public-theme.css'
import './styles/auth-inputs.css'

dayjs.locale('zh-cn')

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.use(Antd)

const authStore = useAuthStore()
const appStore = useAppStore()
const siteStore = useSiteStore()
app.provide(siteLogoKey, computed(() => siteStore.profile.siteIcons?.logoUrl))
watch(() => siteStore.profile.siteIcons?.faviconUrl, updateFavicon, { immediate: true })
watch(() => [siteStore.siteTitle, siteStore.siteDescription], ([title, description]) => {
  document.title = buildDocumentTitle(router.currentRoute.value.meta.title, title)
  document.querySelector('meta[name="description"]')?.setAttribute('content', description)
}, { immediate: true })
// 只将跨标签变化当作刷新信号，实际资料始终由公开接口提供。
window.addEventListener('storage', event => {
  if (event.key === SITE_PROFILE_STORAGE_KEY && event.newValue) siteStore.loadProfile(true).catch(() => {})
})
let authExpiryRedirectPending = false

setAuthExpiredHandler(() => {
  const redirect = getAuthExpiredRedirect(router.currentRoute.value)
  authStore.clearSession({ clearEntranceAutoPlay: true })
  if (redirect && !authExpiryRedirectPending) {
    authExpiryRedirectPending = true
    message.warning('登录状态已失效，请重新登录')
    return router.replace(redirect).finally(() => {
      authExpiryRedirectPending = false
    })
  }
})

Promise.allSettled([
  // 首次导航守卫已经恢复会话，等它完成再挂载即可，同时保留站点配置的并行请求。
  router.isReady(),
  siteStore.loadProfile()
]).then(() => {
  appStore.initializeTheme({
    defaultTheme: siteStore.profile.defaultTheme,
    user: authStore.user
  })
  app.mount('#app')
})
