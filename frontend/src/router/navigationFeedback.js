import { shallowRef } from 'vue'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { getReturnPath } from '@/utils/authRedirect'

export const navigationNotice = shallowRef(null)

// 仅识别浏览器模块加载及 Vite 的 CSS 预加载错误。业务代码执行异常同样可能触发 preloadError。
const resourceError = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css for|failed to load module script|loading (?:css )?chunk .+ failed/i

/**
 * 仅在模块加载失败后比较当前入口与网站最新入口，正常跳转不额外发请求。
 * @param {AbortSignal} signal 用户已切换页面或关闭提示时取消探测
 * @returns {Promise<boolean>} 仅确认入口地址变更时返回 true，离线、超时或异常响应均按未知处理
 */
export async function hasNewEntry(signal) {
  const selector = 'script[type="module"][src]'
  const current = document.querySelector(selector)?.getAttribute('src')
  if (!current || !current.startsWith('/assets/')) return false

  try {
    const response = await fetch('/', { cache: 'no-store', signal, redirect: 'error' })
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return false
    const html = new DOMParser().parseFromString(await response.text(), 'text/html')
    const latest = html.querySelector(selector)?.getAttribute('src')
    return Boolean(latest?.startsWith('/assets/') && latest !== current)
  } catch {
    return false
  }
}

/**
 * 给已通过离开守卫的导航提供等待、失败和版本变化反馈。
 * @param {object} router 应用路由实例，首次导航前注册
 * @param {object} notice 反馈状态，测试中可为每个路由实例独立提供
 * @param {Function} checkEntry 按需核对入口的函数
 * @returns {Function} 释放钩子和计时器。重复、取消、权限跳转和迟到的失败不会要求刷新
 */
export function installNavigationFeedback(router, notice = navigationNotice, checkEntry = hasNewEntry) {
  let active
  let delay
  let slow
  let probe

  function clear() {
    clearTimeout(delay)
    clearTimeout(slow)
    probe?.abort()
    probe = null
    active = null
    notice.value = null
  }

  const before = router.beforeEach(to => {
    clear()
    active = to
    const target = { path: getReturnPath(to.fullPath), title: to.meta.title || '页面' }
    delay = setTimeout(() => {
      notice.value = { ...target, status: 'loading' }
    }, 300)
    slow = setTimeout(() => {
      // 收起等待提示不取消导航。最终失败时仍需给出恢复入口。
      notice.value = { ...target, status: 'slow', dismiss: () => { notice.value = null } }
    }, 10000)
  })

  const after = router.afterEach((to, from, failure) => {
    // 点击当前页也会取消在途导航，但不会再进入 beforeEach。
    if (to === active || !failure || isNavigationFailure(failure, NavigationFailureType.duplicated)) clear()
  })

  const onError = router.onError((error, to) => {
    const failedResource = resourceError.test(error?.message || '')
    if (!failedResource) console.error('路由执行异常', error)
    // 使用路由对象身份。快速连续点击同一目标时，路径和参数都可能相同。
    if (to !== active) return
    clear()
    const offline = navigator.onLine === false
    const failure = {
      title: to.meta.title || '页面',
      path: getReturnPath(to.fullPath),
      status: failedResource ? (offline ? 'offline' : 'failed') : 'exception',
      dismiss: clear
    }
    notice.value = failure
    if (!failedResource || offline) return

    const controller = new AbortController()
    probe = controller
    const timeout = setTimeout(() => controller.abort(), 4000)
    checkEntry(controller.signal).then(changed => {
      if (changed && !controller.signal.aborted && notice.value === failure) {
        notice.value = { ...failure, status: 'updated' }
      }
    }).finally(() => clearTimeout(timeout))
  })

  return () => {
    clear()
    before()
    after()
    onError()
  }
}
