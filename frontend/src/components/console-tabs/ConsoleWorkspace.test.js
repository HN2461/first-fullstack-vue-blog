// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { createApp, h, nextTick, onMounted, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConsoleWorkspace from './ConsoleWorkspace.vue'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ isMobile: false }) }))
vi.mock('@/stores/consoleTabs', () => ({
  useConsoleTabsStore: () => ({
    initialize: vi.fn(),
    addRoute: vi.fn(),
    clear: vi.fn(),
    getGeneration: () => 0,
    getByRoute: () => ({ pageCacheEnabled: cached })
  })
}))
vi.mock('./ConsoleTabsBar.vue', () => ({ default: { render: () => null } }))

let auth
let cached

it.each([true, false])('退出后不重新挂载管理页面，页面缓存为 %s', async (cacheEnabled) => {
  cached = cacheEnabled
  auth = reactive({
    user: { id: 'admin', consoleTabsEnabled: true },
    get isLoggedIn() { return Boolean(this.user) },
    canAccessPath: () => true,
    rootMenus: []
  })
  const loadMenus = vi.fn()
  const page = {
    setup() {
      onMounted(loadMenus)
      return () => h('div', '菜单管理')
    }
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/console/manage/menus', name: 'AdminMenus', component: page }]
  })
  await router.push('/console/manage/menus')
  const root = document.createElement('div')
  const app = createApp(ConsoleWorkspace)
  app.use(router)
  app.component('ALayout', { render() { return h('div', this.$slots.default()) } })
  app.component('ATooltip', { render: () => null })
  app.mount(root)
  try {
    expect(root.textContent).toContain('菜单管理')
    // 模拟退出成功但门户懒加载尚未完成，旧路由仍指向管理页的时间窗口。
    auth.user = null
    await nextTick()
    expect(loadMenus).toHaveBeenCalledTimes(1)
    expect(root.textContent).not.toContain('菜单管理')
  } finally {
    app.unmount()
  }
})
