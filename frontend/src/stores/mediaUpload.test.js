import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useMediaUploadStore } from './mediaUpload'
import { uploadMediaFile, discardMediaUpload } from '@/services/mediaUpload'

vi.mock('@/services/mediaUpload', () => ({
  createUploadId: () => crypto.randomUUID(),
  uploadMediaFile: vi.fn(),
  discardMediaUpload: vi.fn().mockResolvedValue(null),
  isUploadCancelled: (error) => error.name === 'AbortError'
}))

function setup() {
  const store = useMediaUploadStore()
  store.open({ ownerId: 'user-1', rules: { maxFiles: 10, maxFileSizeMB: 200 }, categoryOptions: [{ value: 'category-1', name: '部署', label: '部署' }], categoryId: 'category-1' })
  store.addFile(new File(['abcd'], 'a.txt'))
  store.addFile(new File(['efgh'], 'b.txt'))
  return store
}

describe('global media upload queue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    uploadMediaFile.mockReset()
    discardMediaUpload.mockReset().mockResolvedValue(null)
  })

  it('continues the same task after the modal closes and can reopen it while running', async () => {
    const store = setup()
    let finish
    uploadMediaFile.mockImplementationOnce((_file, _task, options) => {
      options.onPhase('uploading', '')
      options.onProgress(2)
      return new Promise((resolve) => { finish = resolve })
    }).mockResolvedValueOnce({ id: 'media-b' })
    const run = store.start()
    store.modalOpen = false
    expect(store.running).toBe(true)
    expect(store.hasHistory).toBe(true)
    expect(store.progress.loaded).toBe(2)
    store.open({ categoryId: 'other-category' })
    expect(store.categoryId).toBe('category-1')
    expect(store.modalOpen).toBe(true)
    finish({ id: 'media-a' })
    await run
    expect(store.successCount).toBe(2)
    expect(store.state).toBe('success')
    expect(store.progress.percent).toBe(100)
  })

  it('shows the complete category path while uploading with the leaf category identity', async () => {
    const store = useMediaUploadStore()
    store.open({
      ownerId: 'user-1',
      categoryOptions: [{ value: 'category-1', name: '截图', label: '项目甲 / 截图' }],
      categoryId: 'category-1'
    })
    store.addFile(new File(['data'], 'nested.txt'))
    uploadMediaFile.mockResolvedValueOnce({ id: 'media-nested' })

    await store.start()

    expect(store.categoryLabel).toBe('项目甲 / 截图')
    expect(uploadMediaFile.mock.calls[0][2]).toMatchObject({ category: '截图', categoryId: 'category-1' })
  })

  it('成功后从另一个同名文件夹开始新批次，旧回执清理不能影响新队列', async () => {
    const store = useMediaUploadStore()
    const folders = [
      { value: 'a', name: '截图', label: '项目甲 / 截图' },
      { value: 'b', name: '截图', label: '项目乙 / 截图' }
    ]
    store.open({ ownerId: 'user-1', categoryId: 'a', categoryOptions: folders })
    store.addFile(new File(['first'], 'a.txt'))
    const previousId = store.tasks[0].uploadId
    uploadMediaFile.mockResolvedValueOnce({ id: 'first' }).mockResolvedValueOnce({ id: 'second' })
    await store.start()
    store.modalOpen = false

    let finishCleanup
    discardMediaUpload.mockImplementationOnce(() => new Promise((resolve) => { finishCleanup = resolve }))
    store.open({ ownerId: 'user-1', categoryId: 'b', categoryOptions: folders, rules: { maxFiles: 3 } })
    expect(store.state).toBe('idle')
    expect(store.tasks).toHaveLength(0)
    expect(store.started).toBe(false)
    expect(store.hasHistory).toBe(false)
    expect(store.progress).toMatchObject({ loaded: 0, total: 0, percent: 0, speed: 0, remainingSeconds: 0 })
    expect(store.categoryLabel).toBe('项目乙 / 截图')
    expect(store.rules.maxFiles).toBe(3)
    expect(discardMediaUpload).toHaveBeenCalledWith(previousId)
    store.addFile(new File(['second'], 'b.txt'))
    finishCleanup()
    await store.start()
    expect(uploadMediaFile.mock.calls[1][2]).toMatchObject({ categoryId: 'b', category: '截图' })
    expect(store.tasks.map((task) => task.file.name)).toEqual(['b.txt'])
    expect(store.completedVersion).toBe(2)
  })

  it('成功后在原弹窗继续添加，清空明细并保留用户选中的目录', async () => {
    const store = setup()
    uploadMediaFile.mockResolvedValueOnce({ id: 'a' }).mockResolvedValueOnce({ id: 'b' })
    await store.start()
    await store.clear()
    expect(store.modalOpen).toBe(true)
    expect(store.categoryId).toBe('category-1')
    expect(store.categoryLabel).toBe('部署')
    expect(store.started).toBe(false)
    expect(store.tasks).toHaveLength(0)
  })

  it('keeps successful files and only retries the failed file', async () => {
    const store = setup()
    uploadMediaFile.mockResolvedValueOnce({ id: 'media-a' }).mockRejectedValueOnce(new Error('断网'))
    await store.start()
    expect(store.successCount).toBe(1)
    expect(store.failedCount).toBe(1)
    expect(store.state).toBe('error')
    const failedId = store.tasks[1].uploadId
    store.open({ categoryId: 'other-category' })
    expect(store.categoryId).toBe('category-1')
    uploadMediaFile.mockResolvedValueOnce({ id: 'media-b' })
    await store.start()
    expect(uploadMediaFile).toHaveBeenCalledTimes(3)
    expect(uploadMediaFile.mock.calls[2][1].uploadId).toBe(failedId)
    expect(store.successCount).toBe(2)
  })

  it('does not report 100% until server confirmation completes', async () => {
    const store = setup()
    store.tasks.splice(1)
    let finish
    uploadMediaFile.mockImplementationOnce((_file, _task, options) => {
      options.onProgress(4)
      options.onPhase('confirming', '正在确认入库')
      return new Promise((resolve) => { finish = resolve })
    })
    const run = store.start()
    expect(store.progress.percent).toBe(99)
    expect(store.statusText).toBe('确认中')
    finish({ id: 'media-a' })
    await run
    expect(store.progress.percent).toBe(100)
  })

  it('pauses without discarding confirmed data and cancels unfinished files explicitly', async () => {
    const store = setup()
    uploadMediaFile.mockImplementationOnce((_file, _task, options) => {
      options.onPhase('uploading', '')
      options.onProgress(2)
      return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('停止', 'AbortError'))))
    })
    const run = store.start()
    const id = store.tasks[0].uploadId
    store.pause()
    await run
    expect(store.state).toBe('paused')
    expect(store.tasks[0].loaded).toBe(2)
    store.open({ categoryId: 'other-category' })
    expect(store.categoryId).toBe('category-1')
    expect(discardMediaUpload).not.toHaveBeenCalled()
    await store.cancel()
    expect(discardMediaUpload).toHaveBeenCalledWith(id)
    expect(store.tasks).toEqual([])
    expect(store.state).toBe('idle')
    expect(store.modalOpen).toBe(false)
    expect(store.hasHistory).toBe(false)
    expect(store.categoryId).toBeUndefined()
  })

  it('部分成功后结束本批，下一次新建不会复用旧任务或旧目录', async () => {
    const store = setup()
    uploadMediaFile.mockResolvedValueOnce({ id: 'ok' }).mockRejectedValueOnce(new Error('图片损坏'))
    await store.start()
    expect(store.failedCount).toBe(1)
    await store.cancel()
    expect(store.hasHistory).toBe(false)
    expect(store.remainingCount).toBe(0)
    store.open({ categoryId: 'b', categoryOptions: [{ value: 'b', name: '新目录' }] })
    expect(store.addFile(new File(['new'], 'new.jpg'))).toBe(true)
    await store.start()
    expect(uploadMediaFile.mock.lastCall[2].categoryId).toBe('b')
    expect(uploadMediaFile).toHaveBeenCalledTimes(3)
  })

  it('stops and clears private task state when the user changes', async () => {
    const store = setup()
    const uploadIds = store.tasks.map((task) => task.uploadId)
    uploadMediaFile.mockImplementationOnce((_file, _task, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new DOMException('停止', 'AbortError')))
    }))
    store.start()
    await store.resetForUser({ accessToken: 'old-token' })
    expect(discardMediaUpload).toHaveBeenCalledTimes(uploadIds.length)
    uploadIds.forEach((uploadId) => expect(discardMediaUpload).toHaveBeenCalledWith(uploadId, { accessToken: 'old-token' }))
    expect(store.tasks).toHaveLength(0)
    expect(store.running).toBe(false)
    expect(store.modalOpen).toBe(false)
    expect(store.ownerId).toBe('')
  })
})
