import { Setting } from '../models/Setting.js'
import { WEATHER_GALLERY_KEY, WEATHER_GALLERY_BINDING } from '../constants/weatherGallery.js'
import { weatherGallerySchema } from '../validators/weatherGallery.validator.js'
import { Media } from '#modules/media/models/Media.js'
import { galleryImageQuery, resourceError } from '#modules/media/constants/resourceScenes.js'
import { saveResourceBindings, assertResourceBinding } from '#modules/media/services/resourceBinding.service.js'

/**
 * 读取天气图库，管理端可以查看失效资源并替换，工作台只接收可用照片。
 * @param {boolean} manage 是否已通过后台超级管理员鉴权。
 * @returns {Promise<object>} 未配置返回 configured=false，由前端载入内置目录。
 * @throws {Error} 读取失败或配置结构损坏时拒绝，避免用默认值覆盖原设置。
 */
export async function getWeatherGallery(manage = false) {
  const record = await Setting.findOne({ key: WEATHER_GALLERY_KEY }).select('value').lean()
  if (!record) return { configured: false }
  const result = weatherGallerySchema.safeParse(record.value)
  if (!result.success) throw resourceError(409, 'WEATHER_GALLERY_INVALID', '天气背景配置异常，请检查已保存的配置')
  const { works, groups, playback } = result.data
  const ids = works.map(row => row.imageMediaId).filter(Boolean)
  const media = ids.length ? await Media.find({ ...galleryImageQuery(), _id: { $in: ids } }).select('size originalName').lean() : []
  const byId = new Map(media.map(item => [String(item._id), item]))
  const visible = works.flatMap(row => {
    const file = byId.get(row.imageMediaId)
    if (!manage && (!row.enabled || (row.imageMediaId && !file))) return []
    if (!manage) delete row.notes
    if (!file) return [row]
    return [{ ...row, imageUrl: '/api/resources/' + file._id + '/content', size: file.size, filename: file.originalName }]
  })
  if (!manage) {
    const allowed = new Set(visible.map(row => row.id))
    for (const key of Object.keys(groups)) groups[key] = groups[key].filter(id => allowed.has(id))
    playback.selectedIds = playback.selectedIds.filter(id => allowed.has(id))
    if (!allowed.has(playback.fixedId)) playback.fixedId = ''
  }
  return { configured: true, works: visible, groups, playback }
}

/**
 * 保存完整风景配置。停用的照片仍留在图库中，解除引用只发生在移除或替换后。
 * @param {object} input 经天气图库校验的展示规则、照片和分组。
 * @param {object} actor 已鉴权的超级管理员。
 * @returns {Promise<object>} 附有效预览地址的管理端配置。
 * @throws {Error} 非公开、已删除、他人待绑定图片或不符合复用范围时拒绝写入。
 */
export async function updateWeatherGallery(input, actor) {
  await saveResourceBindings({
    ...WEATHER_GALLERY_BINDING,
    ownerId: actor._id,
    mediaIds: input.works.map(row => row.imageMediaId).filter(Boolean),
    validate: async media => {
      const pending = media.scene === 'weather-gallery-image' && String(media.uploader) === String(actor._id)
      if (!await Media.exists({ _id: media._id, ...galleryImageQuery(pending) })) {
        throw resourceError(403, 'WEATHER_IMAGE_UNAVAILABLE', '请选择可复用的公开风景图片')
      }
      assertResourceBinding(media, { ownerId: actor._id, allowPublicReuse: true })
    }
  }, () => Setting.updateOne({ key: WEATHER_GALLERY_KEY }, {
    $set: { value: input, group: 'site', updatedBy: actor._id }
  }, { upsert: true }))
  return getWeatherGallery(true)
}
