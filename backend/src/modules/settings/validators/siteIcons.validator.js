import { z } from 'zod'
import { SITE_ICON_FILES } from '../constants/siteIcons.js'

// 后台只提交内置标识或媒体编号，公开地址始终由服务端解析。
const icon = z.union([
  z.object({ builtin: z.enum(Object.keys(SITE_ICON_FILES)) }).strict(),
  z.object({ mediaId: z.string().regex(/^[a-f\d]{24}$/i).toLowerCase() }).strict()
])

export const siteIconsValueSchema = z.object({
  logo: icon,
  favicon: icon.nullable()
}).strict()

export const siteIconsSchema = siteIconsValueSchema.extend({
  version: z.number().int().min(0).nullable()
})
