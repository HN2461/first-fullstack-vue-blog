import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { User } from '#modules/user/models/User.js'
import { getBusinessDate } from '#utils/businessDate.js'
import { Media } from '../models/Media.js'
import { MediaEvent, MediaLimit, StorageSnapshot } from '../models/MediaManagement.js'
import { resolveUploadPolicy } from './uploadPolicy.service.js'
import { RESOURCE_SCENES, resourceError } from '../constants/resourceScenes.js'
import { isSystemMediaCategory } from '../constants/mediaCategories.js'
import { getResourceStorageAreas, resolveResourcePath } from './resourceStorage.service.js'
import { getMediaStorageUsage } from './mediaStorage.service.js'
import { attachMediaReferenceSummaries, findMediaReferences } from './mediaReference.service.js'
import { getMediaThumbnailFile, removeMediaThumbnail } from './mediaThumbnail.service.js'
import { withResourceLocks } from './resourceLock.service.js'
import { getSettings } from '#modules/settings/services/setting.service.js'
import { getMediaUploadCapacity } from './mediaUploadGuard.service.js'
import { deleteMedia, expireMediaTrash } from './media.service.js'

const active = { deletedAt: null, accessScope: { $ne: 'vault' } }
const day = 86400000

function sceneName(scene) {
  return RESOURCE_SCENES[scene]?.label || scene || '历史素材'
}

function isPersonalAsset(file) {
  return file.accessScope === 'public' && file.scene === 'admin-library' && file.lifecycleStatus === 'retained' &&
    !file.feedback && !file.workJournalLog && !isSystemMediaCategory(file.category)
}

function describe(file) {
  return {
    id: String(file._id), name: file.originalName, bytes: file.size, category: file.category,
    scene: sceneName(file.scene), createdAt: file.createdAt, fileClass: file.fileClass,
    owner: file.uploader?.username || '未知', accessScope: file.accessScope,
    collectible: isPersonalAsset(file)
  }
}

function summarize(items, group) {
  const rows = new Map()
  for (const file of items) {
    const key = group(file)
    const row = rows.get(key) || { id: key, name: key, count: 0, bytes: 0 }
    row.count++
    row.bytes += file.size
    rows.set(key, row)
  }
  return [...rows.values()].sort((a, b) => b.bytes - a.bytes)
}

/**
 * 按业务、类型和上传人统计已登记原件。物理目录独立展示，避免重复相加。
 * @param {boolean} refresh 是否强制刷新磁盘占用。
 * @returns {Promise<object>} 汇总、最近快照和大文件排行；不输出服务器目录。
 * @throws {Error} 查询失败时拒绝，部分目录无法读取时不记录快照。
 */
export async function storageOverview(refresh = false) {
  const [storage, files, trash] = await Promise.all([
    getMediaStorageUsage({ refresh }),
    Media.find(active).select('originalName size scene uploader category fileClass mimeType accessScope createdAt').populate('uploader', 'username').lean(),
    Media.aggregate([{ $match: { deletedAt: { $ne: null }, accessScope: { $ne: 'vault' } } }, { $group: { _id: null, bytes: { $sum: '$size' }, count: { $sum: 1 } } }])
  ])
  const disk = await fs.statfs(getResourceStorageAreas()[0].path).catch(() => null)
  if (storage.status === 'available') {
    await StorageSnapshot.updateOne({ _id: getBusinessDate() }, {
      $set: { bytes: storage.totalBytes, count: storage.fileCount }
    }, { upsert: true })
  }
  const snapshots = await StorageSnapshot.find().sort({ _id: -1 }).limit(30).lean()
  const types = { image: '图片', video: '视频', audio: '音频', code: '代码', document: '文档', archive: '压缩包', other: '其他' }
  const typeOf = (f) => types[f.mimeType?.split('/')[0]] || types[f.fileClass] || '其他'
  const entries = files.map((file) => ({ ...describe(file), type: typeOf(file) }))
  return {
    storage, snapshots, free: disk ? disk.bavail * disk.bsize : null, capacity: disk ? disk.blocks * disk.bsize : null,
    trash: trash[0] || { bytes: 0, count: 0 },
    byType: summarize(files, typeOf), byScene: summarize(files, (f) => sceneName(f.scene)),
    byOwner: summarize(files, (f) => f.uploader?.username || '未知'),
    recent: [7, 30].map((days) => {
      const added = files.filter((f) => Date.now() - f.createdAt < days * day)
      return { days, count: added.length, bytes: added.reduce((total, f) => total + f.size, 0) }
    }),
    entries: entries.sort((a, b) => b.bytes - a.bytes)
  }
}

