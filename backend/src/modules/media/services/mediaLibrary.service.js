import mongoose from 'mongoose'
import path from 'node:path'
import { Media } from '../models/Media.js'
import { MediaMark, MediaVersion } from '../models/MediaManagement.js'
import { resourceError } from '../constants/resourceScenes.js'
import { isSystemMediaCategory } from '../constants/mediaCategories.js'
import { saveResourceBindings } from './resourceBinding.service.js'
import { withResourceLocks } from './resourceLock.service.js'
import { resolveResourcePath } from './resourceStorage.service.js'

function ownedMedia(actor) {
  return { uploader: actor._id, deletedAt: null, accessScope: 'public', lifecycleStatus: { $nin: ['pending', 'deleting'] } }
}

/**
 * 在同一批锁内预检并按选择次序重命名，仅修改原名称，保留后缀、存储键和所有外链。
 * @param {object} actor 当前账号。
 * @param {object} input 文件编号、命名前缀和起始序号。
 * @returns {Promise<object>} 成功条数。
 * @throws {Error} 跨用户、受管资源、重复 ID、状态改变或写入不完整时拒绝并提示刷新。
 */
export async function renameBatch(actor, { ids, prefix, start }) {
  return withResourceLocks(ids, async () => {
    const filter = { ...ownedMedia(actor), scene: 'admin-library', lifecycleStatus: 'retained' }
    const files = await Media.find({ ...filter, _id: { $in: ids } })
    if (files.length !== ids.length) throw resourceError(409, 'MEDIA_BATCH_CHANGED', '只允许选择本人自建目录中的公开素材')
    const updates = files.map((file) => {
      checkVersionFile(file, actor._id)
      const suffix = path.extname(file.originalName)
      const name = prefix + '-' + String(start + ids.indexOf(file.id)).padStart(3, '0') + suffix
      return { updateOne: { filter: { ...filter, _id: file._id, originalName: file.originalName }, update: { $set: { originalName: name } } } }
    })
    const result = await Media.bulkWrite(updates)
    if (result.matchedCount !== ids.length) throw resourceError(409, 'MEDIA_BATCH_CHANGED', '部分名称已改变，请刷新核对')
    return { count: result.matchedCount }
  })
}

/**
 * 保存本人公开文件的个人标记，标记不是业务引用。
 * @param {object} actor 当前账号。
 * @param {string} id 媒体编号。
 * @param {object} input 已校验的收藏、标签或最近使用动作。
 * @returns {Promise<object>} 保存后的标记。
 * @throws {Error} 非本人、未登记或受保护资源返回 404。
 */
export async function markMedia(actor, id, input) {
  if (!await Media.exists({ ...ownedMedia(actor), _id: id })) throw resourceError(404, 'MEDIA_NOT_FOUND', '只能标记本人的公开文件')
  const fields = { owner: actor._id, mediaId: id }
  if (input.used) fields.usedAt = new Date()
  if (input.favorite !== undefined) fields.favorite = input.favorite
  if (input.tags) fields.tags = [...new Set(input.tags)]
  return MediaMark.findByIdAndUpdate(String(actor._id) + ':' + id, { $set: fields }, { upsert: true, returnDocument: 'after' }).lean()
}

/**
 * 返回本人仍可访问的标记，文件移入密码箱或回收站后不暴露旧标签。
 * @param {object} actor 当前账号。
 * @returns {Promise<Array>} 仅含本人可见的媒体 ID、收藏、标签和使用时间。
 * @throws {Error} 查询错误向上传递。
 */
export async function listMarks(actor) {
  const ids = await Media.distinct('_id', ownedMedia(actor))
  return MediaMark.find({ owner: actor._id, mediaId: { $in: ids } }).select('mediaId tags favorite usedAt').sort({ usedAt: -1 }).lean()
}

/**
 * 批量改名或解除个人标签，合并同名标签且不更改资源归属。
 * @param {object} actor 当前账号。
 * @param {object} input 原标签和新标签，空新标签表示解除。
 * @returns {Promise<object>} 已调整的个人标记数量。
 * @throws {Error} 保存失败向上传递，不影响原文件。
 */
export async function changeTag(actor, { from, to }) {
  const ids = await Media.distinct('_id', ownedMedia(actor))
  const result = await MediaMark.updateMany({ owner: actor._id, mediaId: { $in: ids }, tags: from }, [
    { $set: { tags: { $setUnion: [
      { $setDifference: ['$tags', { $literal: [from] }] }, { $literal: to ? [to] : [] }
    ] } } }
  ], { updatePipeline: true })
  return { count: result.modifiedCount }
}

/**
 * 为列表与类型统计生成同一套个人过滤范围，必须在分页前取交集。
 * @param {object} options 请求参数与服务端注入的当前账号。
 * @returns {Promise<object>} 包含服务端计算的媒体编号集合，未筛选时不额外查询。
 * @throws {Error} 未提供账号时不允许查询个人数据。
 */
