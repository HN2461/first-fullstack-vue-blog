import { Setting } from '#modules/settings/models/Setting.js'
import { WEATHER_GALLERY_KEY } from '../constants/weatherGallery.js'
import { DEFAULT_SITE_ENTRANCE_EFFECT } from '#modules/settings/constants/siteEntranceEffects.js'
import { defaultHomeGallery, HOME_GALLERY_KEY } from '#modules/settings/constants/homeGallery.js'
import { homeGallerySchema } from '#modules/settings/validators/homeGallery.validator.js'
import { DEFAULT_MEDIA_ALLOWED_EXTENSIONS } from '#modules/media/constants/mediaUpload.constants.js'

const SITE_DEFAULTS = {
  brandName: 'Knowledge OS',
  icpRegistration: '皖ICP备2026019318号-1',
  policeRegistration: '皖公网安备34122202000573号',
  siteTitle: '浩南的全栈博客系统',
  siteDescription: '一个持续建设的个人技术知识库，记录前端、后端、数据库、项目部署与日常实践。',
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
  return Object.fromEntries(Object.keys(SITE_DEFAULTS).map(key => [key, settings[key] ?? SITE_DEFAULTS[key]]))
}

export async function getSettings() {
  const settings = await Setting.find({ key: { $nin: [HOME_GALLERY_KEY, WEATHER_GALLERY_KEY] } })
  return {
    ...DEFAULT_SETTINGS,
    ...Object.fromEntries(settings.map((item) => [item.key, item.value]))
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

export async function updateSettings(input, user) {
  // 从服务边界阻止内部调用误过专用校验和资源绑定。
  if ([HOME_GALLERY_KEY, WEATHER_GALLERY_KEY].some(key => Object.hasOwn(input, key))) {
    throw Object.assign(new Error('请通过对应的图库设置接口保存'), { statusCode: 400, code: 'SETTING_KEY_RESERVED' })
  }
  const entries = Object.entries(input)

  for (const [key, value] of entries) {
    await Setting.findOneAndUpdate(
      { key },
      {
        key,
        value,
        group: key.startsWith('site') || key.startsWith('author') ? 'site' : key.startsWith('media') ? 'media' : 'system',
        updatedBy: user._id
      },
      {
        upsert: true,
        returnDocument: 'after'
      }
    )
  }

  return getSettings()
}

export async function getPublicSiteProfile() {
  const [settings, gallery] = await Promise.all([
    getSettings(),
    readHomeGalleryConfig()
  ])
  const accountRecovery = settings.accountRecovery || DEFAULT_SETTINGS.accountRecovery
  const recoveryEnabled = accountRecovery.enabled !== false
  const qqEnabled = recoveryEnabled && accountRecovery.qq?.enabled === true && !!accountRecovery.qq?.account
  const wechatEnabled = recoveryEnabled && accountRecovery.wechat?.enabled === true && !!accountRecovery.wechat?.account
  const emailEnabled = recoveryEnabled && accountRecovery.email?.enabled === true && !!accountRecovery.email?.address
  const hasRecoveryContact = qqEnabled || wechatEnabled || emailEnabled

  return {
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
