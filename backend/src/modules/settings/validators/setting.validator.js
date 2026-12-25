import { z } from 'zod'
import { portalDisplaySchema } from './portalDisplay.validator.js'
import {
  SITE_ENTRANCE_EFFECT_KEYS,
  SITE_ENTRANCE_TRIGGER_PAGES
} from '#modules/settings/constants/siteEntranceEffects.js'
import { MEDIA_ALLOWED_EXTENSION_VALUES } from '#modules/media/constants/mediaUpload.constants.js'

const siteEntranceEffectSchema = z.object({
  enabled: z.boolean({ invalid_type_error: '网站入场欢迎开关必须是布尔值' }).optional(),
  effectKey: z.enum(SITE_ENTRANCE_EFFECT_KEYS, {
    errorMap: () => ({ message: '网站入场欢迎样式不支持' })
  }).optional(),
  titleTemplate: z.string().trim().min(1, '网站入场欢迎语不能为空').max(80, '网站入场欢迎语不能超过 80 个字符').optional(),
  subtitle: z.string().trim().max(120, '网站入场欢迎副标题不能超过 120 个字符').optional(),
  duration: z.number({ invalid_type_error: '网站入场欢迎时长必须是数字' })
    .min(2, '网站入场欢迎时长不能少于 2 秒')
    .max(8, '网站入场欢迎时长不能超过 8 秒')
    .optional(),
  triggerPages: z.array(z.enum(SITE_ENTRANCE_TRIGGER_PAGES, {
    errorMap: () => ({ message: '网站入场欢迎触发页面不支持' })
  })).max(4, '网站入场欢迎触发页面数量不正确').optional()
}).strict('存在不支持的网站入场欢迎字段')

const recoveryQrCodeSchema = z.object({
  mediaId: z.string().trim().max(40, '二维码资源编号不正确').optional().default(''),
  url: z.string().trim().max(500, '二维码地址不能超过 500 个字符').optional().default(''),
  name: z.string().trim().max(120, '二维码资源名称不能超过 120 个字符').optional().default('')
}).strict('存在不支持的二维码资源字段')

const accountRecoverySchema = z.object({
  enabled: z.boolean({ invalid_type_error: '账号找回开关必须是布尔值' }).optional(),
  instructions: z.string().trim().max(500, '账号找回说明不能超过 500 个字符').optional(),
  contactHours: z.string().trim().max(200, '联系时间说明不能超过 200 个字符').optional(),
  qq: z.object({
    enabled: z.boolean().optional(),
    account: z.string().trim().max(32, 'QQ 号不能超过 32 个字符').optional(),
    allowLaunch: z.boolean().optional(),
    qrCode: recoveryQrCodeSchema.optional()
  }).strict('存在不支持的 QQ 联系字段').optional(),
  wechat: z.object({
    enabled: z.boolean().optional(),
    account: z.string().trim().max(64, '微信号不能超过 64 个字符').optional(),
    qrCode: recoveryQrCodeSchema.optional()
  }).strict('存在不支持的微信联系字段').optional(),
  email: z.object({
    enabled: z.boolean().optional(),
    address: z.string().trim().max(120, '联系邮箱不能超过 120 个字符').refine((value) => !value || z.string().email().safeParse(value).success, '联系邮箱格式不正确').optional()
  }).strict('存在不支持的邮箱联系字段').optional()
}).strict('存在不支持的账号找回字段')

export const settingSchema = z.object({
  portalDisplay: portalDisplaySchema.optional(),
  registrationEnabled: z.boolean().optional(),
  registrationRoleRequestEnabled: z.boolean().optional(),
  brandClickTarget: z.enum(['home', 'articles', 'portal']).optional(),
  commentReviewMode: z.enum(['links', 'all']).optional(),
  brandName: z.string().trim().min(1, '产品品牌不能为空').max(24, '产品品牌最多 24 个字符').optional(),
  icpRegistration: z.string().trim().max(50, 'ICP备案号最多 50 个字符').optional(),
  policeRegistration: z.string().trim().max(50).refine(value => !value || /^[^0-9]*[0-9]{14}号?$/.test(value), '公安备案号应包含 14 位数字').optional(),
  siteTitle: z.string().trim().min(1, '站点标题不能为空').max(60, '站点标题不能超过 60 个字符').optional(),
  siteDescription: z.string().trim().max(200, '站点描述不能超过 200 个字符').optional(),
  authorName: z.string().trim().min(1, '作者名称不能为空').max(32, '作者名称不能超过 32 个字符').optional(),
  commentEnabled: z.boolean({ invalid_type_error: '评论功能开关必须是布尔值' }).optional(),
  defaultTheme: z.enum(['light', 'dark'], {
    errorMap: () => ({ message: '默认主题只能是 light 或 dark' })
  }).optional(),
  systemVersion: z.string().trim().min(1, '系统版本不能为空').max(20, '系统版本不能超过 20 个字符').optional(),
  mediaMaxFilesPerUpload: z.number({ invalid_type_error: '单次最大上传文件数量必须是数字' })
    .int('单次最大上传文件数量必须是整数')
    .min(1, '单次至少允许上传 1 个文件')
    .max(20, '单次最大上传文件数量不能超过 20 个')
    .optional(),
  mediaMaxFileSizeMB: z.number({ invalid_type_error: '单文件上传最大容量必须是数字' })
    .int('单文件上传最大容量必须是整数')
    .min(1, '单文件上传最大容量不能小于 1MB')
    .max(1024, '单文件上传最大容量不能超过 1024MB')
    .optional(),
  mediaAllowedExtensions: z.array(z.enum(MEDIA_ALLOWED_EXTENSION_VALUES, {
    errorMap: () => ({ message: '存在不支持的资源扩展名' })
  }))
    .min(1, '至少选择 1 个允许上传的扩展名')
    .max(MEDIA_ALLOWED_EXTENSION_VALUES.length, '允许上传的扩展名数量不正确')
    .optional(),
  accountRecovery: accountRecoverySchema.optional(),
  siteEntranceEffect: siteEntranceEffectSchema.optional()
}).strict('存在不支持的设置项')
