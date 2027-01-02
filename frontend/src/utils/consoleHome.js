import { getReturnPath } from './authRedirect'

/**
 * 从当前账号的可见菜单中选取可直接打开的控制台页面。菜单标题可重名，选项展示完整层级。
 * @param {object} auth 当前账号及后端菜单权限
 * @param {object} router 控制台路由器
 * @param {string} [menuId] 已选菜单编号，传入时只解析这一项
 * @returns {Array<object>} 首页候选项，缺少上级、参数路由、未实现或已隐藏的菜单不列入
 */
export function consoleHomeOptions(auth, router, menuId = '') {
  const options = []
  function visit(menus, parentId, parents) {
    for (const menu of menus || []) {
      if (menu.hidden || menu.enabled === false || (menu.parentId || null) !== parentId) continue
      const path = menu.routePath
      const labels = [...parents, menu.name]
      if ((!menuId || menu.id === menuId) && /^\/console(?:\/[a-zA-Z0-9_-]+)*$/.test(path) && auth.canAccessPath(path)) {
        const target = router.resolve(path)
        if (target.name && !['NotFound', 'ConsoleUnavailable'].includes(target.name) &&
          !Object.keys(target.params).length && !target.matched.some(record => record.redirect)) {
          options.push({ label: labels.join(' / '), value: menu.id, path })
        }
      }
      visit(menu.children, menu.id, labels)
    }
  }
  visit(auth.rootMenus, null, [])
  return options
}

/**
 * 登录和品牌入口使用同一个首页。只按最新授权菜单解析偏好，不把个人选择作为授权。
 * @param {object} auth 当前账号
 * @param {object} router 控制台路由器
 * @returns {string} 个人首页路径，未设置或权限已变化时沿用原有角色首页
 */
export function resolveConsoleHome(auth, router) {
  const id = auth.user?.consoleHomeMenuId
  const preferred = id && consoleHomeOptions(auth, router, id)[0]
  if (preferred) return preferred.path
  if (auth.canAccessPath('/console')) return '/console'
  const options = consoleHomeOptions(auth, router)
  return options.find(item => item.path === '/console/workbench')?.path ||
    (auth.canAccessPath('/console/articles') ? '/console/articles' : options[0]?.path || '/console/articles')
}

/**
 * 登录和注册优先回到原业务地址，保留筛选条件、分页和文章锚点。
 * @param {unknown} redirect 登录前的站内目标，可缺省
 * @param {object} auth 已登录账号与权限
 * @param {object} router 控制台路由器
 * @returns {string} 业务地址，未指定、指向认证页自身或通用工作台入口时返回个人首页
 */
export function afterAuthPath(redirect, auth, router) {
  const target = getReturnPath(redirect)
  if (target === '/console' || /^\/(?:login|register)\/?(?:[?#]|$)/i.test(target)) {
    return resolveConsoleHome(auth, router)
  }
  return target
}

/**
 * 按站点配置解析品牌按钮目的地。
 * @param {string} target 目的地类型
 * @param {object} auth 已登录账号与权限
 * @param {object} router 控制台路由器
 * @returns {string} 门户、文章列表或个人首页，未知配置和不可访问的指定菜单回到个人首页
 */
export function brandTargetPath(target, auth, router) {
  if (target === 'portal') return '/'
  if (target === 'articles' && consoleHomeOptions(auth, router).some(menu => menu.path === '/console/articles')) {
    return '/console/articles'
  }
  return resolveConsoleHome(auth, router)
}
