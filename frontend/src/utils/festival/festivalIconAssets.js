import { FESTIVAL_SUBJECT_ICONS } from './festivalSubjects.js'

// 仅内联随构建发布的可信本地 SVG；API 和个人日期只能选择图标，不能注入 SVG 内容。
const sources = import.meta.glob('../../assets/festival-icons/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default'
})
const assets = Object.fromEntries(Object.entries(sources).map(([path, svg]) => [path.split('/').at(-1).replace('.svg', ''), svg]))

export { FESTIVAL_SUBJECT_ICONS } from './festivalSubjects.js'

/**
 * 为节日展示解析可信本地图案，供列表、倒计时和庆祝弹层共用。
 * @param {string} icon 原有 Emoji 图标，作为民俗日或自定义日期的主题兜底。
 * @param {object|null} festival 节日名称、类型及个人/自定义标记。
 * @returns {string} 随构建内联的 SVG；未知、空值或非法图标返回日历，不发起远程请求。
 */
export function getFestivalIconSvg(icon = '', festival = null) {
  const type = festival?.type
  // 个人生日可能包含“国庆”等文字，不能据此覆盖用户所选的图案。
  const custom = festival?.isPersonal || festival?.isCustom || ['personal', 'birthday', 'project', 'system-broadcast'].includes(type)
  const name = String(festival?.name || '').trim().replace(/（补班）$/, '')
  const subject = custom ? null : FESTIVAL_SUBJECT_ICONS[name]
  const codepoints = [...String(icon || '')]
    .map(character => character.codePointAt(0).toString(16))
    .filter(codepoint => codepoint !== 'fe0f')
    .join('-')
  return assets[subject] || assets[codepoints] || assets['1f4c5']
}
