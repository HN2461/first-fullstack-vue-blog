import { withPersonalFilter } from './mediaLibrary.service.js'
import { MediaVersion, MediaMark } from '../models/MediaManagement.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { isSystemMediaCategory } from '../constants/mediaCategories.js'
import { galleryImageQuery, resourceError, siteIconQuery } from '../constants/resourceScenes.js'
import { MediaCategory } from '../models/MediaCategory.js'
import { createResource } from './resourceFile.service.js'
import { resolveResourcePath, removeResourceFile } from './resourceStorage.service.js'
import { applyMediaCategoryMove } from './mediaCategoryMove.service.js'
import { withResourceLocks } from './resourceLock.service.js'
import { MediaReference } from '../models/MediaReference.js'
import { authorizeResourceRead } from './resourceAccess.service.js'
import { getMediaWorkspaceConditions } from './mediaWorkspaceQuery.service.js'
import fs from 'node:fs/promises'
import path from 'node:path'
import mongoose from 'mongoose'
import { USER_ROLES } from '#constants/domain'
import { Media } from '#modules/media/models/Media.js'
import { WorkLog } from '#modules/workJournal/models/WorkLog.js'
import { resolveLegacyUploadRoot, resolveUploadRoot } from '#utils/uploadPath.js'
import { resolveManualMediaCategory, ensureDefaultMediaCategory } from './mediaCategory.service.js'
import { getVaultStorageRoot } from './mediaVault.service.js'
import { attachMediaReferenceSummaries, findMediaReferences, getMediaReferenceDetail } from './mediaReference.service.js'
import { findBlockingMediaShares } from '#modules/mediaShare/services/mediaShareReference.service.js'
import { getMediaThumbnailFile, removeMediaThumbnail } from './mediaThumbnail.service.js'

function normalizeMediaCategory(value) {
  const category = String(value || '').trim()
  return category || '未分类'
}

function canManageAllMedia(actor) {
  return actor?.role === USER_ROLES.SUPER_ADMIN || actor?.isSuperAdmin === true
}

function getMediaAccessQuery(actor) {
  const query = !actor || canManageAllMedia(actor)
    ? {}
    : { uploader: actor._id || actor.id }
  if (!actor || actor?.mediaVaultUnlocked !== true) {
    query.accessScope = { $ne: 'vault' }
  } else if (canManageAllMedia(actor)) {
    query.$or = [
      { accessScope: { $ne: 'vault' } },
      { accessScope: 'vault', uploader: actor._id || actor.id }
    ]
  }
  return query
}

function getMediaListAccessQuery(actor) {
  if (!actor || actor?.mediaVaultUnlocked === true) return getMediaAccessQuery(actor)

  const ownerId = actor._id || actor.id
  if (!ownerId) return getMediaAccessQuery(actor)

  if (canManageAllMedia(actor)) {
    return {
      $or: [
        { accessScope: { $ne: 'vault' } },
        { accessScope: 'vault', uploader: ownerId }
      ]
    }
  }

  return {
    uploader: ownerId,
    accessScope: { $in: ['public', 'private', 'vault'] }
  }
}

function maskLockedVaultMedia(items = [], actor) {
  if (actor?.mediaVaultUnlocked === true) return items
  return items.map((item) => {
    if (item.accessScope !== 'vault') return item
    return {
      ...item,
      originalName: '密码箱文件',
      filename: '',
      mimeType: 'application/octet-stream',
      size: 0,
      url: '',
      kind: 'attachment',
      category: '密码箱',
      categoryPath: '密码箱',
      fileClass: 'other',
      sha256: '',
      article: null,
      workJournalLog: null,
      workJournalEvidence: null,
      feedback: null,
      createdAt: null,
      updatedAt: null,
      deletedAt: null,
      deletedBy: null,
      expiresAt: null,
      usage: {
        usageStatus: 'protected',
        usageStatusLabel: '已隐藏',
        referenceCount: 0,
        countByType: {}
      }
    }
  })
}

async function attachMediaCategoryPaths(items = []) {
  const pendingIds = [...new Set(items.map((item) => item.categoryId).filter((id) => mongoose.isObjectIdOrHexString(id)).map(String))]
  const categories = new Map()
  for (let depth = 0; pendingIds.length && depth < 3; depth += 1) {
    const currentIds = pendingIds.splice(0)
    const rows = await MediaCategory.find({ _id: { $in: currentIds } }).select('_id name parentId').lean()
    for (const row of rows) {
      categories.set(String(row._id), row)
      const parentId = row.parentId?.toString?.() || ''
      if (parentId && !categories.has(parentId)) pendingIds.push(parentId)
    }
  }

  return items.map((item) => {
    const path = []
    const visited = new Set()
    let currentId = String(item.categoryId || '')
    while (currentId && categories.has(currentId) && !visited.has(currentId)) {
      visited.add(currentId)
      const category = categories.get(currentId)
      path.unshift(category.name)
      currentId = category.parentId?.toString?.() || ''
    }
    return { ...item, categoryPath: path.join(' / ') || item.category || '未分类' }
  })
}

