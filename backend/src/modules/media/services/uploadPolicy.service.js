import { getResourceScene } from '../constants/resourceScenes.js'
import { normalizeAllowedMediaExtensions } from '../constants/mediaUpload.constants.js'
import { getSettings } from '#modules/settings/services/setting.service.js'

const MB = 1024 * 1024
const mediaScenes = new Set(['admin-library', 'home-gallery-image', 'weather-gallery-image', 'site-icon'])

/**
 * 计算维护面板、统一上传和分片上传共用的限制。业务上限和全局上限均只能收紧。
 * @param {string} scene 后端登记的场景编码
 * @param {object} settings 站点设置
 * @returns {object} 包含生效上限、预设上限、个人场景配置和适用的扩展名策略
 * @throws {Error} 未登记场景拒绝处理，空配置沿用场景原有上限。
 */
export function resolveUploadPolicy(scene, settings) {
  const rule = getResourceScene(scene)
  const managed = scene.startsWith('article-') || mediaScenes.has(scene)
  const library = scene === 'admin-library'
  const limit = !library && settings.mediaSceneLimits?.[scene]
  const configuredMB = Number.isInteger(limit) && limit > 0 ? limit : null
  const globalMB = managed ? Number(settings.mediaMaxFileSizeMB) || 20 : null
  const maxBytes = Math.min(rule.maxBytes, (globalMB || Infinity) * MB, (configuredMB || Infinity) * MB)
  return {
    ...rule,
    maxBytes, globalMB, configuredMB, originalMB: rule.maxBytes / MB,
    maxFiles: library ? Math.min(rule.maxFiles, Number(settings.mediaMaxFilesPerUpload) || 5) : rule.maxFiles,
    allowedExtensions: managed ? normalizeAllowedMediaExtensions(settings.mediaAllowedExtensions) : null
  }
}

/**
 * 读取素材库上传限制，供旧上传入口、分片及配置页面共用。
 * @returns {Promise<object>} 数量、容量、扩展名和已配置的重试次数。读取失败时拒绝。
 */
export async function getMediaUploadRules() {
  const settings = await getSettings()
  const { maxFiles, maxBytes, allowedExtensions } = resolveUploadPolicy('admin-library', settings)
  return {
    maxFiles, maxFileSizeMB: maxBytes / MB, allowedExtensions,
    ...(settings.mediaRetryCount == null ? {} : { retries: settings.mediaRetryCount })
  }
}
