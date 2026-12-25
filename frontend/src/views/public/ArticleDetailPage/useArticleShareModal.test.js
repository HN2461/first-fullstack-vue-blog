import { effectScope, nextTick, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import { useArticleShareModal } from './useArticleShareModal'

vi.mock('@/components/article-share/ArticleShareCreateModal.vue', () => ({ default: { name: 'ShareModal' } }))

it('阅读时不加载分享表单，切文或失去权限后不会给其他文章打开弹窗', async () => {
  const scope = effectScope()
  const id = ref('one')
  const modal = scope.run(() => useArticleShareModal(() => id.value))
  try {
    expect(modal.shareModal.value).toBeUndefined()
    const first = modal.openShareModal()
    id.value = 'two'
    await first
    expect(modal.shareModalVisible.value).toBe(false)
    await modal.openShareModal()
    expect(modal.shareModalVisible.value).toBe(true)
    expect(modal.shareModal.value.name).toBe('ShareModal')
    id.value = ''
    await nextTick()
    await modal.openShareModal()
    expect(modal.shareModalVisible.value).toBe(false)
  } finally {
    scope.stop()
  }
})
