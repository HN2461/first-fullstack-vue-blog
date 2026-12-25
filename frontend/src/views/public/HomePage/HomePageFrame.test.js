// @vitest-environment jsdom
import { createApp, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import HomePage from './index.vue'
import PublicLayout from '../PublicLayout/index.vue'
import { getPublicHome, getPublicHomeGallery } from '@/services/public'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'

// 模板现按需导入组件，直接在导入边界替换，保持原首页布局和请求测试的范围。
vi.mock('ant-design-vue/es', async () => {
  const { h } = await import('vue')
  const names = ['Button', 'Alert', 'Spin', 'Tag', 'Row', 'Col', 'Card', 'Space', 'Empty', 'Pagination', 'Drawer']
  return Object.fromEntries(names.map(name => [name, { render() { return h('div', this.$slots.default?.()) } }]))
})

vi.mock('@/services/public', () => ({ getPublicHome: vi.fn(), getPublicHomeGallery: vi.fn(), getPublicSiteProfile: vi.fn() }))
vi.mock('./HomeGalleryPlayer.vue', () => ({
  default: {
    props: ['config', 'siteTitle', 'authorName'],
    emits: ['ready', 'unavailable'],
    render() {
      return h('div', [
        h('button', { class: 'preview-load', onClick: () => this.$emit('ready') }, '动效已就绪'),
        h('button', { class: 'preview-error', onClick: () => this.$emit('unavailable') }, '无可用作品')
      ])
    }
  }
}))

let app
let host
async function mount({ count = 0, gallery = true, width = 1280 } = {}) {
  getPublicHome.mockResolvedValue({
    stats: { articleCount: count, categoryCount: 1, tagCount: 0 },
    overviewStats: { articleCount: 573, categoryCount: 99, tagCount: 475 },
    recentArticles: count ? [{ id: 'one', title: '公开教程', slug: 'public-article' }] : [],
    recommendedArticles: []
  })
  getPublicHomeGallery.mockResolvedValue({ mode: 'shuffle' })
  const pinia = createPinia()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: PublicLayout, children: [
      { path: '', name: 'Home', component: HomePage },
      { path: 'articles', component: { render: () => h('div', '公开文章页') } },
      { path: 'login', component: { render: () => h('div') } }
    ] }]
  })
  await router.push('/')
  await router.isReady()
  app = createApp({ render: () => h(RouterView) })
  app.use(pinia)
  app.use(router)
  useAppStore(pinia).viewportWidth = width
  useSiteStore(pinia).setProfile({ homeGalleryEnabled: gallery, siteTitle: '测试站', defaultTheme: 'light' })
  host = document.createElement('div')
  document.body.appendChild(host)
  app.mount(host)
  return router
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
afterEach(() => {
  app?.unmount()
  host?.remove()
})

it('展览从轻量等待页直接切入首件作品，离开首页后恢复公开页面外壳', async () => {
  const router = await mount({ count: 2 })
  await vi.waitFor(() => expect(host.querySelector('.preview-load')).toBeTruthy())
  expect(host.querySelector('.public-header, .public-footer, .portal-hero')).toBeNull()
  expect(host.querySelector('.gallery-wait [role="status"]').textContent).toContain('正在加载作品')
  expect(host.querySelector('.gallery-wait a').getAttribute('href')).toBe('/login?redirect=/console')
  expect(getPublicHome).not.toHaveBeenCalled()
  expect(host.querySelector('a[href$="/search"]')).toBeNull()
  host.querySelector('.preview-load').click()
  await nextTick()
  expect(host.querySelector('.public-site--exhibition')).toBeTruthy()
  expect(host.querySelector('.gallery-wait')).toBeNull()
  expect(host.querySelector('.public-header, .public-footer')).toBeNull()
  expect(host.textContent).not.toContain('最近发布')
  expect(host.querySelector('.preview-load')).toBeTruthy()
  await router.push('/articles')
  await nextTick()
  expect(host.querySelector('.public-header')).toBeTruthy()
  expect(host.textContent).toContain('公开文章页')
  expect(host.querySelector('a[href$="/search"]')).toBeNull()
  expect(getPublicHome).not.toHaveBeenCalled()
})

