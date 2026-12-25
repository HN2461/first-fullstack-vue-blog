/**
 * 控制台统一处理菜单和工作区跳转。路由异常由全局 onError 提示，调用方仍需接住拒绝。
 * @param {object} router 当前路由器
 * @param {string|object} target 已解析的站内目标
 * @returns {Promise<boolean>} 导航成功才为 true，取消和加载失败时保留当前标签和内容
 */
export async function navigateMenu(router, target) {
  try {
    return !(await router.push(target))
  } catch {
    return false
  }
}

/**
 * 按后台配置的打开方式进入菜单。
 * @param {object} router 当前路由器
 * @param {object} menu 后台可见菜单
 * @param {string} fallbackPath 已匹配的候选地址
 * @returns {Promise<boolean>|undefined} 当前页导航返回结果，无地址或另开窗口时不切换当前路由
 */
export function openMenuRoute(router, menu, fallbackPath = '') {
  const targetPath = menu?.routePath || fallbackPath || ''
  if (!targetPath) return

  if (menu?.openMode === 'blank') {
    window.open(targetPath, '_blank', 'noopener')
    return
  }

  return navigateMenu(router, targetPath)
}
