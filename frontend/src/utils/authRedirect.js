/** 认证页间传递站内目标，保留文章查询和章节，缺失或外部地址时回到控制台。 */
export function getReturnPath(value) {
  if (typeof value !== 'string' || !/^\/(?!\/)/.test(value) || /[\\\u0000-\u001f]/.test(value)) return '/console'
  return value
}

/**
 * 站点关闭注册时回到登录页。
 * @param {unknown} redirect 注册链接附带的原业务位置
 * @returns {object} 替换当前历史记录的登录目标，缺少原地址时不追加回跳参数
 */
export function registrationClosedTarget(redirect) {
  return { name: 'Login', query: redirect ? { redirect: getReturnPath(redirect) } : {}, replace: true }
}

export function getAuthExpiredRedirect(route) {
  if (!route || route.path === '/login') return null
  if (!route.meta?.requiresAuth) return null

  return {
    name: 'Login',
    query: { redirect: route.fullPath }
  }
}