function normalizeRenamedOriginalName(value, fallbackName = '') {
  const nextName = String(value || '').trim().replace(/\s+/g, ' ')
  if (!nextName) {
    const error = new Error('资源名称不能为空')
    error.statusCode = 400
    error.code = 'MEDIA_RENAME_NAME_REQUIRED'
    throw error
  }

  const nextExt = path.extname(nextName)
  if (nextExt) {
    return nextName
  }

  const fallbackExt = path.extname(String(fallbackName || '').trim())
  return fallbackExt ? `${nextName}${fallbackExt}` : nextName
}

/**
 * 兼容现有文档导入等调用，底层复用统一校验、存储和登记。
 * @param {object} file 服务器接收的文件。
 * @param {object} user 当前用户。
 * @param {object} metadata 分类信息。
 * @returns {Promise<object>} 已登记的媒体信息。
 * @throws {Error} 分类、格式或存储失败时抛出。
 */
export async function createMediaFromFile(file, user, metadata = {}) {
  const media = await createResource(file, user, { scene: 'admin-library', retained: true, ...metadata })
  return media.toSafeJSON()
}

/**
 * 普通上传与分片完成共同使用统一文件服务，固定 ID 保证分片完成幂等。
 * @param {Array<object>} files 待入库临时文件。
 * @param {object} user 上传用户。
 * @param {object} metadata 分类和预分配 ID。
 * @returns {Promise<{items:Array,total:number}>} 登记结果。
 * @throws {Error} 任一文件失败时补偿本批登记和文件，原临时文件由上传入口清理。
 */
export async function createMediaFromFiles(files, user, metadata = {}) {
  const category = await resolveManualMediaCategory(metadata.category, user, metadata.categoryId)
  const created = []
  try {
    for (const [index, file] of files.entries()) {
      created.push(await createResource(file, user, {
        scene: 'admin-library', retained: true, category: category.name, categoryId: category._id,
        accessScope: category.accessMode === 'vault' ? 'vault' : 'public', mediaId: metadata.mediaIds?.[index]
      }))
    }
    // 普通 multipart 的临时文件已经复制入库，不再继续保留；分片原始内容由会话服务管理。
    await Promise.all(files.map((file) => fs.unlink(file.path).catch((error) => { if (error.code !== 'ENOENT') throw error })))
    return { items: created.map((media) => media.toSafeJSON()), total: created.length }
  } catch (error) {
    await Promise.allSettled(created.map(async (media) => {
      await removeResourceFile(media)
      await Media.deleteOne({ _id: media._id })
    }))
    throw error
  }
}

function buildMediaListQuery(options = {}) {
  const { kind, fileClass, keyword, usageStatus } = options
  const page = Math.max(1, Number(options.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 20))
  const query = options.deleted === 'true' || options.scope === 'trash'
    ? { deletedAt: { $exists: true, $ne: null } }
    : { deletedAt: null }
  Object.assign(query, getMediaListAccessQuery(options.actor))
  // 脱敏必须发生在筛选语义中；不能通过逐字搜索文件名或类型统计推断锁定内容。
  if (options.actor?.mediaVaultUnlocked !== true &&
    [keyword, kind, fileClass, usageStatus, options.scene, options.lifecycleStatus].some(Boolean)) {
    query.$and = [{ accessScope: { $ne: 'vault' } }]
  }
  if (options.resourcePicker) {
    query.accessScope = 'public'
    query.lifecycleStatus = { $nin: ['pending', 'deleting'] }
    query.scene = { $nin: ['feedback-image', 'work-journal-evidence', 'discussion-attachment', 'resume-photo', 'user-avatar'] }
    if (['home-gallery-image', 'weather-gallery-image'].includes(options.scene)) Object.assign(query, galleryImageQuery())
    if (options.scene === 'site-icon') Object.assign(query, siteIconQuery())
  }
  for (const field of ['scene', 'lifecycleStatus', 'accessScope']) {
    if (!options.resourcePicker && options[field]) query[field] = options[field]
  }

  // 页签只是同一资源库的查询视图，使用交集条件，不能覆盖账号及密码箱的可见范围。
  const workspaceConditions = getMediaWorkspaceConditions(options.workspace, options.actor?._id || options.actor?.id)
  if (workspaceConditions.length) query.$and = [...(query.$and || []), ...workspaceConditions]

  if (kind) {
    query.kind = kind
  }

  if (fileClass) {
    query.fileClass = fileClass
  }

  if (options.categoryId) {
    if (options.category) {
      const legacyCategoryQuery = {
        categoryId: null,
        category: normalizeMediaCategory(options.category)
      }
      if (options.categoryOwner && mongoose.isObjectIdOrHexString(options.categoryOwner)) {
        legacyCategoryQuery.uploader = options.categoryOwner
      }
      query.$and = query.$and || []
      query.$and.push({
        $or: [
          { categoryId: options.categoryId },
          legacyCategoryQuery
        ]
      })
    } else {
      query.categoryId = options.categoryId
    }
  } else if (options.category) {
    query.category = normalizeMediaCategory(options.category)
    // “待归档”仅统计未绑定编号的库存，不能把不同目录里的同名正式分类一起选中。
    if (options.legacyOnly === 'true' || options.legacyOnly === true) query.categoryId = null
    // 同名历史分类按上传人区分；该条件只能缩小账号原有的可见范围。
    if (options.categoryOwner && mongoose.isObjectIdOrHexString(options.categoryOwner)) {
      query.$and = [...(query.$and || []), { uploader: options.categoryOwner }]
    }
  }

  if (Array.isArray(options.excludeCategories) && options.excludeCategories.length > 0) {
    const excludedCategories = options.excludeCategories.map((item) => normalizeMediaCategory(item))

    if (query.category) {
      if (excludedCategories.includes(query.category)) {
        return { query: null, page, pageSize, usageStatus }
      }
    } else {
      query.category = { $nin: excludedCategories }
    }
  }

  if (keyword) {
    // 搜索的是文件名和分类文字；方括号等文件名字符不能被当作正则表达式。
    const search = String(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    query.$and = query.$and || []
    query.$and.push({ $or: [
      { originalName: { $regex: search, $options: 'i' } },
      { filename: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } }
    ] })
  }

  if (options.personalIds) query.$and = [...(query.$and || []), { _id: { $in: options.personalIds }, accessScope: 'public' }]
  return { query, page, pageSize, usageStatus }
}

