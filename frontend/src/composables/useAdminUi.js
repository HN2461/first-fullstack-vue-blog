import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import { useConsoleTabsStore } from '@/stores/consoleTabs'
import { buildConsoleTabKey } from '@/utils/consoleTabs'

function toMessage(error, fallback) {
  return error?.message || fallback || '操作失败'
}

export function useAdminActions() {
  async function runAction(task, options = {}) {
    const {
      successMessage,
      errorMessage,
      onSuccess,
      onError
    } = options

    try {
      const result = await task()

      if (successMessage) {
        message.success(successMessage)
      }

      await onSuccess?.(result)
      return result
    } catch (error) {
      const text = toMessage(error, errorMessage)
      message.error(text)
      await onError?.(error)
      throw error
    }
  }

  function warn(text) {
    message.warning(text)
  }

  function confirmAction(options) {
    return new Promise((resolve, reject) => {
      Modal.confirm({
        okText: '确认',
        cancelText: '取消',
        centered: true,
        ...options,
        async onOk() {
          try {
            const result = await options.onOk?.()
            resolve(result)
          } catch (error) {
            reject(error)
            throw error
          }
        },
        onCancel() {
          options.onCancel?.()
          resolve(false)
        }
      })
    })
  }

  return {
    runAction,
    warn,
    confirmAction,
    toMessage
  }
}

function serializeSnapshot(snapshot) {
  return JSON.stringify(snapshot ?? null)
}

export function useUnsavedChanges(options) {
  const {
    getSnapshot,
    title = '离开当前页面？',
    content = '当前修改尚未保存，离开后将丢失本次编辑内容。',
    okText = '仍要离开',
    cancelText = '继续编辑',
    enabled = () => true
  } = options

  /** 兼容函数和 ref/computed 两种写法 */
  function resolveEnabled() {
    if (typeof enabled === 'function') {
      return enabled()
    }
    // 处理 ref / computed 等 Vue 响应式对象
    if (enabled && typeof enabled === 'object' && 'value' in enabled) {
      return enabled.value
    }
    return true
  }

  const baseline = ref('')
  const ready = ref(false)
  const route = useRoute()
  const router = useRouter()
  const tabsStore = useConsoleTabsStore()
  let trackedRoute = router.currentRoute.value
  let discardTarget

  const currentSnapshot = computed(() => serializeSnapshot(getSnapshot?.()))
  const isDirty = computed(() => ready.value && resolveEnabled() && currentSnapshot.value !== baseline.value)

  function markClean(snapshot = getSnapshot?.()) {
    baseline.value = serializeSnapshot(snapshot)
    ready.value = true
  }

  function pauseTracking() {
    ready.value = false
  }

  function handleBeforeUnload(event) {
    if (!isDirty.value) {
      return
    }

    event.preventDefault()
    event.returnValue = ''
  }

  onMounted(() => {
    window.addEventListener('beforeunload', handleBeforeUnload)
  })

  watch(isDirty, (dirty) => {
    // 当前路由会随其他标签变化。清理操作只影响最初登记了修改的标签。
    if (dirty) trackedRoute = router.currentRoute.value
    tabsStore.setDirty(trackedRoute, dirty)
  }, { immediate: true })

  // 等路由完成切换后再淘汰旧实例，确保返回标签时按“丢弃修改”重新加载。
  // 目标资源下载失败或被另一个守卫拦截时，原表单仍须保留离开保护。
  const stop = router.afterEach((to, from, failure) => {
    if (discardTarget !== to) return
    discardTarget = null
    if (!failure) tabsStore.invalidate(buildConsoleTabKey(from))
  })

  onUnmounted(() => {
    stop()
    window.removeEventListener('beforeunload', handleBeforeUnload)
    tabsStore.setDirty(trackedRoute, false)
  })

  onBeforeRouteLeave((to) => {
    if (!isDirty.value) {
      return true
    }

    // 缓存标签切换后组件仍保留在内存中，关闭或刷新标签时再统一确认是否丢弃修改。
    if (tabsStore.getByRoute(route)?.pageCacheEnabled) {
      return true
    }

    return new Promise((resolve) => {
      Modal.confirm({
        title,
        content,
        okText,
        cancelText,
        okType: 'default',
        centered: true,
        onOk() {
          discardTarget = to
          resolve(true)
        },
        onCancel() {
          resolve(false)
        }
      })
    })
  })

  return {
    isDirty,
    markClean,
    pauseTracking
  }
}