/**
 * 获取实际上传规则及每个用户设置的限制；不返回密码箱单独明细。
 * @returns {Promise<object>} 规则和限额，未设置的限制为零。
 * @throws {Error} 读取设置或用户失败时拒绝。
 */
export async function uploadPolicies() {
  const [users, limits, settings, usage] = await Promise.all([
    User.find().select('username').sort({ username: 1 }).lean(), MediaLimit.find().lean(), getSettings(),
    Media.aggregate([{ $match: { accessScope: { $ne: 'vault' } } }, { $group: { _id: '$uploader', bytes: { $sum: '$size' } } }])
  ])
  const userLimits = new Map(limits.map((limit) => [String(limit._id), limit]))
  const used = new Map(usage.map((row) => [String(row._id), row.bytes]))
  return {
    limits: {
      mediaPrebuildThumbnail: Boolean(settings.mediaPrebuildThumbnail),
      mediaThumbnailSize: settings.mediaThumbnailSize ?? 640, mediaThumbnailQuality: settings.mediaThumbnailQuality ?? 78,
      mediaConcurrency: settings.mediaConcurrency ?? getMediaUploadCapacity().maxConcurrent,
      mediaRetryCount: settings.mediaRetryCount ?? 2, mediaSessionHours: settings.mediaSessionHours ?? 24
    },
    maxConcurrent: getMediaUploadCapacity().maxConcurrent,
    retention: settings.mediaTrashPolicy || { days: 0 },
    users: users.map((user) => ({
      id: String(user._id), name: user.username, bytes: used.get(String(user._id)) || 0,
      capacityMB: 0, dailyMB: 0, dailyFiles: 0, ...userLimits.get(String(user._id))
    })),
    scenes: Object.keys(RESOURCE_SCENES).map(id => {
      const { allowedExtensions, ...policy } = resolveUploadPolicy(id, settings)
      const extensions = allowedExtensions && policy.imageFormats
        ? allowedExtensions.filter(ext => policy.imageFormats.includes(['.jpeg', '.jpg', '.jfif'].includes(ext) ? 'jpeg' : ext.slice(1)))
        : null
      return { id, ...policy, extensions }
    })
  }
}

/**
 * 仅修改指定账号的上传配额，不清理已存在的文件。
 * @param {string} id 用户编号。
 * @param {object} input 校验后的配额，零代表不限制。
 * @returns {Promise<object>} 生效的限制。
 * @throws {Error} 账号不存在时拒绝。
 */
export async function setLimit(id, input) {
  if (!await User.exists({ _id: id })) throw resourceError(404, 'USER_NOT_FOUND', '用户不存在')
  return MediaLimit.findByIdAndUpdate(id, { $set: input }, { upsert: true, returnDocument: 'after' }).lean()
}

async function contentHash(filePath) {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(filePath)) digest.update(chunk)
  return digest.digest('hex')
}

/**
 * 对完全相同且属于同一用户的普通素材重新读取原件，再复用单文件回收与引用保护。
 * @param {string} id 待回收副本。
 * @param {string} keep 需保留的另一份原件。
 * @param {object} actor 维护管理员。
 * @returns {Promise<object>} 仅软删除目标资源。
 * @throws {Error} 身份、内容或引用有变化时不执行。
 */