const mediaAggregateObjectIdFields = new Set(['_id', 'categoryId', 'uploader'])

function castMediaAggregateObjectIds(value, field = '') {
  if (Array.isArray(value)) {
    return value.map((item) => castMediaAggregateObjectIds(item, field))
  }
  if (mediaAggregateObjectIdFields.has(field) && mongoose.isObjectIdOrHexString(value)) {
    return new mongoose.Types.ObjectId(value.toString())
  }
  if (!value || typeof value !== 'object') {
    return value
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key,
    castMediaAggregateObjectIds(item, key.startsWith('$') ? field : key)
  ]))
}

// 引用状态由历史字段和引用表共同决定，必须过滤后分页。游标仅保留当前批和请求页。
async function scanMediaUsage(query, usageStatus, page, pageSize, fileClass) {
  const skip = (page - 1) * pageSize
  const items = []
  const byFileClass = { image: 0, code: 0, document: 0, archive: 0, other: 0 }
  let total = 0
  let vaultRecordsPresent = false
  const cursor = Media.find(query).sort({ createdAt: -1, _id: -1 }).cursor({ batchSize: 80 })
  try {
    await cursor.eachAsync(async (batch) => {
      // 引用状态仍逐批权威核对，上传者信息只为命中当前页的记录加载。
      const summaries = await attachMediaReferenceSummaries(batch)
      for (const [index, item] of summaries.entries()) {
        if (item.usage.usageStatus !== usageStatus) continue
        byFileClass[item.fileClass] += 1
        if (item.accessScope === 'vault') vaultRecordsPresent = true
        if (fileClass && item.fileClass !== fileClass) continue
        if (total >= skip && items.length < pageSize) items.push({ doc: batch[index], usage: item.usage })
        total += 1
      }
    }, { batchSize: 80 })
  } finally {
    await cursor.close()
  }
  if (items.length) await Media.populate(items.map(item => item.doc), { path: 'uploader', select: 'username email role' })
  return {
    items: items.map(({ doc, usage }) => ({ ...doc.toSafeJSON(), usage })),
    total, statistics: { byFileClass, vaultRecordsPresent }
  }
}

/**
 * 按当前媒体访问范围及列表筛选条件聚合资源类型数量。
 * @param {object} options 兼容媒体列表查询条件，并通过 actor 限定可见资源。
 * @returns {Promise<{byFileClass: object, vaultRecordsPresent: boolean}>} 类型计数和当前筛选范围内的密码箱标记。
 * @throws {Error} 数据库聚合失败时透传 Mongoose 错误；排除条件冲突时返回零计数。
 */
export async function getMediaStatistics(options = {}) {
  const { query, usageStatus } = buildMediaListQuery(await withPersonalFilter(options))
  if (!query) {
    return {
      byFileClass: { image: 0, code: 0, document: 0, archive: 0, other: 0 },
      vaultRecordsPresent: false
    }
  }

  if (usageStatus === 'referenced' || usageStatus === 'unreferenced') {
    return (await scanMediaUsage(query, usageStatus, 1, 0)).statistics
  }

  const [groups, vaultCount] = await Promise.all([
    Media.aggregate([
      { $match: castMediaAggregateObjectIds(query) },
      { $group: { _id: options.actor?.mediaVaultUnlocked === true
        ? { $ifNull: ['$fileClass', 'other'] }
        : { $cond: [{ $eq: ['$accessScope', 'vault'] }, 'other', { $ifNull: ['$fileClass', 'other'] }] }, count: { $sum: 1 } } }
    ]),
    Media.exists({ ...query, accessScope: 'vault' })
  ])
  const byFileClass = { image: 0, code: 0, document: 0, archive: 0, other: 0 }
  groups.forEach(({ _id, count }) => {
    byFileClass[_id] = count
  })

  return { byFileClass, vaultRecordsPresent: Boolean(vaultCount) }
}

