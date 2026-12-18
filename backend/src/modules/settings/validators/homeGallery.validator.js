import { optionalCity } from '#modules/location/validators/location.validator.js'
import { z } from 'zod'
import { HOME_GALLERY_BUILTINS } from '../constants/homeGallery.js'

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, '作品编号格式不正确')
const ids = z.array(id).max(100 + HOME_GALLERY_BUILTINS.length).refine((values) => values.length === new Set(values).size, '播放列表中有重复作品')
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '请输入有效的 24 小时时间')
const minute = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))

function isWebLink(value) {
  if (!/^https?:\/\//i.test(value) || /[\s\\]/u.test(value)) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname && !url.username && !url.password)
  } catch {
    return false
  }
}

const work = z.object({
  id: id.refine((value) => value !== 'classic' && !value.startsWith('builtin-'), '内置首页和作品编号不能用于自定义作品'),
  title: z.string().trim().min(1, '请输入作品名称').max(100),
  category: z.string().trim().min(1, '请输入分类').max(40),
  kind: z.enum(['image', 'link']),
  imageMediaId: z.string().regex(/^[a-f\d]{24}$/i, '图片资源编号无效').toLowerCase().optional(),
  linkUrl: z.string().trim().max(2048).refine(isWebLink, '链接须为完整的 HTTP 或 HTTPS 网址').optional(),
  credit: z.string().trim().max(120).optional()
}).strict().refine((value) => value.kind === 'image' ? value.imageMediaId && !value.linkUrl : value.linkUrl, '请为图片作品选择图片，为链接作品填写网址')

export const homeGallerySchema = z.object({
  weatherCity: optionalCity,
  mode: z.enum(['classic', 'fixed', 'shuffle']),
  fixedId: z.union([id, z.literal('')]),
  intervalMinutes: z.number().int().min(0).max(1440),
  selectedIds: ids,
  works: z.array(work).max(100),
  schedules: z.array(z.object({ start: clock, end: clock, selectedIds: ids }).strict()).max(24)
}).strict().superRefine((value, ctx) => {
  const fail = (message) => ctx.addIssue({ code: 'custom', message })
  const known = new Set([...HOME_GALLERY_BUILTINS, ...value.works.map((item) => item.id)])
  if (known.size !== HOME_GALLERY_BUILTINS.length + value.works.length) fail('自定义作品编号重复')
  if (value.fixedId && !known.has(value.fixedId) || value.mode === 'fixed' && !value.fixedId) fail('请选择已有的固定作品')
  if (value.selectedIds.some((key) => !known.has(key))) fail('默认播放列表含有不存在的作品')
  // 把跨日时段拆成当天的两段，次日零点相邻的两个时段可以衔接。
  const spans = []
  for (const row of value.schedules) {
    if (!row.selectedIds.length || row.selectedIds.some((key) => !known.has(key))) fail('时段必须选择已有作品')
    const start = minute(row.start)
    const end = minute(row.end)
    if (start === end) fail('时段起止时间不能相同')
    if (end > start) spans.push([start, end])
    else {
      spans.push([start, 1440])
      if (end > 0) spans.push([0, end])
    }
  }
  spans.sort((a, b) => a[0] - b[0])
  if (spans.some(([start], index) => index && start < spans[index - 1][1])) fail('播放时段不能重叠')
})
