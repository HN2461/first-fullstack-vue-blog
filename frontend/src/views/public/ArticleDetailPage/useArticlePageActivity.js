import { onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'

/**
 * 在阅读器真正离开当前文章时停用实例，防止失败的导航冻结仍在显示的正文。
 * @param {object} authStore 账号信息，决定同一路由是否按不同文章缓存
 * @param {Function} cachePosition 离开前读取当前阅读位置
 * @returns {import('vue').Ref<boolean>} 当前实例是否响应正文变化，失败或取消时维持原值
 */
export function useArticlePageActivity(authStore, cachePosition) {
  const router = useRouter()
  const active = ref(true)
  let leaving
  function remember(to) {
    cachePosition()
    leaving = to
  }

  onBeforeRouteLeave(remember)
  onBeforeRouteUpdate((to, from) => {
    if (from.path.startsWith('/console/') && authStore.user?.consoleTabsEnabled &&
      (to.params.slug !== from.params.slug || to.params.id !== from.params.id)) {
      remember(to)
    }
  })

  // keep-alive 实例离开当前路由后仍会收到全局 route 变化，成功确认后、watch 执行前冻结旧实例。
  const unsubscribe = router.afterEach((to, from, failure) => {
    if (leaving !== to) return
    leaving = null
    if (!failure) active.value = false
  })
  onUnmounted(unsubscribe)

  return active
}