export async function listMedia(options = {}) {
  await ensureDefaultMediaCategory()
  const { query, page, pageSize, usageStatus } = buildMediaListQuery(await withPersonalFilter(options))
  if (!query) return { items: [], total: 0, page, pageSize }

  if (usageStatus === 'referenced' || usageStatus === 'unreferenced') {
    // 类型按钮统计所有匹配引用状态的文件，当前类型只影响文件页，复用一次扫描。
    const { fileClass, ...scanQuery } = query
    const { items, total, statistics } = await scanMediaUsage(scanQuery, usageStatus, page, pageSize, fileClass)

    return {
      items: maskLockedVaultMedia(await attachMediaCategoryPaths(items), options.actor),
      total,
      statistics,
      page,
      pageSize
    }
  }

  const skip = (page - 1) * pageSize

  const [media, total] = await Promise.all([
    Media.find(query)
      .populate('uploader', 'username email role')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(pageSize),
    Media.countDocuments(query)
  ])

  const items = maskLockedVaultMedia(await attachMediaCategoryPaths(await attachMediaReferenceSummaries(media)), options.actor)

  return {
    items,
    total,
    page,
    pageSize
  }
}

/**
 * 回收站只查询当前账号可操作的已删除文件，统计、筛选与分页使用同一个条件。
 * @param {object} options 已校验的关键词、类型、原分类、日期与排序。
 * @param {object} actor 已验证密码箱状态的账号。
 * @returns {Promise<object>} 当前页、占用空间和原分类可用性。
 * @throws {Error} 日期格式无效或数据库读取失败时拒绝。
 */
export async function listResourceTrash(options, actor) {
  const { query, page, pageSize } = buildMediaListQuery({ ...options, actor, scope: 'trash' })
  query.$and = [...(query.$and || []), getMediaAccessQuery(actor)]
  if (options.start) query.deletedAt.$gte = new Date(options.start)
  if (options.end) query.deletedAt.$lte = new Date(options.end)
  const sort = options.sort === 'size' ? { size: -1, _id: -1 } : { deletedAt: -1, _id: -1 }
  const [docs, summary] = await Promise.all([
    Media.find(query).sort(sort).skip((page - 1) * pageSize).limit(pageSize).populate('deletedBy', 'username'),
    Media.aggregate([{ $match: Media.find(query).cast(Media) }, { $group: { _id: null, total: { $sum: 1 }, bytes: { $sum: '$size' } } }])
  ])
  const available = new Set((await MediaCategory.distinct('_id', { _id: { $in: docs.map((d) => d.categoryId).filter(Boolean) } })).map(String))
  const items = await attachMediaCategoryPaths(docs.map((d) => ({
    id: String(d._id), category: d.category, categoryId: d.categoryId?.toString(), fileClass: d.fileClass,
    size: d.size, originalName: d.originalName, deletedAt: d.deletedAt, deletedByName: d.deletedBy?.username || '未知',
    deletionReason: d.deletionReason || '未填写', accessScope: d.accessScope,
    missingFolder: Boolean(d.categoryId && !available.has(String(d.categoryId)))
  })))
  return { items, total: summary[0]?.total || 0, bytes: summary[0]?.bytes || 0, page, pageSize }
}

export async function getMediaReferences(id, actor = null) {
  const media = await Media.findOne({ _id: id, ...getMediaAccessQuery(actor) })
  if (!media) {
    const error = new Error('媒体文件不存在')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }

  return getMediaReferenceDetail(media)
}

/**
 * 校验访问范围后取得媒体图片的 WebP 缩略图。
 * @param {string|object} id 媒体 ID。
 * @param {object|null} actor 当前登录用户及其密码箱会话状态。
 * @param {boolean} highQuality 是否为特殊格式按需生成高清预览。
 * @returns {Promise<object>} 授权媒体记录、缩略图路径或高清数据和字节数。
 * @throws {Error} 媒体不存在、不可见或不是图片时抛出对应 HTTP 业务错误。
 */
export async function getMediaThumbnail(id, actor = null, highQuality = false) {
  const media = await Media.findOne({ _id: id, deletedAt: null, ...getMediaAccessQuery(actor) }).lean()
  if (!media) {
    const error = new Error('媒体文件不存在')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }
  if (media.kind !== 'image' || !String(media.mimeType || '').startsWith('image/')) {
    const error = new Error('该资源不是可预览的图片')
    error.statusCode = 415
    error.code = 'MEDIA_THUMBNAIL_UNSUPPORTED'
    throw error
  }

  if (media.accessScope === 'private') await authorizeResourceRead(media, actor)

  if (highQuality && ['image/heic', 'image/heif', 'image/tiff', 'image/bmp'].includes(media.mimeType)) {
    const data = await getMediaThumbnailFile(media, true)
    return { media, data, size: data.length }
  }
  const filePath = await getMediaThumbnailFile(media)
  const stats = await fs.stat(filePath)
  return { media, filePath, size: stats.size }
}

