export const SITE_ICON_KEY = 'siteIcons'
export const SITE_ICON_BINDING = { targetType: 'site-icon', targetId: SITE_ICON_KEY, field: 'icons' }
export const SITE_ICON_FILES = Object.freeze({ pages: '/site-pages.png', book: '/favicon.svg' })

/**
 * 网站和标签页可以同时引用同一张图。只在最后一个用途移除后解除绑定。
 * @param {object} value 已保存的站点图标设置，未配置或跟随网站时可缺字段。
 * @returns {string[]} 排重后的资源编号，内置图标不参与文件引用，无编号时返回空数组。
 */
export function siteIconMediaIds(value) {
  return [...new Set([value?.logo?.mediaId, value?.favicon?.mediaId].filter(Boolean))]
}
