import { describe, expect, it, vi } from 'vitest'
import MediaPreview from './MediaPreviewModal.vue'

vi.mock('vue', async (actual) => ({ ...await actual(), useSSRContext: () => ({ modules: new Set() }) }))

describe('图片画质状态', () => {
  it('加载失败后保留压缩图，重试成功才显示高清，切图清空状态', () => {
    const page = MediaPreview.setup({ open: true, record: { id: 'image1', mimeType: 'image/jpeg', url: '/original.jpg' } }, { emit: vi.fn(), expose: vi.fn() })
    page.imageThumbnailLoaded.value = true
    expect(page.qualityHint.value).toContain('压缩')
    page.handleImageDoubleClick()
    expect(page.qualityHint.value).toContain('正在加载高清')
    page.handleImageError()
    expect(page.imageLoadError.value).toBe(false)
    expect(page.qualityHint.value).toContain('重试')
    page.loadHighQuality()
    page.handleImageLoad()
    expect(page.imageFullLoaded.value).toBe(true)
    page.resetPreview()
    expect(page.imageFullLoaded.value).toBe(false)
    expect(page.imageOriginalRequested.value).toBe(false)
  })
})
