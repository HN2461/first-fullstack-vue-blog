import { Setting } from '#modules/settings/models/Setting.js'
import { WEATHER_GALLERY_KEY } from '#modules/settings/constants/weatherGallery.js'
import { readHomeGalleryConfig } from '#modules/settings/services/setting.service.js'
import { getSiteIcons } from '#modules/settings/services/siteIcons.service.js'
import { getBuiltinCatalog } from './builtinCatalog.service.js'
import { resourceError } from '../constants/resourceScenes.js'
import { getMediaStatistics, listMedia } from './media.service.js'

const weatherNames = {
  sun: '晴天', partly: '多云', cloud: '阴天', fog: '雾霾', rain: '雨天', storm: '雷雨', snow: '雪天',
  dusk: '晨昏', night: '晴夜', 'night-cloud': '多云夜间', 'night-rain': '雨夜', 'night-snow': '雪夜'
}

// 状态表示站点规则，个人偏好及随机轮换不会决定文件是否受保护。
function describeUsage(row, home, weather, icons) {
  if (row.folder === 'site:logo') {
    if (icons.logoUrl === '/' + row.filename) return '站点标识'
    if (icons.faviconUrl === '/' + row.filename) return '标签图标'
    return row.key === 'site:pages' ? '默认回退' : '未启用'
  }
  const id = row.workId
  if (row.section === 'home') {
    if (home.mode === 'fixed' && home.fixedId === id) return '固定展示'
    if (home.mode === 'shuffle') {
      if (home.selectedIds.includes(id)) return '已加入轮播'
      if (home.schedules.some(slot => slot.selectedIds.includes(id))) return '按时段轮播'
    }
    return '未启用'
  }
  if (row.section === 'weather' && weather) {
    if (!id) return weather.playback?.mode === 'off' ||
      (row.key === 'effect:glimmer' && !weather.playback?.glimmer) ? '已停用' : '条件使用'
    const photo = weather.works?.find(item => item.id === id)
    if (photo?.imageMediaId) return '已替换'
    const mode = weather.playback?.mode
    if (!photo?.enabled || mode === 'off') return '已停用'
    if (mode === 'fixed' && weather.playback.fixedId === id) return '固定展示'
    if (mode === 'selected' && weather.playback.selectedIds.includes(id)) return '已加入轮播'
    return '条件使用'
  }
  return ['festival', 'user', 'weather'].includes(row.section) ? '条件使用' : '默认使用'
}

function descriptor(row, home, weather, icons) {
  // 清单内部存储键、服务器根目录、内联图形及站点配置均不能随列表发送。
  const { root, file, svg, server, ...safe } = row
  const groups = row.folder === 'weather:photo' && weather
    ? Object.keys(weather.groups || {}).filter(k => weather.groups[k].includes(row.workId)).map(k => weatherNames[k] || k)
    : []
  return { ...safe, groups, status: describeUsage(row, home, weather, icons) }
}

/**
 * 只在管理页明确请求时追加只读树，普通文件选择、统计、回收及上传目标沿用原有范围。
 * @param {Array} categories 按当前账号过滤后的分类。
 * @returns {Promise<Array>} 原分类及内置树，初次升级缺清单时保留原分类。
 * @throws {Error} 非清单错误继续上抛。
 */
export async function appendBuiltinFolders(categories) {
  try {
    return [...categories, ...(await getBuiltinCatalog()).folders]
  } catch (error) {
    if (error.code !== 'BUILTIN_MANIFEST_INVALID') throw error
    return categories
  }
}

async function filterBuiltins(options) {
  const { entries, folders } = await getBuiltinCatalog()
  const folder = options.categoryId
  if (folder && !folders.some(f => f.id === folder)) throw resourceError(404, 'BUILTIN_FOLDER_NOT_FOUND', '内置目录不存在')
  if (options.scene || options.lifecycleStatus || options.quick || options.tag || options.usageStatus || options.category) return []
  const [home, weather, icons] = await Promise.all([
    readHomeGalleryConfig(), Setting.findOne({ key: WEATHER_GALLERY_KEY }).select('value.works.id value.works.enabled value.works.imageMediaId value.groups value.playback').lean(),
    getSiteIcons()
  ])
  const query = String(options.keyword || '').trim().toLowerCase()
  return entries.filter(row => (!folder || row.categoryId === folder || row.categoryId.startsWith(folder + ':')) &&
    (!options.kind || row.kind === options.kind)).map(row => descriptor(row, home, weather?.value, icons))
    .filter(row => !query || [row.title, row.filename, row.categoryPath, row.id, row.credit, row.license, row.status,
      row.usageText, ...row.groups, ...(row.keywords || [])].join(' ').toLowerCase().includes(query))
}

/**
 * 管理页统一分页。上传按原时间顺序排在前面，内置按业务目录排列，跨来源边界时只补足当前页剩余位置。
 * @param {object} options 含后端认证账号、分组范围、目录、过滤和分页参数。
 * @param {boolean} statisticsOnly 只需各文件类型统计时跳过列表。
 * @returns {Promise<object>} 权限交集内的统计或分页，密码箱始终走独立范围。
 * @throws {Error} 未知目录或清单不完整时抛出，禁止回退到无关目录。
 */
export async function queryMediaCatalog(options, statisticsOnly = false) {
  const { builtinMode, categoryId, workspace } = options
  const builtins = /^builtin(?::|$)/.test(String(categoryId || ''))
  const regular = statisticsOnly ? getMediaStatistics : listMedia
  if (options.deleted === 'true' || options.scope === 'trash' || workspace === 'vault' || options.resourcePicker) {
    if (builtins) throw resourceError(400, 'BUILTIN_SCOPE_INVALID', '此范围不支持内置资源')
    return regular(options)
  }
  if (!builtins && builtinMode !== 'builtin' && (builtinMode !== 'combined' || categoryId || options.category)) return regular(options)
  const page = Math.max(1, Math.trunc(Number(options.page) || 1))
  const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(options.pageSize) || 20)))
  const only = builtins || builtinMode === 'builtin'
  const upload = { ...options, workspace: 'folders', page, pageSize }
  const source = only ? null : await regular(upload)
  if (!only && (options.usageStatus || options.scene || options.lifecycleStatus || options.quick || options.tag)) return source
  let rows
  try {
    rows = await filterBuiltins(options)
  } catch (error) {
    // 独立发布的短暂切换期仍允许用户搜索自己的上传文件。
    if (!only && error.code === 'BUILTIN_MANIFEST_INVALID') return source
    throw error
  }
  if (statisticsOnly) {
    const byFileClass = { image: 0, font: 0, video: 0, ...source?.byFileClass }
    for (const item of rows) byFileClass[item.fileClass] = (byFileClass[item.fileClass] || 0) + 1
    return { byFileClass, vaultRecordsPresent: false }
  }
  const filtered = options.fileClass ? rows.filter(r => r.fileClass === options.fileClass) : rows
  const offset = Math.max(0, (page - 1) * pageSize - (source?.total || 0))
  const items = source?.items || []
  return {
    items: [...items, ...filtered.slice(offset, offset + pageSize - items.length)],
    total: (source?.total || 0) + filtered.length, page, pageSize,
    ...(source?.statistics ? { statistics: source.statistics } : {})
  }
}
