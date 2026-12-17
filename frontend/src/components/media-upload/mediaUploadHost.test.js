import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick } from 'vue'
import { notification } from 'ant-design-vue'
import { uploadMediaFile } from '@/services/mediaUpload'
import { useMediaUploadStore } from '@/stores/mediaUpload'
import MediaUploadHost from './MediaUploadHost.vue'

// 只运行全局通知监听器和真实队列，不渲染弹窗，也不请求上传服务。
vi.mock('vue', async (actual) => ({ ...await actual(), useSSRContext: () => ({ modules: new Set() }) }))
vi.mock('ant-design-vue', () => ({ notification: { success: vi.fn(), warning: vi.fn(), close: vi.fn() } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { id: 'user-1' } }) }))
vi.mock('@/services/mediaUpload', () => ({
  createUploadId: () => crypto.randomUUID(),
  uploadMediaFile: vi.fn(),
  discardMediaUpload: vi.fn().mockResolvedValue(null),
  isUploadCancelled: () => false
}))

let scope, store
const folders = [
  { value: 'a', name: '截图', label: '项目甲 / 截图' },
  { value: 'b', name: '截图', label: '项目乙 / 截图' }
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
  setActivePinia(createPinia())
  scope = effectScope()
  scope.run(() => MediaUploadHost.setup({}, { expose: vi.fn() }))
  store = useMediaUploadStore()
  store.open({ ownerId: 'user-1', categoryId: 'a', categoryOptions: folders })
  store.addFile(new File(['a'], 'a.txt'))
})

afterEach(() => {
  scope.stop()
  vi.unstubAllGlobals()
})

describe('上传完成通知与新批次', () => {
  it('前台成功后自动关闭并释放任务，再次上传会撤掉旧提示并显示新路径', async () => {
    uploadMediaFile.mockResolvedValueOnce({ id: '1' }).mockResolvedValueOnce({ id: '2' })
    await store.start()
    await nextTick()
    const notice = notification.success.mock.lastCall[0]
    expect(notice.description).toContain('项目甲 / 截图')
    expect(notice.onClick).toBeUndefined()
    expect(store.state).toBe('idle')
    expect(store.modalOpen).toBe(false)
    expect(store.categoryId).toBeUndefined()
    await nextTick()
    expect(store.hasHistory).toBe(false)
    expect(store.tasks).toHaveLength(0)
    notification.close.mockClear()
    store.open({ ownerId: 'user-1', categoryId: 'b', categoryOptions: folders })
    await nextTick()
    expect(notification.close).toHaveBeenCalledWith(notice.key)
    store.addFile(new File(['b'], 'b.txt'))
    await store.start()
    expect(notification.success.mock.lastCall[0].description).toContain('项目乙 / 截图')
  })

  it('后台成功只短时提示一次，保留完成版本供资源页刷新', async () => {
    uploadMediaFile.mockResolvedValueOnce({ id: '1' })
    const task = store.start()
    store.modalOpen = false
    await task
    await nextTick()
    expect(notification.success).toHaveBeenCalledTimes(1)
    expect(notification.success.mock.lastCall[0].duration).toBeGreaterThan(0)
    expect(store.completedVersion).toBe(1)
    expect(store.hasHistory).toBe(false)
    expect(store.modalOpen).toBe(false)
    expect(store.tasks).toHaveLength(0)
  })

  it('后台失败仍能从通知回到原目录重试，成功后旧通知不能再次打开队列', async () => {
    uploadMediaFile.mockRejectedValueOnce(new Error('断网')).mockResolvedValueOnce({ id: '1' })
    store.modalOpen = false
    await store.start()
    const retry = notification.warning.mock.lastCall[0].onClick
    retry()
    expect(store.modalOpen).toBe(true)
    expect(store.categoryId).toBe('a')
    expect(store.tasks).toHaveLength(1)
    await store.start()
    store.modalOpen = false
    await nextTick()
    retry()
    expect(store.modalOpen).toBe(false)
  })
})
