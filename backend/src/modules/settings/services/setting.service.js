import { Setting } from '#modules/settings/models/Setting.js'
import { WEATHER_GALLERY_KEY } from '../constants/weatherGallery.js'
import { DEFAULT_SITE_ENTRANCE_EFFECT } from '#modules/settings/constants/siteEntranceEffects.js'
import { defaultHomeGallery, HOME_GALLERY_KEY } from '#modules/settings/constants/homeGallery.js'
import { homeGallerySchema } from '#modules/settings/validators/homeGallery.validator.js'
import { DEFAULT_MEDIA_ALLOWED_EXTENSIONS } from '#modules/media/constants/mediaUpload.constants.js'
import { portalDisplaySchema } from '../validators/portalDisplay.validator.js'
import { DEFAULT_PORTAL_DISPLAY } from '../constants/portalDisplay.js'
import { getSiteIcons } from './siteIcons.service.js'

export const SITE_DEFAULTS = {
  portalDisplay: DEFAULT_PORTAL_DISPLAY,
  registrationEnabled: true,
  registrationRoleRequestEnabled: true,
  brandClickTarget: 'home',
  commentReviewMode: 'links',
  brandName: 'Haonan Station',
  icpRegistration: '皖ICP备2026019318号-1',
  policeRegistration: '皖公网安备34122202000573号',
  siteTitle: '浩南驿站',
  siteDescription: '这里是我的个人数字空间。我在这里写技术笔记，整理资料，记录工作与生活，也把有用的经验分享给你。',
  authorName: '浩南',
  commentEnabled: true,
  defaultTheme: 'light',
  systemVersion: 'v1.0.0',
  accountRecovery: {
    enabled: true,
    instructions: '请通过下方联系方式与管理员核验身份，核验通过后管理员会发送一次性密码重置链接。',
    contactHours: '',
    qq: { enabled: false, account: '', allowLaunch: true, qrCode: { mediaId: '', url: '', name: '' } },
    wechat: { enabled: false, account: '', qrCode: { mediaId: '', url: '', name: '' } },
    email: { enabled: false, address: '' }
  },
  siteEntranceEffect: { ...DEFAULT_SITE_ENTRANCE_EFFECT }
}

const DEFAULT_SETTINGS = {
  ...SITE_DEFAULTS,
  mediaMaxFilesPerUpload: 5,
  mediaMaxFileSizeMB: 20,
  mediaAllowedExtensions: [...DEFAULT_MEDIA_ALLOWED_EXTENSIONS]
}

/**
 * 从完整配置中选取站点表单负责的字段，避免把媒体维护的策略带回旧页面。
 * @param {object} settings 站点及其他业务配置
 * @returns {object} 只包含站点字段，缺失项使用默认值。未知键不会被透传。
 */
export function siteSettingsOnly(settings) {
  return {
    ...Object.fromEntries(Object.keys(SITE_DEFAULTS).map(key => [key, settings[key] ?? SITE_DEFAULTS[key]])),
    settingVersions: settings.settingVersions
  }
}

export async function getSettings() {
  const settings = await Setting.find({ key: { $nin: [HOME_GALLERY_KEY, WEATHER_GALLERY_KEY, 'siteIcons'] } })
  const revisions = new Map(settings.map(item => [item.key, item.revision || 0]))
  return {
    ...DEFAULT_SETTINGS,
    ...Object.fromEntries(settings.map((item) => [item.key, item.value])),
    settingVersions: Object.fromEntries(Object.keys(SITE_DEFAULTS).map(key => [key, revisions.get(key) ?? null]))
  }
}

/**
 * 读取后台与访客共用的首页配置，未配置时可以直接展示随版本发布的作品。
 * @returns {Promise<object>} 已校验的站点配置，缺失或损坏时使用默认轮播。
 * @throws {Error} 数据库读取失败时交由调用方处理。
 */
export async function readHomeGalleryConfig() {
  const setting = await Setting.findOne({ key: HOME_GALLERY_KEY }).select('value').lean()
  if (!setting) return defaultHomeGallery()
  const result = homeGallerySchema.safeParse(setting.value)
  return result.success ? result.data : defaultHomeGallery()
}

function staleSetting() {
  return Object.assign(new Error('设置已在其他窗口更新，请保留当前输入并重新核对后保存'), {
    statusCode: 409, code: 'SETTING_CONFLICT'
  })
}

/**
 * 按字段更新站点或媒体设置。旧接口未传版本时仍接受原有载荷。
 * @param {object} input 通过对应校验的变更字段，复合配置按完整对象保存
 * @param {object} user 当前操作人
 * @param {object} [versions] 变化字段的读取版本，null 表示尚未创建
 * @returns {Promise<object>} 保存后的配置及新版本
 * @throws {Error} 版本过期返回 409，专用字段或不完整的版本信息返回 400。
 */