export function recycleDuplicate(id, keep, actor) {
  return deleteMedia(id, actor, '人工确认重复文件', {
    keys: [keep],
    async validate() {
      const files = await Media.find({
        _id: { $in: [id, keep] }, deletedAt: null, accessScope: 'public',
        scene: 'admin-library', lifecycleStatus: 'retained'
      }).lean()
      if (files.length === 2 && files.every(isPersonalAsset) && files[0].uploader && String(files[0].uploader) === String(files[1].uploader)) {
        const paths = await Promise.all(files.map((file) => resolveResourcePath(file)))
        if (paths[0] !== paths[1] && await contentHash(paths[0]) === await contentHash(paths[1])) return
      }
      throw resourceError(409, 'MEDIA_DUPLICATE_CHANGED', '仅可整理同一用户的两份相同公开素材，请重新检查')
    }
  })
}

async function imageFeatures(filePath) {
  // 只做视觉候选提示，不基于相似度执行任何合并或删除。
  const pixels = await sharp(filePath, { limitInputPixels: 64000000 }).rotate()
    .resize(9, 8, { fit: 'fill' }).greyscale().raw().timeout({ seconds: 10 }).toBuffer()
  const bits = []
  for (let i = 0; i < 72; i++) if (i % 9) bits.push(pixels[i - 1] > pixels[i])
  return bits
}

async function checkFile(file) {
  try {
    const path = await resolveResourcePath(file, { allowMissing: true })
    if (!path) return '原件缺失'
    const { size } = await fs.stat(path)
    return !size ? '空文件' : size !== file.size ? '大小不符' : '正常'
  } catch {
    return '无法核对'
  }
}

const pending = new Map()

/**
 * 同类检查共享一次运行，跨范围重复文件不分组；仅提供结果，清理仍须逐个复核引用。
 * @param {string} mode 检查类型。
 * @returns {Promise<object>} 结果、跳过数量和扫描时间，不包含磁盘路径或文件摘要。
 * @throws {Error} 扫描查询或引用核对失败时整体拒绝，避免误判。
 */
export function inspectMedia(mode) {
  if (!pending.has(mode)) pending.set(mode, inspect(mode).finally(() => pending.delete(mode)))
  return pending.get(mode)
}

async function inspect(mode) {
  const similar = mode === 'similar'
  const duplicates = similar || mode === 'duplicates'
  const docs = await Media.find({ ...active, ...(similar ? { kind: 'image' } : {}) }).populate('uploader', 'username').sort({ size: -1, createdAt: 1 })
  const rows = []
  let skipped = 0
  const groups = new Map()
  const sizes = new Map()
  const scope = (f) => [f.uploader?._id, f.accessScope, similar ? '' : f.size].join(':')
  for (const file of docs) sizes.set(scope(file), (sizes.get(scope(file)) || 0) + 1)
  const candidates = duplicates ? docs.filter((f) => f.uploader && sizes.get(scope(f)) > 1) : docs
  const usage = mode === 'files' ? [] : await attachMediaReferenceSummaries(candidates)
  for (const [i, file] of candidates.entries()) {
    const row = { ...describe(file), usage: usage[i]?.usage }
    if (mode === 'files') {
      row.status = await checkFile(file)
      if (row.status !== '正常') rows.push(row)
    } else if (mode === 'references') {
      const { referenceCount, pendingCount } = row.usage
      // 即便列表摘要为零，也需交叉检查修订稿及旧业务引用。
      const refs = await findMediaReferences(file)
      row.status = pendingCount || refs.some((r) => r.status === 'pending') ? '待核对' : refs.some((r) => r.status === 'trash') ? '回收站引用'
        : refs.length !== referenceCount ? '引用异常' : referenceCount > 1 ? '多处引用' : referenceCount ? '正常引用' : '疑似未引用'
      row.fileStatus = await checkFile(file)
      row.usage = { ...row.usage, referenceCount: refs.length }
      rows.push(row)
    } else {
      try {
        await withResourceLocks([file._id], async () => {
          // 扫描较慢，实际读盘前再次确认文件未被移入密码箱。
          const current = await Media.findOne({ ...active, _id: file._id, accessScope: file.accessScope, uploader: file.uploader._id }).lean()
          if (!current) {
            skipped++
            return
          }
          const path = await resolveResourcePath(current)
          if ((await fs.stat(path)).size !== file.size) {
            skipped++
            return
          }
          const key = scope(file)
          if (similar) {
            const features = await imageFeatures(path)
            const matches = groups.get(key) || []
            let group = matches.find((g) => g.features.filter((bit, j) => bit !== features[j]).length <= 5)
            if (!group) {
              group = { features, files: [] }
              matches.push(group)
            }
            group.files.push(row)
            groups.set(key, matches)
          } else {
            const hash = key + ':' + await contentHash(path)
            const group = groups.get(hash) || []
            group.push(row)
            groups.set(hash, group)
          }
        })
      } catch {
        skipped++
      }
    }
  }
  let groupCount = 0
  let possible = 0
  const sets = similar ? [...groups.values()].flat().map((g) => g.files) : [...groups.values()]
  for (const files of sets) {
    if (files.length < 2) continue
    groupCount++
    files.sort((a, b) => b.usage.referenceCount - a.usage.referenceCount)
    files.forEach((row, i) => {
      if (!similar && i && row.collectible && files[0].collectible && !row.usage.referenceCount) possible += row.bytes
      rows.push({ ...row, group: groupCount, status: i ? '待比较' : '建议保留' })
    })
  }
  return { rows, skipped, groupCount, possible, scannedAt: new Date() }
}

