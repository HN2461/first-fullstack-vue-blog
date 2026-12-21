// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import Antd from 'ant-design-vue'
import MediaMaintenance from './index.vue'
import { size } from './format'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }))
vi.mock('@/services/http', () => ({ default: api }))
vi.mock('@/services/admin', () => ({
  getAdminMediaUploadRules: async () => ({ maxFiles: 5, maxFileSizeMB: 20, allowedExtensions: ['.jpg'] }),
  getAdminMediaThumbnailCache: async () => ({ items: [], total: 0 }),
  listUnregisteredAdminMedia: async () => ({ items: [], total: 0 })
}))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isSuperAdmin: true, canAccessPath: () => true }) }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ viewportWidth: 1280 }) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ query: {} }) }))
vi.mock('../useMediaDownloads', () => ({ useMediaDownloads: () => ({ downloadSingleMedia: vi.fn() }) }))
vi.mock('@/components/BlogTable.vue', () => ({
  default: {
    props: ['apiFn'],
    setup(props, { slots }) {
      return () => h('div', { class: 'test-table' }, [slots.toolbar?.(), slots.empty?.()])
    }
  }
}))

let host
let app

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener() {}, removeListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  api.get.mockImplementation(async (url) => {
    if (url.endsWith('/storage')) return {
      storage: { totalBytes: 1024, scannedAt: new Date(), areas: [] }, recent: [], trash: { count: 0, bytes: 0 },
      byType: [], byScene: [], byOwner: [], snapshots: [], entries: []
    }
    if (url.endsWith('/policies')) return { retention: { days: 0 }, users: [], maxConcurrent: 2, scenes: [], limits: {} }
    return { rows: [], skipped: 0, groupCount: 0, scannedAt: new Date() }
  })
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp(MediaMaintenance)
  app.use(Antd)
  app.mount(host)
})
afterEach(() => {
  app.unmount()
  host.remove()
  vi.unstubAllGlobals()
})

async function visit(name) {
  const button = [...host.querySelectorAll('nav button')].find((el) => el.textContent.trim() === name)
  button.click()
  await nextTick()
  await nextTick()
  expect(button.getAttribute('aria-current')).toBe('page')
}

describe('资源维护工作区', () => {
  it('按需加载各页，不因切换页签自动清理或保存', async () => {
    await vi.waitFor(() => expect(host.textContent).toContain('1.00 KB'))
    expect(api.get).toHaveBeenCalledTimes(1)
    for (const tab of ['未登记资源', '原件检查', '引用检查', '重复文件', '缩略图缓存', '上传设置', '空间配额', '操作记录']) {
      await visit(tab)
    }
    expect(api.get.mock.calls.some(([url]) => url.includes('/inspect/'))).toBe(false)
    expect(api.post).not.toHaveBeenCalled()
    expect(api.patch).not.toHaveBeenCalled()
  })
  it('重复检查仅在明确点击后运行，结果与空态区分', async () => {
    await visit('重复文件')
    expect(host.textContent).toContain('按文件内容核对')
    host.querySelector('.report .ant-btn-primary').click()
    await vi.waitFor(() => expect(host.textContent).toContain('检查已完成'))
    expect(api.get.mock.calls.some(([url]) => url.endsWith('/inspect/duplicates'))).toBe(true)
  })
  it('区分磁盘不可用、零字节和正常占用', () => {
    expect(size(null)).toBe('—')
    expect(size(0)).toBe('0 B')
    expect(size(1024 * 1024)).toBe('1.00 MB')
  })
})
