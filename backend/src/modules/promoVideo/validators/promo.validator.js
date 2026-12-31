import { z } from 'zod'
import { resourceError } from '#modules/media/constants/resourceScenes.js'

const mediaId = z.string().regex(/^[a-f\d]{24}$/)
export const revision = z.number().int().min(0)
export const selection = z.object({ id: mediaId.nullable(), revision }).strict()
export const edition = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).default(''),
  landscape: mediaId.optional(),
  portrait: mediaId.optional(),
  poster: mediaId.optional(),
  mobilePoster: mediaId.optional(),
  captions: z.string().trim().max(32000).default(''),
  allowDownload: z.boolean().default(false)
}).strict().refine(data => data.landscape || data.portrait)

/**
 * 校验版本参数，避免持久化客户端提交的地址、发布人或额外状态。
 * @param {object} schema 本接口使用的规则
 * @param {unknown} value 请求体
 * @returns {object} 规范化字段
 * @throws {Error} 未提供视频或字段越界返回 400。
 */
export function parsePromo(schema, value) {
  const result = schema.safeParse(value)
  if (!result.success) throw resourceError(400, 'PROMO_INVALID', '请检查版本信息，至少上传一个方向的视频')
  return result.data
}

function seconds(stamp) {
  const [h, m, s] = stamp.split(':').map(Number)
  return h * 3600 + m * 60 + s
}

/**
 * 仅保留纯文本字幕和时间，不把上传内容作为 HTML 或 WebVTT 样式执行。
 * @param {string} input SRT 或 WebVTT 字幕，可省略
 * @returns {string} 可用于字幕轨的 WebVTT 文本
 * @throws {Error} 时间无效、没有正文或字幕结构错误时返回 400。
 */
export function normalizeCaptions(input) {
  if (!input) return ''
  const blocks = input.replaceAll('\r', '').replace(/^WEBVTT[ \t]*\n+/, '').split(/\n[ \t]*\n+/)
  const cues = blocks.map(block => {
    const lines = block.trim().split('\n')
    if (/^\d+$/.test(lines[0])) lines.shift()
    const match = lines.shift()?.replaceAll(',', '.').match(/^(\d\d:[0-5]\d:[0-5]\d\.\d{3}) --> (\d\d:[0-5]\d:[0-5]\d\.\d{3})$/)
    if (!match || !lines.length || seconds(match[1]) >= seconds(match[2])) {
      throw resourceError(400, 'PROMO_CAPTIONS', '字幕须为带时分秒和毫秒的 SRT 或 WebVTT 纯文本')
    }
    return match[0] + '\n' + lines.join('\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  })
  return 'WEBVTT\n\n' + cues.join('\n\n') + '\n'
}