/**
 * 批次有界且串行重建，拒绝密码箱与回收站中的原件。
 * @param {string[]} ids 需要重建的图片编号。
 * @returns {Promise<object>} 成功数和失败的编号。
 * @throws {Error} 单项失败保留原件并计入失败列表。
 */
export async function rebuildPreviews(ids) {
  const failed = []
  for (const id of ids) {
    try {
      await withResourceLocks([id], async () => {
        const media = await Media.findOne({ ...active, _id: id, kind: 'image' })
        if (!media) throw new Error('图片不可用')
        await resolveResourcePath(media)
        await removeMediaThumbnail(id)
        await getMediaThumbnailFile(media)
      })
    } catch { failed.push(id) }
  }
  return { failed, succeeded: ids.length - failed.length }
}

/**
 * 读取指定页审计事件，不包含请求正文或私人资源名。
 * @param {object} options 页码、数量和动作筛选。
 * @returns {Promise<object>} 操作日志与总数。
 * @throws {Error} 数据库异常向上返回。
 */
export async function listEvents({ page, pageSize, action }) {
  const filter = action ? { action } : {}
  const [events, total, actions] = await Promise.all([
    MediaEvent.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).populate('actor', 'username').lean(),
    MediaEvent.countDocuments(filter), MediaEvent.distinct('action')
  ])
  // 公开素材后来可能转入密码箱。按当前范围过滤旧的上传和缩略图事件，已删除的编号也不再返回。
  const hasFileId = (e) => ['上传登记', '缩略图生成失败'].includes(e.action) && /^[a-f0-9]{24}$/i.test(e.subject)
  const fileIds = events.filter(hasFileId).map((e) => e.subject)
  const visible = new Set(fileIds.length
    ? (await Media.distinct('_id', { _id: { $in: fileIds }, accessScope: 'public' })).map(String)
    : [])
  return {
    items: events.map((e) => ({
      id: String(e._id), actor: e.actor?.username || '系统', action: e.action,
      subject: hasFileId(e) && !visible.has(e.subject) ? '受保护资源' : e.subject, status: e.status, date: e.createdAt
    })),
    total, actions
  }
}

/**
 * 定时补全每日存储快照，回收策略默认关闭。
 * @returns {NodeJS.Timeout} 后台计时器，不阻塞退出。
 * @throws {Error} 任务失败时记录日志，下一周期重试。
 */
export function startMediaMaintenance() {
  let running = false
  const timer = setInterval(async () => {
    if (running) return
    running = true
    try {
      const { removed, skipped } = await expireMediaTrash()
      if (removed || skipped) await MediaEvent.create({
        action: '定期清理', subject: '清理 ' + removed + ' 项，跳过 ' + skipped + ' 项', status: 200
      })
      if (removed || !await StorageSnapshot.exists({ _id: getBusinessDate() })) await storageOverview(true)
    } catch (cause) {
      console.error('资源维护定时检查失败', cause.message)
    } finally {
      running = false
    }
  }, 3600000)
  timer.unref()
  return timer
}
