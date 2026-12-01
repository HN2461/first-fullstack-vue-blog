// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import HomePage from './index.vue'
import PublicLayout from '../PublicLayout/index.vue'
import { getPublicHome, getPublicHomeGallery } from '@/services/public'
import { useAppStore } from '@/stores/app'
import { useSiteStore } from '@/stores/site'

vi.mock('@/services/public', () => ({ getPublicHome: vi.fn(), getPublicHomeGallery: vi.fn(), getPublicSiteProfile: vi.fn() }))
vi.mock('./HomeGalleryPlayer.vue', () => ({
  default: {
    props: ['config', 'siteTitle', 'authorName'],
    emits: ['ready', 'unavailable'],
    render() {
      return h('button', { class: 'preview-load', onClick: () => this.$emit('ready') }, '动效已就绪')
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
  const passthrough = defineComponent({ setup(_, { slots }) { return () => h('div', slots.default?.()) } })
  for (const name of ['a-button', 'a-alert', 'a-spin', 'a-tag', 'a-row', 'a-col', 'a-card', 'a-space', 'a-empty', 'a-pagination', 'a-drawer']) {
    app.component(name, passthrough)
  }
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

it('作品就绪时一次替换旧页头、页尾和栏目，离开首页后恢复公开页面外壳', async () => {
  const router = await mount({ count: 2 })
  await vi.waitFor(() => expect(host.querySelector('.preview-load')).toBeTruthy())
  expect(host.querySelector('.public-header')).toBeTruthy()
  expect(host.textContent).toContain('最近发布')
  expect(host.querySelector('a[href$="/search"]')).toBeNull()
  host.querySelector('.preview-load').click()
  await nextTick()
  expect(host.querySelector('.public-site--exhibition')).toBeTruthy()
  expect(host.querySelector('.public-header, .public-footer')).toBeNull()
  expect(host.textContent).not.toContain('最近发布')
  expect(host.querySelector('.preview-load')).toBeTruthy()
  await router.push('/articles')
  await nextTick()
  expect(host.querySelector('.public-header')).toBeTruthy()
  expect(host.textContent).toContain('公开文章页')
  expect(host.querySelector('a[href$="/search"]')).toBeNull()
  expect(getPublicHome).toHaveBeenCalledTimes(1)
})

it('经典首页在零篇游客可读文章时仍显示站点概况和登录入口', async () => {
  await mount({ gallery: false })
  const overview = host.querySelector('.portal-overview-card')
  await vi.waitFor(() => expect(overview.querySelector('strong').textContent).toBe('573'))
  expect(host.textContent).toContain('进入知识库系统')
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
