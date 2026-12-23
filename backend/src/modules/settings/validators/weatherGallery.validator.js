import { z } from 'zod'
import { WEATHER_BUILTINS, WEATHER_GROUPS } from '../constants/weatherGallery.js'

// 扩充内置图库时保留原有的 100 张自定义空间，分组和个人偏好也能选中整个图库。
const galleryLimit = WEATHER_BUILTINS.length + 100
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, '风景编号无效')
const ids = z.array(id).max(galleryLimit).refine(rows => new Set(rows).size === rows.length, '风景列表不能重复')
const text = (length = 80) => z.string().trim().max(length).default('')
const crop = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  zoom: z.number().min(100).max(250)
}).strict()
const effect = z.enum(['light', 'normal', 'strong'])
const playback = z.object({
  mode: z.enum(['weather', 'fixed', 'selected', 'off']),
  fixedId: z.union([id, z.literal('')]),
  selectedIds: ids,
  stay: z.number().int().min(5).max(600),
  transition: z.number().min(1).max(20),
  direction: z.enum(['right', 'left', 'fade']),
  order: z.enum(['sequence', 'random']),
  avoidRepeat: z.boolean(),
  rotate: z.boolean(),
  dayNight: z.boolean(),
  localFirst: z.boolean(),
  rain: effect,
  snow: effect,
  glimmer: z.boolean(),
  brightness: z.number().int().min(30).max(100)
}).strict()

// 个人配置仅保存风景编号和显示偏好，不能通过资料接口增加图片或修改共享图库。
export const personalScenerySchema = z.object({
  custom: z.boolean(),
  playback: playback.optional(),
  liked: ids,
  hidden: ids
}).strict().superRefine((value, ctx) => {
  const options = value.playback
  if (value.liked.some(item => value.hidden.includes(item))) {
    ctx.addIssue({ code: 'custom', message: '喜欢与不再显示不能同时选择' })
  }
  if (!value.custom) return
  if (!options || (options.mode === 'fixed' && !options.fixedId) ||
    (options.mode === 'selected' && !options.selectedIds.length)) {
    ctx.addIssue({ code: 'custom', message: '请补全个人背景配置并选择风景' })
  }
})

function webLink(value) {
  if (!value) return true
  if (!/^https?:\/\//i.test(value) || /[\s\\]/u.test(value)) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname && !url.username && !url.password)
  } catch {
    return false
  }
}

const photo = z.object({
  id,
  title: z.string().trim().min(1, '请输入风景名称').max(80),
  category: text(40),
  country: text(40), province: text(40), city: text(40), district: text(40), spot: text(), location: text(150),
  adcode: z.string().regex(/^([1-9]\d{5})?$/).default(''),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  source: text(1024).refine(webLink, '请输入有效的 HTTP 或 HTTPS 来源链接'),
  author: text(), license: text(), notes: text(240),
  enabled: z.boolean(),
  reflection: z.boolean(),
  imageMediaId: z.union([z.string().regex(/^[a-f0-9]{24}$/), z.literal('')]),
  desktop: crop, mobile: crop, dialog: crop
}).strict().refine(item => WEATHER_BUILTINS.includes(item.id) || (item.id.startsWith('photo-') && item.imageMediaId),
  '请为新增风景选择合法图片').refine(item => (item.longitude == null) === (item.latitude == null), '经度和纬度需同时填写')

export const weatherGallerySchema = z.object({
  playback,
  works: z.array(photo).max(galleryLimit),
  groups: z.object(Object.fromEntries(WEATHER_GROUPS.map(key => [key, ids]))).strict()
}).strict().superRefine(({ works, groups, playback: rules }, ctx) => {
  const known = new Set(works.map(row => row.id))
  const active = new Set(works.filter(row => row.enabled).map(row => row.id))
  const fail = message => ctx.addIssue({ code: 'custom', message })
  if (known.size !== works.length) fail('风景编号不能重复')
  if ([...Object.values(groups).flat(), ...rules.selectedIds, rules.fixedId].some(key => key && !known.has(key))) fail('配置中含有已移除的风景')
  if (rules.mode === 'fixed' && !active.has(rules.fixedId)) fail('请选择已启用的固定风景')
  if (rules.mode === 'selected' && !rules.selectedIds.some(key => active.has(key))) fail('请选择至少一张已启用的风景')
})