export async function getMediaDeleteRisk(ids = [], actor = null) {
  const mediaList = await Media.find({ _id: { $in: ids }, deletedAt: null, ...getMediaAccessQuery(actor) })
    .populate('uploader', 'username email role')
  const items = []

  for (const media of mediaList) {
    const references = await findMediaReferences(media)
    items.push({
      media: media.toSafeJSON(),
      referenceCount: references.length,
      usageStatus: references.length > 0 ? 'referenced' : 'unreferenced',
      references: references.slice(0, 5)
    })
  }

  return {
    items,
    total: items.length,
    referencedCount: items.filter((item) => item.referenceCount > 0).length,
    unreferencedCount: items.filter((item) => item.referenceCount === 0).length
  }
}

export async function renameMedia(id, originalName, actor = null) {
  const media = await Media.findOne({ _id: id, deletedAt: null, ...getMediaAccessQuery(actor) })
  if (!media) {
    const error = new Error('媒体文件不存在')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }

  media.originalName = normalizeRenamedOriginalName(originalName, media.originalName)
  await media.save()

  return media.toSafeJSON()
}

/**
 * 调整单个素材的分类，复用批量迁移的预检和失败恢复。
 * @param {string} id 文件编号。
 * @param {string} categoryName 目标分类名。
 * @param {object} actor 当前账号。
 * @param {string} categoryId 分类编号，同名目录必须传入。
 * @param {string[]} confirmedVaultIds 用户已明确确认移出密码箱并公开的文件编号。
 * @returns {Promise<object>} 更新后的资源描述。
 * @throws {Error} 文件不可操作、仍有引用且需改变范围或移动失败时拒绝。
 */
export async function moveMediaCategory(id, categoryName, actor = null, categoryId = '', confirmedVaultIds = []) {
  const result = await applyMediaCategoryMove({
    ids: [id], categoryName, actor, categoryId, confirmedVaultIds, accessQuery: getMediaAccessQuery(actor),
    checkReferences: assertMediaHasNoBusinessReferences
  })
  return result.items[0]
}

/**
 * 批量调整素材分类，所有文件预检通过后才允许移动原件。
 * @param {string[]} ids 选择的文件编号。
 * @param {string} categoryName 目标分类名。
 * @param {object} actor 当前账号。
 * @param {string} categoryId 目标分类编号。
 * @param {string[]} confirmedVaultIds 用户已明确确认移出密码箱并公开的文件编号。
 * @returns {Promise<object>} 本批文件数、实际变化数和目标分类。
 * @throws {Error} 整批校验失败时不写入，执行失败时尝试恢复并报告结果。
 */
export async function moveMediaCategories(ids = [], categoryName, actor = null, categoryId = '', confirmedVaultIds = []) {
  const { summary } = await applyMediaCategoryMove({
    ids, categoryName, actor, categoryId, confirmedVaultIds, accessQuery: getMediaAccessQuery(actor),
    checkReferences: assertMediaHasNoBusinessReferences
  })
  return summary
}

export function getUploadSubdir() {
  const date = new Date()
  return path.join(
    resolveUploadRoot(),
    String(date.getFullYear()),
    String(date.getMonth() + 1).padStart(2, '0')
  )
}

function getUploadsRoot() {
  return resolveUploadRoot()
}

function getLegacyUploadsRoot() {
  return resolveLegacyUploadRoot()
}

function getAllowedUploadRoots(includePrivate = false, includeVault = false) {
  const roots = [getUploadsRoot()]
  const legacyRoot = getLegacyUploadsRoot()

  if (legacyRoot !== roots[0]) {
    roots.push(legacyRoot)
  }
  if (includePrivate) roots.push(path.resolve(resolveUploadRoot(), 'work-journal'))
  if (includeVault) roots.push(getVaultStorageRoot())

  return roots
}

export async function getMediaContent(id, actor) {
  const media = await Media.findOne({ _id: id, deletedAt: null, ...getMediaAccessQuery(actor) }).lean()
  if (!media || media.accessScope !== 'vault') {
    const error = new Error('媒体文件不存在')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }
  const filePath = await resolveResourcePath(media)
  if (!isPathInside(getVaultStorageRoot(), filePath)) {
    const error = new Error('密码箱文件路径无效')
    error.statusCode = 409
    error.code = 'MEDIA_VAULT_PATH_INVALID'
    throw error
  }
  try {
    const stats = await fs.stat(filePath)
    if (!stats.isFile()) throw new Error('not_file')
    return { media, filePath, size: stats.size }
  } catch (error) {
    if (error.code === 'ENOENT' || error.message === 'not_file') {
      const missing = new Error('媒体文件不存在')
      missing.statusCode = 404
      missing.code = 'MEDIA_FILE_MISSING'
      throw missing
    }
    throw error
  }
}

