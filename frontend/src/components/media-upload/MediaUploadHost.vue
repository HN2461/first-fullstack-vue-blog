<template>
  <MediaUploadModal v-if="authStore.isLoggedIn" />
</template>

<script setup>
import { defineAsyncComponent, watch } from 'vue'
import { notification } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { useMediaUploadStore } from '@/stores/mediaUpload'

const MediaUploadModal = defineAsyncComponent(() => import('@/views/admin/AdminMedia/MediaUploadModal.vue'))
const authStore = useAuthStore()
const store = useMediaUploadStore()
const resultKey = 'media-upload-result'

watch(() => [authStore.user?.id || '', authStore.token || ''], ([id], [previousId, previousToken] = []) => {
  if (store.ownerId && store.ownerId !== id) {
    notification.close(resultKey)
    // 账号状态清空后 token 也会同步移除，使用本次变更前的 token 确保退出登录时仍能删除服务器临时会话。
    store.resetForUser({ accessToken: previousToken || '' })
  }
})

watch(
  [() => store.state, () => store.modalOpen, () => store.clearing],
  ([state, open, clearing], [previous]) => {
    if (!store.ownerId || store.ownerId !== authStore.user?.id) return
    if ((state === 'error' && open) || (state === 'idle' && open) || state === 'active' || (previous === 'error' && state !== 'error')) {
      notification.close(resultKey)
    }
    if (state === 'success') {
      // 通知只报告本批结果。后台完成或用户看完清单后，释放文件引用，避免从旧通知重开旧目录。
      if (previous === 'active') {
        notification.success({
          key: resultKey,
          message: '资源上传完成',
          description: `${store.successCount} 个文件已上传到「${store.categoryLabel}」`,
          duration: 3
        })
      }
      if (!clearing) store.finish()
    } else if (state === 'error' && previous === 'active' && !open && !clearing) {
      const firstId = store.tasks[0]?.id
      notification.warning({
        key: resultKey,
        message: store.statusText,
        description: `已完成 ${store.successCount} 个，${store.remainingCount} 个未完成。点击查看并重试。`,
        onClick: () => {
          if (store.state === 'error' && store.tasks[0]?.id === firstId && store.ownerId === authStore.user?.id) store.open()
        },
        duration: 0
      })
    }
  }
)

// 页面内路由切换不受影响；关闭或刷新标签页会失去浏览器里的源文件引用。
watch(() => store.running, (running, _previous, onCleanup) => {
  if (!running) return
  const warnBeforeUnload = (event) => {
    event.preventDefault()
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', warnBeforeUnload)
  onCleanup(() => window.removeEventListener('beforeunload', warnBeforeUnload))
})
</script>
