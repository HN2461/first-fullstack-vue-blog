import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useMediaUploadStore } from '@/stores/mediaUpload'
import MediaUploadModal from './MediaUploadModal.vue'

vi.mock('vue', async (actual) => ({ ...await actual(), useSSRContext: () => ({ modules: new Set() }) }))
vi.mock('@/services/mediaUpload', () => ({
  createUploadId: () => crypto.randomUUID(),
  uploadMediaFile: vi.fn(),
  discardMediaUpload: vi.fn(),
  isUploadCancelled: () => false
}))

const photo = (name) => new File([name], name, { type: 'image/jpeg', lastModified: 1 })
let modal, store

beforeEach(() => {
  setActivePinia(createPinia())
  store = useMediaUploadStore()
  store.open({
    ownerId: 'owner', categoryId: 'album', categoryOptions: [{ value: 'album', name: '相册' }],
    rules: { maxFiles: 20, maxFileSizeMB: 1, allowedExtensions: ['.jpg', '.png', '.txt'] }
  })
  modal = MediaUploadModal.setup({}, { expose: vi.fn() })
})

describe('媒体资产多选清单', () => {
  it('一次选择多张后允许分次追加，取消不影响已有清单，移除后可重新选择同一张', async () => {
    const first = photo('first.jpg')
    const input = { files: [first, photo('second.jpg'), photo('third.jpg')], value: 'selection' }
    modal.handleSelection({ target: input })
    expect(input.value).toBe('')
    modal.handleSelection({ target: { files: [] } })
    modal.handleSelection({ target: { files: [photo('fourth.jpg')] } })
    expect(store.tasks).toHaveLength(4)
    await store.removeFile(store.tasks[0].id)
    modal.handleSelection({ target: { files: [first] } })
    expect(store.tasks.map((task) => task.file.name)).toEqual(['second.jpg', 'third.jpg', 'fourth.jpg', 'first.jpg'])
    expect(store.started).toBe(false)
  })

  it('混合拖放时保留格式、重复和大小提示，后面的合法文件仍会加入', () => {
    modal.handleDrop({ dataTransfer: { files: [
      photo('phone.HEIC'), photo('one.jpg'), photo('one.jpg'),
      new File([new Uint8Array(1024 ** 2 + 1)], 'too-large.jpg'), new File(['ok'], 'note.txt')
    ] } })
    expect(store.tasks.map((task) => task.file.name)).toEqual(['one.jpg', 'note.txt'])
    expect(store.errorMessage).toContain('跳过 3 个文件')
    expect(store.errorMessage).toContain('请转为 JPG')
    expect(store.errorMessage).toContain('已在清单中')
    expect(store.errorMessage).toContain('超过 1 MB')
  })

  it('按本批累计数量限制，移除后释放名额，禁用图片时收起相册入口', async () => {
    expect(modal.allowPhotos.value).toBe(true)
    modal.addSelection(Array.from({ length: 22 }, (_, index) => photo(index + '.jpg')))
    expect(store.tasks).toHaveLength(20)
    expect(modal.selectionFull.value).toBe(true)
    expect(store.errorMessage).toContain('跳过 2 个文件')
    await store.removeFile(store.tasks[0].id)
    expect(modal.selectionFull.value).toBe(false)
    modal.addSelection([photo('more.jpg')])
    expect(store.tasks.at(-1).file.name).toBe('more.jpg')
    expect(store.errorMessage).toBe('')
    store.rules.allowedExtensions = ['.txt']
    expect(modal.allowPhotos.value).toBe(false)
  })
})
