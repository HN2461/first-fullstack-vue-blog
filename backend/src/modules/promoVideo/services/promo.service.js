import mongoose from 'mongoose'
import { Media } from '#modules/media/models/Media.js'
import { resourceError } from '#modules/media/constants/resourceScenes.js'
import { resolveResourcePath } from '#modules/media/services/resourceStorage.service.js'
import { assertResourceBinding, saveResourceBindings } from '#modules/media/services/resourceBinding.service.js'
import { inspectPromoFile } from '#modules/media/services/promoFile.service.js'
import { PromoChannel, PROMO_KEY, assetScenes } from '../models/PromoChannel.js'
import { normalizeCaptions, edition, parsePromo, selection } from '../validators/promo.validator.js'

const slots = Object.keys(assetScenes)
const missing = () => resourceError(404, 'PROMO_NOT_FOUND', '宣传视频未发布或已撤下')
const conflict = () => resourceError(409, 'PROMO_CONFLICT', '视频版本已变化，请刷新后重试')
const present = { accessScope: 'private', deletedAt: null, lifecycleStatus: { $ne: 'deleting' } }

function expose(version, admin = false) {
  const id = String(version._id)
  const { title, description, captions, allowDownload } = version
  const result = { id, title, description, captions, allowDownload }
  if (admin) Object.assign(result, {
    createdAt: version.createdAt, publishedAt: version.publishedAt, publisher: version.publishedBy?.username || ''
  })
  for (const key of slots) {
    const file = version[key]
    if (!file) continue
    const url = admin ? '/api/resources/' + file.mediaId + '/content' : '/api/public/promo/' + id + '/' + key
    result[key] = { url, size: file.size, seconds: file.seconds }
  }
  return result
}

/**
 * 读取当前公开版本或当前版本指定资源，不根据外部文件 ID 获取媒体。
 * @param {string} [id] 影片版本编号
 * @param {string} [key] 文件位置，必须与 id 同时提供
 * @returns {Promise<object>} 公开描述或经审核的原件与下载策略
 * @throws {Error} 已撤下、旧地址、文件丢失或不在允许范围时返回 404。
 */
export async function publicPromo(id, key) {
  const doc = await PromoChannel.findById(PROMO_KEY).lean()
  const item = doc?.versions.find(row => String(row._id) === String(doc.active))
  if (!item) throw missing()
  if (id === undefined) return expose(item)
  if (String(item._id) !== id || !slots.includes(key) || !item[key]) throw missing()
  const media = await Media.findOne({
    ...present, _id: item[key].mediaId, scene: assetScenes[key], lifecycleStatus: 'attached', uploader: item.createdBy
  })
  if (!media) throw missing()
  return { media, allowDownload: item.allowDownload }
}

/**
 * 返回版本列表及独立的当前公开版本，列表翻页时仍能操作当前版本。
 * @param {object} query 页码和每页条数
 * @returns {Promise<object>} 版本、总数、当前项及并发修订号
 * @throws {Error} 读取失败上抛，未创建发布位时返回空列表。
 */
export async function listEditions(query = {}) {
  const doc = await PromoChannel.findById(PROMO_KEY).populate('versions.publishedBy', 'username').lean()
  const rows = doc?.versions || []
  const pageSize = Math.max(1, Math.min(50, parseInt(query.pageSize, 10) || 10))
  const start = Math.max(0, (parseInt(query.page, 10) || 1) - 1) * pageSize
  const current = rows.find(row => String(row._id) === String(doc.active))
  return {
    total: rows.length, revision: doc?.revision || 0,
    current: current ? expose(current, true) : null,
    items: rows.slice(start, start + pageSize).map(row => expose(row, true))
  }
}

/**
 * 保存不可变版本。视频和封面一起绑定，草稿不会改变匿名播放内容。
 * @param {object} body 标题、简介、字幕和媒体 ID
 * @param {object} actor 已通过宣传视频菜单权限校验的管理员
 * @returns {Promise<object>} 可预览版本
 * @throws {Error} 资源归属、格式或双版时长不符时不写入版本。
 */
