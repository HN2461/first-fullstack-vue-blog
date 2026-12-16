// @vitest-environment jsdom
import { createApp, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import App from './App.vue'
import { useAuthStore } from './stores/auth'
import { useMediaDownloadStore } from './stores/mediaDownload'
import { useMediaUploadStore } from './stores/mediaUpload'
import { useSiteStore } from './stores/site'

const loaded = vi.hoisted(() => new Set())
vi.mock('@/components/notification/DiscussionRealtimeBridge.vue', () => {
  loaded.add('discussion')
  return { __esModule: true, default: { render: () => null } }
})
vi.mock('@/views/admin/AdminMedia/MediaUploadModal.vue', () => {
  loaded.add('upload')
  return { __esModule: true, default: { render: () => null } }
})
vi.mock('@/components/entrance/EntranceEffectHost.vue', () => {
  loaded.add('entrance')
  return { __esModule: true, default: { render: () => null } }
})
vi.mock('@/components/festival/PublicFestivalHost.vue', () => {
  loaded.add('festival')
  return { __esModule: true, default: { render: () => null } }
})
vi.mock('ant-design-vue', () => ({ theme: {}, notification: { close: vi.fn(), destroy: vi.fn() } }))

it('展览首屏跳过无关模块，首次登录后保留上传下载的退出清理', async () => {
  const emptyPage = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'Home', component: emptyPage }, { path: '/login', component: emptyPage }]
  })
  await router.push('/')
  const pinia = createPinia()
  const app = createApp(App)
  app.use(pinia).use(router)
  app.component('a-config-provider', { setup: (_, { slots }) => () => h('div', slots.default?.()) })
  const auth = useAuthStore(pinia)
  const uploads = useMediaUploadStore(pinia)
  const downloads = useMediaDownloadStore(pinia)
  useSiteStore(pinia).setProfile({ homeGalleryEnabled: true })
  app.mount(document.createElement('div'))
  try {
    await vi.dynamicImportSettled()
    expect([...loaded]).toEqual([])
    await router.push('/login')
    await vi.waitFor(() => expect(loaded).toEqual(new Set(['entrance', 'festival'])))

    auth.user = { id: 'member' }
    auth.token = 'test-token'
    await nextTick()
    // 即使登录后的异步组件尚在下载，刚刚开始的传输也须在退出时清理。
    uploads.ownerId = auth.user.id
    const reset = vi.spyOn(uploads, 'resetForUser')
    const cancel = vi.spyOn(downloads, 'cancelAll')
    auth.clearSession()
    await vi.waitFor(() => {
      expect(reset).toHaveBeenCalledWith({ accessToken: 'test-token' })
      expect(cancel).toHaveBeenCalledOnce()
    })
    await vi.dynamicImportSettled()
    expect(loaded).toEqual(new Set(['entrance', 'festival', 'discussion', 'upload']))
  } finally {
    app.unmount()
  }
})
