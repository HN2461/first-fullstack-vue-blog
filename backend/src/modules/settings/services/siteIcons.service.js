import { Media } from '#modules/media/models/Media.js'
import { siteIconQuery, resourceError } from '#modules/media/constants/resourceScenes.js'
import { saveResourceBindings, assertResourceBinding } from '#modules/media/services/resourceBinding.service.js'
import { withResourceLocks } from '#modules/media/services/resourceLock.service.js'
import { Setting } from '../models/Setting.js'
import { SITE_ICON_BINDING, SITE_ICON_FILES, SITE_ICON_KEY, siteIconMediaIds } from '../constants/siteIcons.js'
import { siteIconsValueSchema } from '../validators/siteIcons.validator.js'

const defaults = { logo: { builtin: 'pages' }, favicon: null, version: null }

async function readConfig(manage) {
  const record = await Setting.findOne({ key: SITE_ICON_KEY }).select('value revision').lean()
  if (!record) return defaults
  const result = siteIconsValueSchema.safeParse(record.value)
  if (result.success) return { ...result.data, version: record.revision ?? 0 }
  if (manage) throw resourceError(409, 'SITE_ICONS_INVALID', '站点图标配置异常，请核对后再编辑')
  return defaults
}

/**
 * 为公开资料与设置页解析站点标识。每次读取都按当前媒体状态核实可见性。
 * @param {boolean} manage 已通过超级管理员验证时可同时获取身份和编辑版本。
 * @returns {Promise<object>} 访客仅获取图标地址，未配置或资源不可用时回退内置图标。
 * @throws {Error} 读取失败或管理端配置损坏时拒绝。
 */
export async function getSiteIcons(manage = false) {
  const config = await readConfig(manage)
  const ids = siteIconMediaIds(config)
  const media = ids.length ? await Media.find({ _id: { $in: ids }, ...siteIconQuery() }).select('_id').lean() : []
  const available = new Set(media.map(file => String(file._id)))
  function resolve(icon, fallback) {
    if (icon?.builtin) return SITE_ICON_FILES[icon.builtin]
    if (!available.has(icon?.mediaId)) return fallback
    return '/api/resources/' + icon.mediaId + '/content'
  }
  const logoUrl = resolve(config.logo, SITE_ICON_FILES.pages)
  const faviconUrl = resolve(config.favicon, logoUrl)
  const urls = { logoUrl, faviconUrl }
  return manage ? { ...config, ...urls, missing: ids.some(id => !available.has(id)) } : urls
}

/**
 * 一次保存两种图标，跟随模式只保留网站图标的引用。
 * @param {object} input 严格校验后的站点标识、可为空的标签图标和读取时的版本。
 * @param {object} actor 已认证的超级管理员。
 * @returns {Promise<object>} 最新版本及已生效的图标地址。
 * @throws {Error} 旧版本、已删除、私人或他人的待绑定素材不能保存。
 */
export async function updateSiteIcons(input, actor) {
  // 在登记保守引用前拒绝过期窗口，避免被拒绝的草稿占用新文件。
  return withResourceLocks(['setting:' + SITE_ICON_KEY], async () => {
    const current = await readConfig(true)
    const conflict = () => resourceError(409, 'SITE_ICONS_CONFLICT', '其他页面已更换站点图标，请重新读取后再保存')
    if (current.version !== input.version) throw conflict()
    const { version, ...value } = input
    await saveResourceBindings({
      ...SITE_ICON_BINDING,
      ownerId: actor._id,
      mediaIds: siteIconMediaIds(input),
      validate: async media => {
        const ownUpload = media.scene === 'site-icon' && String(media.uploader) === String(actor._id)
        if (!await Media.exists({ _id: media._id, ...siteIconQuery(ownUpload) })) {
          throw resourceError(403, 'SITE_ICON_UNAVAILABLE', '请选择可复用的公开图标图片')
        }
        assertResourceBinding(media, { ownerId: actor._id, allowPublicReuse: true })
      }
    }, async () => {
      try {
        const result = await Setting.updateOne(
          { key: SITE_ICON_KEY, ...(version === null ? { _id: { $exists: false } } : { revision: version }) },
          { $set: { value, group: 'site', updatedBy: actor._id }, $inc: { revision: 1 } },
          { upsert: version === null }
        )
        if (!result.matchedCount && !result.upsertedCount) throw conflict()
      } catch (error) {
        if (error.code === 11000) throw conflict()
        throw error
      }
    })
    return getSiteIcons(true)
  })
}
