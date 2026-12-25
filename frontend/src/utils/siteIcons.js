export const siteLogoKey = Symbol('siteLogo')
export const builtinIcons = { pages: '/site-pages.png', book: '/favicon.svg' }

/**
 * 限定公开缓存中的图标来源，过期配置或不可识别的地址回退到蓝色书页。
 * @param {string} url 公开站点资料中的图片地址。
 * @returns {string} 站内只读内置资源或统一文件读取地址，缺省值不抛错。
 */
export function siteIconUrl(url) {
  if (typeof url !== 'string') return builtinIcons.pages
  return Object.values(builtinIcons).includes(url) || /^\/api\/resources\/[a-f\d]{24}\/content$/.test(url)
    ? url : builtinIcons.pages
}

/**
 * 同步浏览器标签页图标。图片身份一旦变化就切换资源地址，旧请求失败不覆盖新图标。
 * @param {string} url 服务端公开的标签图标地址。
 * @returns {void} 无标签节点时跳过，图片失效时恢复内置图标。
 */
export function updateFavicon(url) {
  const link = document.querySelector('link[rel="icon"]')
  const next = siteIconUrl(url)
  if (!link || link.getAttribute('href') === next) return
  link.setAttribute('href', next)
  if (next === builtinIcons.pages) return
  const preview = new Image()
  preview.onerror = () => {
    if (link.getAttribute('href') === next) link.setAttribute('href', builtinIcons.pages)
  }
  preview.src = next
}
