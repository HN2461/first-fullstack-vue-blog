import { ref, shallowRef, watch } from 'vue'
import { message } from 'ant-design-vue'

/**
 * 用户点击分享后才加载管理弹窗及日期选择器，普通阅读不依赖后台表单。
 * @param {Function} currentId 当前允许分享的文章编号，离开、切文或权限失效时关闭旧弹窗
 * @returns {object} 弹窗组件、可见状态和打开方法，加载失败后允许再次点击
 */
export function useArticleShareModal(currentId) {
  const shareModal = shallowRef()
  const shareModalVisible = ref(false)
  let pending = false
  watch(currentId, () => { shareModalVisible.value = false })

  async function openShareModal() {
    const id = currentId()
    if (!id || pending) return
    pending = true
    try {
      if (!shareModal.value) {
        const module = await import('@/components/article-share/ArticleShareCreateModal.vue')
        shareModal.value = module.default
      }
      if (currentId() === id) shareModalVisible.value = true
    } catch {
      if (currentId() === id) message.error('分享窗口加载失败，请重试')
    } finally {
      pending = false
    }
  }

  return { shareModal, shareModalVisible, openShareModal }
}