export async function addEdition(body, actor) {
  const data = parsePromo(edition, body)
  const { title, description, allowDownload } = data
  const item = {
    _id: new mongoose.Types.ObjectId(), title, description, allowDownload,
    captions: normalizeCaptions(data.captions), createdBy: actor._id, createdAt: new Date()
  }
  const keys = slots.filter(key => data[key])
  const mediaIds = keys.map(key => data[key])
  if (data.landscape && data.portrait === data.landscape) throw resourceError(400, 'PROMO_DUPLICATE', '两个方向请使用不同影片，仅有一版时上传一次即可')
  await PromoChannel.updateOne({ _id: PROMO_KEY }, { $setOnInsert: { revision: 0 } }, { upsert: true })
  return saveResourceBindings({
    targetType: 'promo-video', targetId: item._id, field: 'assets', mediaIds, ownerId: actor._id,
    async validate(file) {
      for (const key of keys.filter(key => data[key] === String(file._id))) {
        assertResourceBinding(file, { ownerId: actor._id, scenes: [assetScenes[key]] })
        if (file.accessScope !== 'private') throw missing()
        const path = await resolveResourcePath(file)
        item[key] = { mediaId: file._id, size: file.size }
        if (file.scene === 'promo-video') {
          const { seconds, width, height } = await inspectPromoFile({ path, size: file.size })
          if (key === 'landscape' ? width < height : width > height) throw resourceError(400, 'PROMO_DIRECTION', '请把影片放到对应的横屏或竖屏位置')
          item[key].seconds = seconds
        }
      }
      if (item.landscape && item.portrait && Math.abs(item.landscape.seconds - item.portrait.seconds) > 1) {
        throw resourceError(400, 'PROMO_DURATION', '横竖版时长应相同，误差不能超过一秒')
      }
    }
  }, async () => {
    const result = await PromoChannel.updateOne({ _id: PROMO_KEY, 'versions.99': { $exists: false } }, {
      $push: { versions: { $each: [item], $position: 0 } }, $inc: { revision: 1 }
    })
    if (!result.modifiedCount) throw resourceError(409, 'PROMO_LIMIT', '已保留 100 个版本，请先移除无需保留的版本')
    return expose(item, true)
  })
}

/**
 * 发布历史版本或停止公开。单次条件更新使并行发布与删除最多成功一次。
 * @param {object} body 目标编号和页面读取的 revision，编号为 null 时停止
 * @param {object} actor 操作人
 * @returns {Promise<void>} 成功即完成切换
 * @throws {Error} 版本不存在、媒体不完整或窗口过期时保持原发布位。
 */
export async function setCurrent(body, actor) {
  const { id, revision } = parsePromo(selection, body)
  const filter = { _id: PROMO_KEY, revision }
  const changes = { active: id }
  if (id) {
    const doc = await PromoChannel.findOne(filter)
    if (!doc) throw conflict()
    const row = doc.versions.id(id)
    if (!row) throw missing()
    for (const key of slots.filter(key => row[key])) {
      const media = await Media.findOne({
        ...present, _id: row[key].mediaId, scene: assetScenes[key], lifecycleStatus: 'attached', uploader: row.createdBy
      })
      if (!media) throw missing()
      await resolveResourcePath(media)
    }
    filter['versions._id'] = id
    changes['versions.$.publishedAt'] = new Date()
    changes['versions.$.publishedBy'] = actor._id
  }
  const result = await PromoChannel.updateOne(filter, { $set: changes, $inc: { revision: 1 } })
  if (!result.modifiedCount) throw conflict()
}

/**
 * 移除非公开版本，只解除自身引用，原件由媒体模块按引用与保留策略清理。
 * @param {object} body 版本 ID 和 revision
 * @returns {Promise<void>} 成功无返回值
 * @throws {Error} 公开中、版本不存在或修订冲突时拒绝。
 */
export async function removeEdition(body) {
  const { id, revision } = parsePromo(selection, body)
  if (!id) throw missing()
  await saveResourceBindings({ targetType: 'promo-video', targetId: id, field: 'assets', mediaIds: [] }, async () => {
    const result = await PromoChannel.updateOne({
      _id: PROMO_KEY, revision, active: { $ne: id }, 'versions._id': id
    }, { $pull: { versions: { _id: id } }, $inc: { revision: 1 } })
    if (!result.modifiedCount) throw conflict()
  })
}