it.each(['目录请求失败', '服务器已切回经典', '全部作品不可用'])('%s时恢复完整经典首页，只补查一次文章', async (reason) => {
  if (reason === '目录请求失败') getPublicHomeGallery.mockRejectedValueOnce(new Error('网络错误'))
  if (reason === '服务器已切回经典') getPublicHomeGallery.mockResolvedValueOnce({ mode: 'classic' })
  await mount({ count: 2 })
  if (reason === '全部作品不可用') {
    await vi.waitFor(() => expect(host.querySelector('.preview-error')).toBeTruthy())
    host.querySelector('.preview-error').click()
  }
  await vi.waitFor(() => expect(host.textContent).toContain('公开教程'))
  expect(host.querySelector('.portal-overview-card strong').textContent).toBe('573')
  expect(host.querySelector('.public-nav a[href="/login"]')).toBeTruthy()
  expect(getPublicHome).toHaveBeenCalledTimes(1)
})

it('登录时取消未完成的访客展览请求并加载当前账号的经典内容', async () => {
  let resolveGallery
  getPublicHomeGallery.mockImplementationOnce(() => new Promise(resolve => { resolveGallery = resolve }))
  await mount({ count: 2 })
  const [signal] = getPublicHomeGallery.mock.calls[0]
  useAuthStore().user = { id: 'member' }
  await vi.waitFor(() => expect(host.textContent).toContain('公开教程'))
  expect(signal.aborted).toBe(true)
  resolveGallery({ mode: 'shuffle' })
  await nextTick()
  expect(host.querySelector('.preview-load')).toBeNull()
  expect(host.querySelector('.public-nav a[href="/console/search"]')).toBeTruthy()
  expect(getPublicHome).toHaveBeenCalledTimes(1)
})

it('离开经典首页时取消文章请求', async () => {
  getPublicHome.mockImplementationOnce(() => new Promise(() => {}))
  const router = await mount({ gallery: false })
  const [signal] = getPublicHome.mock.calls[0]
  await router.push('/login')
  expect(signal.aborted).toBe(true)
})

it('目录还在加载时就可以点击登录，跳转后取消目录请求', async () => {
  getPublicHomeGallery.mockImplementationOnce(() => new Promise(() => {}))
  const router = await mount()
  const [signal] = getPublicHomeGallery.mock.calls[0]
  host.querySelector('.gallery-wait a').click()
  await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/login?redirect=/console'))
  expect(signal.aborted).toBe(true)
  expect(getPublicHome).not.toHaveBeenCalled()
})

it('经典首页在零篇游客可读文章时仍显示站点概况和登录入口', async () => {
  await mount({ gallery: false })
  const overview = host.querySelector('.portal-overview-card')
  await vi.waitFor(() => expect(overview.querySelector('strong').textContent).toBe('573'))
  expect(host.textContent).toContain('登录工作台')
  expect([...overview.querySelectorAll('b')].map((value) => value.textContent)).toEqual(['99', '475'])
  expect(host.querySelector('.public-nav a[href="/login"]')).toBeTruthy()
  expect(host.querySelector('a[href="/search"]')).toBeNull()
  expect(host.textContent).not.toMatch(/最近发布|暂无公开文章|全部文章/)
  expect(getPublicHomeGallery).not.toHaveBeenCalled()
})

it('移动端经典首页用同一组站点概况', async () => {
  await mount({ gallery: false, width: 390 })
  const overview = host.querySelector('.mobile-home__stats')
  await vi.waitFor(() => {
    expect([...overview.querySelectorAll('strong')].map((value) => value.textContent)).toEqual(['573', '99', '475'])
  })
})