export async function updateSettings(input, user, versions) {
  // 单机运行时让多字段保存串行完成。数据库的逐项版本条件仍负责跨进程冲突。
  const result = writeQueue.then(() => saveSettings(input, user, versions))
  writeQueue = result.catch(() => {})
  return result
}

let writeQueue = Promise.resolve()

async function saveSettings(input, user, versions) {
  // 从服务边界阻止内部调用误过专用校验和资源绑定。
  if ([HOME_GALLERY_KEY, WEATHER_GALLERY_KEY, 'siteIcons'].some(key => Object.hasOwn(input, key))) {
    throw Object.assign(new Error('请通过对应的图库设置接口保存'), { statusCode: 400, code: 'SETTING_KEY_RESERVED' })
  }
  const entries = Object.entries(input)

  if (versions !== undefined) {
    if (!versions || typeof versions !== 'object' || Array.isArray(versions) ||
      entries.some(([key]) => !Object.hasOwn(versions, key) || !Object.hasOwn(SITE_DEFAULTS, key))) {
      throw Object.assign(new Error('设置版本不完整，请刷新后重试'), { statusCode: 400, code: 'SETTING_VERSION_INVALID' })
    }
    // 先核对本组全部字段，再对每次写入做条件检查，避免旧窗口覆盖新配置。
    const { settingVersions } = await getSettings()
    if (entries.some(([key]) => versions[key] !== settingVersions[key])) throw staleSetting()
  }

  for (const [key, value] of entries) {
    const filter = { key }
    const revision = versions?.[key]
    if (revision === null) filter._id = { $exists: false }
    else if (revision === 0) filter.$or = [{ revision: 0 }, { revision: { $exists: false } }]
    else if (revision !== undefined) filter.revision = revision
    try {
      const saved = await Setting.findOneAndUpdate(filter, {
        $set: { value, group: key.startsWith('media') ? 'media' : 'site', updatedBy: user._id },
        $inc: { revision: 1 }
      }, { upsert: revision == null, returnDocument: 'after' })
      if (!saved) throw staleSetting()
    } catch (error) {
      if (error.code === 11000 && versions) throw staleSetting()
      throw error
    }
  }

  return getSettings()
}

export async function getPublicSiteProfile() {
  const [settings, gallery, siteIcons] = await Promise.all([
    getSettings(),
    readHomeGalleryConfig(),
    getSiteIcons()
  ])
  const display = portalDisplaySchema.safeParse(settings.portalDisplay)
  const portalDisplay = display.success ? display.data : DEFAULT_PORTAL_DISPLAY
  const accountRecovery = settings.accountRecovery || DEFAULT_SETTINGS.accountRecovery
  const recoveryEnabled = accountRecovery.enabled !== false
  const qqEnabled = recoveryEnabled && accountRecovery.qq?.enabled === true && !!accountRecovery.qq?.account
  const wechatEnabled = recoveryEnabled && accountRecovery.wechat?.enabled === true && !!accountRecovery.wechat?.account
  const emailEnabled = recoveryEnabled && accountRecovery.email?.enabled === true && !!accountRecovery.email?.address
  const hasRecoveryContact = qqEnabled || wechatEnabled || emailEnabled

  return {
    siteIcons,
    portalDisplay: portalDisplay.showFeatures ? portalDisplay : { ...portalDisplay, features: [] },
    registrationEnabled: settings.registrationEnabled,
    registrationRoleRequestEnabled: settings.registrationRoleRequestEnabled,
    brandClickTarget: settings.brandClickTarget,
    brandName: settings.brandName,
    icpRegistration: settings.icpRegistration,
    policeRegistration: settings.policeRegistration,
    siteTitle: settings.siteTitle,
    homeGalleryEnabled: gallery.mode !== 'classic',
    siteDescription: settings.siteDescription,
    authorName: settings.authorName,
    commentEnabled: settings.commentEnabled,
    defaultTheme: settings.defaultTheme,
    systemVersion: settings.systemVersion,
    siteEntranceEffect: settings.siteEntranceEffect,
    accountRecovery: {
      enabled: recoveryEnabled,
      instructions: hasRecoveryContact ? String(accountRecovery.instructions || '') : '',
      contactHours: hasRecoveryContact ? String(accountRecovery.contactHours || '') : '',
      qq: {
        enabled: qqEnabled,
        account: qqEnabled ? String(accountRecovery.qq?.account || '') : '',
        allowLaunch: accountRecovery.qq?.allowLaunch !== false,
        qrCodeUrl: qqEnabled ? String(accountRecovery.qq?.qrCode?.url || '') : ''
      },
      wechat: {
        enabled: wechatEnabled,
        account: wechatEnabled ? String(accountRecovery.wechat?.account || '') : '',
        qrCodeUrl: wechatEnabled ? String(accountRecovery.wechat?.qrCode?.url || '') : ''
      },
      email: {
        enabled: emailEnabled,
        address: emailEnabled ? String(accountRecovery.email?.address || '') : ''
      }
    }
  }
}