function isPathInside(parent, target) {
  const relative = path.relative(parent, target)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function collectCandidateStoragePaths(storagePath, fileUrl = '') {
  const candidates = []
  const addCandidate = (value) => {
    const normalized = String(value || '').trim()
    if (!normalized) {
      return
    }

    const resolved = path.resolve(normalized)
    if (!candidates.includes(resolved)) {
      candidates.push(resolved)
    }
  }

  addCandidate(storagePath)

  const normalizedUrl = String(fileUrl || '').trim()
  if (normalizedUrl.startsWith('/uploads/')) {
    const relativeUploadPath = normalizedUrl.replace(/^\/+/, '').replace(/\//g, path.sep)
    for (const uploadsRoot of getAllowedUploadRoots()) {
      addCandidate(path.join(uploadsRoot, relativeUploadPath.replace(new RegExp(`^uploads\\${path.sep}?`), '')))
    }
  }

  return candidates
}

async function removeStoredFile(storagePath, fileUrl = '', media = null) {
  if (media?.storageKey) return removeResourceFile(media)
  const allowedUploadRoots = getAllowedUploadRoots(media?.accessScope === 'private', media?.accessScope === 'vault')
  const candidates = collectCandidateStoragePaths(storagePath, fileUrl)
  let sawUnsafePath = false

  for (const targetPath of candidates) {
    if (!allowedUploadRoots.some((uploadsRoot) => isPathInside(uploadsRoot, targetPath))) {
      sawUnsafePath = true
      continue
    }

    try {
      await fs.unlink(targetPath)
      return true
    } catch (error) {
      if (error.code === 'ENOENT') {
        continue
      }
      throw error
    }
  }

  if (sawUnsafePath && candidates.length > 0) {
    return false
  }

  return false
}

export function deleteMedia(id, user, reason = '', compare = null) {
  return withResourceLocks([id, ...(compare?.keys || [])], async () => {
    // 仅维护检查传入服务端复核函数，同时锁住准备保留的副本。
    if (compare) await compare.validate()
    return deleteMediaLocked(id, user, reason)
  })
}

async function deleteMediaLocked(id, user, reason) {
  const media = await Media.findOne({ _id: id, deletedAt: null, ...getMediaAccessQuery(user) })
  if (!media) {
    const error = new Error('媒体文件不存在')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }

  await assertMediaHasNoBusinessReferences(media)

  media.deletedAt = new Date()
  media.deletionReason = reason || '媒体资产手动移除'
  media.deletedBy = user?._id || null
  await media.save()

  return { id, deleted: true, mode: 'soft' }
}

async function assertMediaHasNoBusinessReferences(media) {
  // 版本组仍是权威来源，反向索引暂时缺失时也要保护原件和旧链接。
  if (await MediaVersion.exists({ 'entries.mediaId': media._id })) {
    throw resourceError(409, 'MEDIA_REFERENCED', '请先在文件版本中解除版本组')
  }
  const references = await findMediaReferences(media)
  const activeShares = references.filter((item) => item.type === 'resourceShare')
  if (activeShares.length) {
    throw Object.assign(new Error(`该资源仍被 ${activeShares.length} 个有效资源分享引用，不能删除`), {
      statusCode: 409, code: 'MEDIA_ACTIVE_SHARE_REFERENCE'
    })
  }
  if (references.length === 0) return

  const error = new Error(`该资源仍被 ${references.length} 处业务引用，不能删除`)
  error.statusCode = 409
  error.code = 'MEDIA_REFERENCED'
  error.details = {
    referenceCount: references.length,
    references: references.slice(0, 10)
  }
  throw error
}

function assertCompleteMediaBatch(ids, mediaList) {
  // 先核对整批范围，避免遇到无权访问或已不存在的后续 ID 时，前面的文件已经变更。
  if (new Set(ids.map(String)).size !== ids.length || mediaList.length !== ids.length) {
    const error = new Error('部分文件不存在或不可操作，请刷新列表后重试')
    error.statusCode = 409
    error.code = 'MEDIA_BATCH_CHANGED'
    throw error
  }
}

export async function batchDeleteMedia(ids, user) {
  if (!Array.isArray(ids) || ids.length === 0) {
    const error = new Error('请选择要删除的媒体文件')
    error.statusCode = 400
    error.code = 'MEDIA_IDS_REQUIRED'
    throw error
  }

  const mediaList = await Media.find({ _id: { $in: ids }, deletedAt: null, ...getMediaAccessQuery(user) })
  assertCompleteMediaBatch(ids, mediaList)
  for (const media of mediaList) {
    await assertMediaHasNoBusinessReferences(media)
  }

  let deletedCount = 0
  for (const id of ids) {
    await deleteMedia(id, user)
    deletedCount += 1
  }

  return { deletedCount }
}

export async function restoreMedia(id, actor = null) {
  return withResourceLocks([id], () => restoreMediaLocked(id, actor))
}

async function restoreMediaLocked(id, actor) {
  const media = await Media.findOne({ _id: id, deletedAt: { $exists: true, $ne: null }, ...getMediaAccessQuery(actor) })
  if (!media) {
    const error = new Error('回收站中未找到该媒体文件')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }

  if (media.categoryId && !await MediaCategory.exists({ _id: media.categoryId })) {
    if (media.accessScope !== 'public' || media.scene !== 'admin-library') {
      throw resourceError(409, 'MEDIA_FOLDER_MISSING', '原业务分类已不存在，请先恢复分类')
    }
    const fallback = await resolveManualMediaCategory('', { _id: media.uploader })
    media.categoryId = fallback._id
    media.category = fallback.name
  }
  media.deletedAt = null
  media.deletionReason = ''
  media.deletedBy = null
  // 用户明确恢复的文件视为主动保留，不能因回收前的待绑定期限立即再次被清理。
  if (['pending', 'deleting'].includes(media.lifecycleStatus)) {
    media.lifecycleStatus = 'retained'
    media.expiresAt = null
  }
  await media.save()

  return media.toSafeJSON()
}

export async function batchRestoreMedia(ids, actor = null) {
  if (!Array.isArray(ids) || ids.length === 0) {
    const error = new Error('请选择要恢复的媒体文件')
    error.statusCode = 400
    error.code = 'MEDIA_IDS_REQUIRED'
    throw error
  }

  const mediaList = await Media.find({ _id: { $in: ids }, deletedAt: { $ne: null }, ...getMediaAccessQuery(actor) })
  assertCompleteMediaBatch(ids, mediaList)
  let restoredCount = 0
  for (const id of ids) {
    await restoreMedia(id, actor)
    restoredCount += 1
  }

  return { restoredCount }
}

/**
 * 彻底删除回收站中的单个资源，和恢复操作共用同一把文件锁。
 * @param {string} id 资源编号。
 * @param {object} actor 执行清理的账号。
 * @returns {Promise<object>} 删除结果及磁盘原件移除状态。
 * @throws {Error} 已恢复、引用未解除或文件不可操作时拒绝清理。
 */
export function permanentDeleteMedia(id, actor = null) {
  return withResourceLocks([id], () => permanentDeleteMediaLocked(id, actor))
}

/**
 * 每次仅按显式启用的保留策略处理已到期的新回收记录。按时间和身份复核，排除历史、受管及私人资源。
 * @param {Date} now 本次检查时间。
 * @returns {Promise<object>} 自动清理数量和受保护数量。
 * @throws {Error} 无法读取策略或数据库不可用时停止，单项核对失败不强删。
 */
export async function expireMediaTrash(now = new Date()) {
  const policy = await Setting.findOne({ key: 'mediaTrashPolicy' }).lean()
  const days = policy?.value?.days
  const from = new Date(policy?.value?.since)
  const result = { removed: 0, skipped: 0 }
  if (!Number.isInteger(days) || days < 7 || days > 365 || !Number.isFinite(+from)) return result
  const filter = {
    deletedAt: { $gte: from, $lte: new Date(+now - days * 86400000) },
    accessScope: 'public', scene: 'admin-library', lifecycleStatus: 'retained',
    feedback: null, workJournalLog: null, storageKey: /^public\//
  }
  const files = await Media.find(filter).select('_id deletedAt').lean()
  for (const file of files) {
    try {
      await withResourceLocks([file._id], async () => {
        const current = await Media.findOne({ ...filter, _id: file._id, deletedAt: file.deletedAt })
        if (!current || !current.uploader || isSystemMediaCategory(current.category) ||
          !await MediaCategory.exists({ _id: current.categoryId, system: false, owner: current.uploader }) ||
          !await Setting.exists({ _id: policy._id, updatedAt: policy.updatedAt })) {
          result.skipped++
          return
        }
        await permanentDeleteMediaLocked(file._id, { _id: current.uploader })
        result.removed++
      })
    } catch {
      result.skipped++
    }
  }
  return result
}

async function permanentDeleteMediaLocked(id, actor, { journalCleanup = false } = {}) {
  const media = await Media.findOne({ _id: id, ...getMediaAccessQuery(actor) })
  if (!media) {
    const error = new Error('媒体文件不存在')
    error.statusCode = 404
    error.code = 'MEDIA_NOT_FOUND'
    throw error
  }

  const blockingShares = await findBlockingMediaShares(media._id)
  if (blockingShares.length > 0) {
    const error = new Error(`该资源仍被 ${blockingShares.length} 个有效分享引用，请先撤销相关分享`)
    error.statusCode = 409
    error.code = 'MEDIA_ACTIVE_SHARE_REFERENCE'
    error.details = {
      shares: blockingShares.map((share) => ({
        id: share._id.toString(),
        name: share.name,
        publicId: share.publicId
      }))
    }
    throw error
  }

  if (!journalCleanup) {
    await assertMediaHasNoBusinessReferences(media)
    // 旧页面可能仍保留已恢复的记录，必须在文件锁内、移除原件前核对当前状态。
    if (!media.deletedAt) {
      throw Object.assign(new Error('文件已不在回收站，未执行彻底删除，请刷新后重试'), {
        statusCode: 409, code: 'MEDIA_NOT_IN_TRASH'
      })
    }
  }

  if (media.accessScope === 'private' && !media.storageKey) {
    const privateRoot = path.resolve(resolveUploadRoot(), 'work-journal')
    const privatePath = path.resolve(media.storagePath)
    const relative = path.relative(privateRoot, privatePath)
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      const error = new Error('工作日志图片存储路径无效，已阻止删除')
      error.statusCode = 409
      error.code = 'MEDIA_PRIVATE_PATH_INVALID'
      throw error
    }
  }

  const fileRemoved = await removeStoredFile(media.storagePath, media.url, media)
  await removeMediaThumbnail(id)

  if (media.workJournalEvidence) {
    await WorkLog.updateOne(
      { _id: media.workJournalLog, 'evidence._id': media.workJournalEvidence },
      { $pull: { evidence: { _id: media.workJournalEvidence } } }
    )
  }

  await MediaReference.deleteMany({ mediaId: id })
  await MediaMark.deleteMany({ mediaId: id })
  await Media.findByIdAndDelete(id)
  return { id, deleted: true, mode: 'permanent', fileRemoved }
}

export async function permanentlyDeleteWorkJournalMedia(id, actor) {
  const media = await Media.findOne({ _id: id, accessScope: 'private', category: '工作日志', ...getMediaAccessQuery(actor) })
  if (!media) return { deleted: false, fileRemoved: false }
  const blockingShares = await findBlockingMediaShares(media._id)
  if (blockingShares.length > 0) {
    const error = new Error('该工作日志图片仍被有效分享引用，请先撤销相关分享')
    error.statusCode = 409
    error.code = 'MEDIA_ACTIVE_SHARE_REFERENCE'
    throw error
  }

  if (media.accessScope === 'private' && !media.storageKey) {
    const privateRoot = path.resolve(resolveUploadRoot(), 'work-journal')
    const privatePath = path.resolve(media.storagePath)
    const relative = path.relative(privateRoot, privatePath)
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      const error = new Error('工作日志图片存储路径无效，已阻止删除')
      error.statusCode = 409
      error.code = 'MEDIA_PRIVATE_PATH_INVALID'
      throw error
    }
  }
  // 工作日志删除流程负责先移除或级联删除凭证关系，再由此专用入口清理私有文件。
  await MediaReference.deleteMany({ mediaId: media._id, targetType: 'work-log' })
  return withResourceLocks([media._id], () => permanentDeleteMediaLocked(media._id, actor, { journalCleanup: true }))
}

