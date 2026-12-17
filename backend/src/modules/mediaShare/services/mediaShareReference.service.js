import { Media } from '#modules/media/models/Media.js'
import { MediaSharePackage } from '../models/MediaSharePackage.js'
import { MediaShareSession } from '../models/MediaShareSession.js'

/**
 * 计算访问资格，读取和删除保护共用相同的过期边界。
 * @param {object} share 含有效期和领取次数的分享记录。
 * @param {Date} now 整批核对时间。
 * @returns {string} 已撤销、过期、名额用尽或有效状态。
 * @throws {Error} 纯计算，无到期日或名额上限时忽略对应限制。
 */
export function getShareStatus(share, now = new Date()) {
  if (share.status === 'revoked') return 'revoked'
  if (share.expiresAt && share.expiresAt <= now) return 'expired'
  if (share.maxAccessCount !== null && share.accessCount >= share.maxAccessCount) return 'exhausted'
  return 'active'
}

// 名额耗尽只会拒绝新访客。已领取且版本仍有效的会话在到期前仍能下载。
async function classifyShares(shares) {
  const now = new Date()
  const exhausted = shares.filter((share) => getShareStatus(share, now) === 'exhausted')
  const sessions = exhausted.length ? await MediaShareSession.find({
    share: { $in: exhausted.map((item) => item._id) }, expiresAt: { $gt: now }
  }).select('share accessVersion').lean() : []
  const active = new Set(sessions.map((session) => `${session.share}:${session.accessVersion}`))
  return shares.map((share) => {
    const status = getShareStatus(share, now)
    const blocking = status === 'active' || (status === 'exhausted' && active.has(`${share._id}:${share.accessVersion}`))
    return { ...share, status, blocking }
  })
}

function toMediaShareReference(share) {
  return {
    type: 'resourceShare',
    typeLabel: '资源分享',
    ownerId: share._id.toString(),
    ownerUserId: share.createdBy?.toString?.() || '',
    ownerTitle: share.name,
    ownerSubtitle: share.publicId,
    routePath: '/console/manage/media-shares',
    routeQuery: {
      shareId: share._id.toString(),
      keyword: share.name
    },
    status: share.status,
    blocking: share.blocking,
    updatedAt: share.updatedAt
  }
}

export async function findMediaShareReferences(mediaId) {
  if (!mediaId) return []
  const shares = await MediaSharePackage.find({ 'entries.media': mediaId })
    .select('name publicId status createdBy updatedAt accessVersion expiresAt accessCount maxAccessCount')
    .sort({ updatedAt: -1 })
    .lean()

  return (await classifyShares(shares)).map(toMediaShareReference)
}

/**
 * 批量统计一组媒体分别被多少个资源分享包引用。
 * @param {Array<string|object>} mediaIds 媒体 ID 或 Mongoose ObjectId。
 * @returns {Promise<Map<string, number>>} 以媒体 ID 为键的分享引用数量。
 * @throws {Error} 数据库查询失败时透传 Mongoose 错误；空数组返回空计数映射。
 */
export async function countMediaShareReferencesByMediaIds(mediaIds = []) {
  const uniqueIds = [...new Map(mediaIds.map((id) => [id.toString(), id])).values()]
  const counts = new Map(uniqueIds.map((id) => [id.toString(), 0]))
  if (uniqueIds.length === 0) return counts

  const shares = await MediaSharePackage.find({ 'entries.media': { $in: uniqueIds } })
    .select('entries.media status accessVersion expiresAt accessCount maxAccessCount')
    .lean()

  for (const share of await classifyShares(shares)) {
    if (!share.blocking) continue
    const referencedIds = new Set((share.entries || []).map((entry) => entry.media?.toString?.()).filter(Boolean))
    for (const id of referencedIds) {
      if (counts.has(id)) counts.set(id, counts.get(id) + 1)
    }
  }

  return counts
}

export async function findBlockingMediaShares(mediaId) {
  const shares = await MediaSharePackage.find({ 'entries.media': mediaId })
    .select('name publicId status accessVersion expiresAt accessCount maxAccessCount')
    .lean()
  return (await classifyShares(shares)).filter((share) => share.blocking)
}

export async function attachShareEntryAvailability(share) {
  const availableMedia = await Media.find({
    _id: { $in: share.entries.map((entry) => entry.media) }
  }).select('_id').lean()
  const availableIds = new Set(availableMedia.map((item) => item._id.toString()))

  return share.entries.map((entry) => ({
    entryId: entry.entryId,
    originalName: entry.originalName,
    mimeType: entry.mimeType,
    size: entry.size,
    fileClass: entry.fileClass,
    available: availableIds.has(entry.media.toString())
  }))
}
