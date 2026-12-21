import { Media } from '../models/Media.js'
import { MediaLimit, MediaEvent } from '../models/MediaManagement.js'
import { resourceError } from '../constants/resourceScenes.js'
import { env } from '#config/env'
import { getBusinessDate } from '#utils/businessDate.js'
import { withResourceLocks } from './resourceLock.service.js'

const MB = 1024 * 1024

/**
 * 对每次最终入库做串行配额检查，回收站及密码箱也占空间，统计只供该用户的写入检查使用。
 * @param {object} record 由服务端构造的媒体记录。
 * @returns {Promise<object>} 已保存的资源。
 * @throws {Error} 超出总量、单日字节或单日文件数时拒绝，由上传服务清理未登记文件。
 */
export function saveWithQuota(record) {
  return withResourceLocks(['quota:' + record.uploader], async () => {
    const limit = await MediaLimit.findById(record.uploader).lean()
    if (limit) {
      const today = getBusinessDate()
      const [storage] = await Media.aggregate([
        { $match: { uploader: limit._id } },
        { $group: { _id: null, bytes: { $sum: '$size' } } }
      ])
      const [daily] = await MediaEvent.aggregate([
        { $match: { actor: limit._id, action: '上传登记', createdAt: { $gte: new Date(Date.now() - 48 * 3600000) } } },
        { $match: { $expr: { $eq: [
          { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: env.businessTimeZone } }, today
        ] } } },
        { $group: { _id: null, bytes: { $sum: '$bytes' }, count: { $sum: 1 } } }
      ])
      if (limit.capacityMB && (storage?.bytes || 0) + record.size > limit.capacityMB * MB) {
        throw resourceError(409, 'MEDIA_CAPACITY', '个人资源空间已满，请先整理文件或联系管理员')
      }
      if ((limit.dailyMB && (daily?.bytes || 0) + record.size > limit.dailyMB * MB) ||
        (limit.dailyFiles && (daily?.count || 0) >= limit.dailyFiles)) {
        throw resourceError(409, 'MEDIA_DAILY_LIMIT', '今日上传数量或容量已达到限制')
      }
    }
    const media = await Media.create(record)
    // 不保存文件名、地址、口令或请求正文。日志故障不能让已登记的原件被上传补偿误删。
    await MediaEvent.create({
      actor: media.uploader, action: '上传登记', bytes: media.size, status: 201,
      subject: media.accessScope === 'public' ? String(media._id) : '受保护资源'
    }).catch(() => console.error('资源上传日志写入失败'))
    return media
  })
}