export async function withPersonalFilter(options) {
  const { quick, tag, actor } = options
  const result = { ...options, personalIds: undefined }
  if (!quick && !tag) return result
  if (!actor?._id) throw resourceError(403, 'MEDIA_OWNER_REQUIRED', '需要本人登录')
  const filter = ownedMedia(actor)
  if (quick === 'unfiled') {
    filter.category = '未分类'
    const { MediaCategory } = await import('../models/MediaCategory.js')
    const roots = await MediaCategory.distinct('_id', { name: '未分类', parentId: null, owner: actor._id })
    filter.categoryId = { $in: [null, ...roots] }
  }
  if (quick === 'uploaded') filter.createdAt = { $gte: new Date(Date.now() - 7 * 86400000) }
  if (tag || ['recent', 'favorite'].includes(quick)) {
    const mark = { owner: actor._id }
    if (tag) mark.tags = String(tag)
    if (quick === 'favorite') mark.favorite = true
    if (quick === 'recent') mark.usedAt = { $gte: new Date(Date.now() - 30 * 86400000) }
    filter._id = { $in: await MediaMark.distinct('mediaId', mark) }
  }
  result.personalIds = await Media.distinct('_id', filter)
  return result
}

function checkVersionFile(media, owner) {
  if (!media || String(media.uploader) !== String(owner) || media.accessScope !== 'public' ||
    media.scene !== 'admin-library' || media.lifecycleStatus !== 'retained' || isSystemMediaCategory(media.category)) {
    throw resourceError(409, 'MEDIA_VERSION_UNAVAILABLE', '仅可使用本人自建目录中长期保留的公开素材')
  }
}

/**
 * 查询一组不可变文件版本；旧链接保持指向原 ID，切换版本仅改变本组当前选择。
 * @param {object} actor 本人。
 * @param {string} id 本组任意媒体 ID。
 * @returns {Promise<object>} 当前 ID 和各版本文件描述；尚未建组时返回首个版本。
 * @throws {Error} 任何版本不再可访问时整体拒绝，避免暴露旧信息。
 */
export async function readVersions(actor, id) {
  const group = await MediaVersion.findOne({ owner: actor._id, 'entries.mediaId': id }).lean()
  const entries = group?.entries || [{ mediaId: id }]
  const docs = await Media.find({ ...ownedMedia(actor), _id: { $in: entries.map((e) => e.mediaId) } })
  const byId = new Map(docs.map((m) => [String(m._id), m]))
  return {
    current: String(group?.current || id),
    entries: entries.map((e, i) => {
      const file = byId.get(String(e.mediaId))
      checkVersionFile(file, actor._id)
      return { ...file.toSafeJSON(), number: i + 1, note: e.note, addedAt: e.addedAt || file.createdAt }
    })
  }
}

/**
 * 添加已通过统一上传登记的版本、恢复旧版或解除整组版本保护。原文件和业务引用保持原样。
 * @param {object} actor 当前用户。
 * @param {string} id 本组媒体 ID。
 * @param {object} input 目标媒体 ID、变更说明和操作。
 * @returns {Promise<object>} 更新后的版本组。
 * @throws {Error} 重复、跨用户、跨类型、缺失原件或超限时拒绝。
 */
export function updateVersions(actor, id, input) {
  return withResourceLocks(['versions:' + actor._id], async () => {
    const { entries } = await readVersions(actor, id)
    const group = await MediaVersion.findOne({ owner: actor._id, 'entries.mediaId': id })
    const targetId = group?._id || new mongoose.Types.ObjectId()
    const next = entries.map((file) => ({ mediaId: file.id, note: file.note, addedAt: file.addedAt }))
    if (input.action === 'add') {
      const incoming = await Media.findOne({ _id: input.mediaId, deletedAt: null, uploader: actor._id })
      checkVersionFile(incoming, actor._id)
      if (next.length >= 50 || next.some((e) => e.mediaId === input.mediaId) || await MediaVersion.exists({ 'entries.mediaId': input.mediaId })) {
        throw resourceError(409, 'MEDIA_VERSION_CONFLICT', '文件已加入版本组或本组已达到 50 个版本')
      }
      next.push({ mediaId: input.mediaId, note: input.note, addedAt: new Date() })
    } else if (!group || (input.action === 'restore' && !next.some((e) => e.mediaId === input.mediaId))) {
      throw resourceError(400, 'MEDIA_VERSION_UNKNOWN', '未找到指定版本')
    }
    const unlink = input.action === 'unlink'
    const current = input.mediaId
    await saveResourceBindings({
      targetType: 'media-version', targetId, field: 'versions', ownerId: actor._id,
      mediaIds: unlink ? [] : next.map((e) => e.mediaId),
      async validate(media) {
        checkVersionFile(media, actor._id)
        if (media.mimeType !== entries[0].mimeType) throw resourceError(409, 'VERSION_TYPE', '新版本文件类型必须与原文件一致')
        await resolveResourcePath(media)
      }
    }, () => unlink ? MediaVersion.deleteOne({ _id: targetId }) : MediaVersion.updateOne(
      { _id: targetId }, { $set: { owner: actor._id, current, entries: next } }, { upsert: true }
    ))
    return readVersions(actor, id)
  })
}