/**
 * 在整批文件锁内校验回收站状态和引用，任何一项已恢复时整批不执行。
 * @param {string[]} ids 回收站资源编号，禁止空列表或重复编号。
 * @param {object} actor 当前账号。
 * @returns {Promise<{deletedCount:number,removedFileCount:number}>} 记录与原件清理数量。
 * @throws {Error} 状态改变、不可访问、仍被引用或存储异常时拒绝或中止。
 */
export async function batchPermanentDeleteMedia(ids, actor = null) {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw Object.assign(new Error('请选择要彻底删除的媒体文件'), { statusCode: 400, code: 'MEDIA_IDS_REQUIRED' })
  }
  return withResourceLocks(ids, async () => {
    const mediaList = await Media.find({
      _id: { $in: ids }, deletedAt: { $exists: true, $ne: null }, ...getMediaAccessQuery(actor)
    })
    assertCompleteMediaBatch(ids, mediaList)
    for (const media of mediaList) await assertMediaHasNoBusinessReferences(media)

    let removedFileCount = 0
    for (const media of mediaList) {
      const result = await permanentDeleteMediaLocked(media._id, actor)
      if (result.fileRemoved) removedFileCount += 1
    }
    return { deletedCount: mediaList.length, removedFileCount }
  })
}

/**
 * 仅清理发起操作时已可见的回收站文件，等待期间恢复的记录会触发整批复核。
 * @param {object} actor 当前账号。
 * @param {boolean} ordinaryOnly 只处理普通资源，即使已验证密码箱也不清空其内容。
 * @returns {Promise<object>} 回收站为空时返回零计数。
 * @throws {Error} 整批核对失败时保留文件并提示刷新。
 */
export async function emptyMediaTrash(actor = null, ordinaryOnly = false) {
  const ids = await Media.distinct('_id', {
    deletedAt: { $exists: true, $ne: null }, ...getMediaAccessQuery(actor),
    ...(ordinaryOnly ? { accessScope: { $ne: 'vault' } } : {})
  })
  if (!ids.length) return { deletedCount: 0, removedFileCount: 0 }
  return batchPermanentDeleteMedia(ids, actor)
}
