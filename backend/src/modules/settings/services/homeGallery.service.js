import { getGalleryScene } from '#modules/location/services/amap.service.js'
import { Setting } from '../models/Setting.js'
import { HOME_GALLERY_KEY, HOME_GALLERY_BUILTINS, HOME_GALLERY_BINDING } from '../constants/homeGallery.js'
import { readHomeGalleryConfig } from './setting.service.js'
import { Media } from '#modules/media/models/Media.js'
import { resourceError, galleryImageQuery } from '#modules/media/constants/resourceScenes.js'
import { saveResourceBindings, assertResourceBinding } from '#modules/media/services/resourceBinding.service.js'

async function addImageUrls(works, publicOnly) {
  const ids = works.map((item) => item.imageMediaId).filter(Boolean)
  const images = ids.length ? await Media.find({ ...galleryImageQuery(), _id: { $in: ids } }).select('_id').lean() : []
  const available = new Set(images.map((image) => String(image._id)))
  return works.flatMap((item) => {
    if (!item.imageMediaId) return [item]
    if (available.has(item.imageMediaId)) return [{ ...item, imageUrl: '/api/resources/' + item.imageMediaId + '/content' }]
    if (!publicOnly) return [item]
    if (item.kind === 'image') return []
    const { imageMediaId, ...withoutCover } = item
    return [withoutCover]
  })
}

/**
 * 读取后台首页作品设置，补充当前有效的图片预览地址。
 * @returns {Promise<object>} 所有候选作品及收藏、时段设置，首次使用默认随机轮播四件内置作品。
 * @throws {Error} 数据库读取失败时交由接口处理。
 */
export async function getHomeGallery() {
  const config = await readHomeGalleryConfig()
  return { ...config, works: await addImageUrls(config.works, false) }
}

/**
 * 为游客生成仅含当前播放模式所选作品的清单，后台备用作品不进入响应。
 * @returns {Promise<object>} 可展示作品与对应时段。经典模式返回空清单。
 * @throws {Error} 数据库不可用时抛出；单张失效的图片从公开清单排除。
 */
export async function getPublicHomeGallery() {
  const { mode, fixedId, intervalMinutes, selectedIds, schedules, works, weatherCity } = await readHomeGalleryConfig()
  const shuffle = mode === 'shuffle'
  const ids = new Set(mode === 'fixed' ? [fixedId] : shuffle ? [...selectedIds, ...schedules.flatMap((slot) => slot.selectedIds)] : [])
  const visible = await addImageUrls(works.filter((work) => ids.has(work.id)), true)
  const known = new Set([...HOME_GALLERY_BUILTINS, ...visible.map((item) => item.id)])
  return {
    mode, intervalMinutes, fixedId: mode === 'fixed' && known.has(fixedId) ? fixedId : '',
    ...(shuffle && weatherCity && { weatherScene: getGalleryScene(weatherCity) }),
    works: visible,
    selectedIds: shuffle ? selectedIds.filter((id) => known.has(id)) : [],
    schedules: shuffle ? schedules.map((slot) => ({ ...slot, selectedIds: slot.selectedIds.filter((id) => known.has(id)) })) : []
  }
}

/**
 * 保存全站首页配置，所有已收录图片共享一个引用目标，即使暂未播放也受保护。
 * @param {object} input 接口校验通过的作品、模式和时段。
 * @param {object} actor 已通过超级管理员授权的账号。
 * @returns {Promise<object>} 已保存的设置及安全预览地址。
 * @throws {Error} 资源无效、非公开、不可复用或数据库写入失败时拒绝。
 */
export async function updateHomeGallery(input, actor) {
  const mediaIds = input.works.map((item) => item.imageMediaId).filter(Boolean)
  await saveResourceBindings({
    ...HOME_GALLERY_BINDING, mediaIds, ownerId: actor._id,
    validate: async (media) => {
      // 数据库条件要求显式公开，禁止依赖旧记录的 Mongoose 默认值将其公开。
      const pendingUpload = media.scene === 'home-gallery-image' && String(media.uploader) === String(actor._id)
      if (!await Media.exists({ _id: media._id, ...galleryImageQuery(pendingUpload) })) {
        throw resourceError(403, 'GALLERY_IMAGE_UNAVAILABLE', '请选择可复用的公开图片')
      }
      assertResourceBinding(media, { ownerId: actor._id, allowPublicReuse: true })
    }
  }, () => Setting.updateOne({ key: HOME_GALLERY_KEY }, {
    $set: { value: input, group: 'site', updatedBy: actor._id }
  }, { upsert: true }))
  return { ...input, works: await addImageUrls(input.works, false) }
}
