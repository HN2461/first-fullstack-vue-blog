import { Article } from '../models/Article.js'
import { Tag } from '../models/Tag.js'
import { withResourceLocks } from '#modules/media/services/resourceLock.service.js'

/**
 * 按未删除文章核算标签使用量，重复提交或历史记录缺少计数也能收敛。
 * @param {Array} before 原标签编号
 * @param {Array} after 新标签编号
 * @returns {Promise<void>} 未变化时跳过，数据库异常向上传递。
 */
export async function syncTagCounts(before = [], after = []) {
  const oldIds = new Set(before.map(String))
  const nextIds = new Set(after.map(String))
  const ids = [...new Set([...oldIds, ...nextIds])].filter(id => oldIds.has(id) !== nextIds.has(id))
  if (!ids.length) return
  await withResourceLocks(ids.map(id => 'tag-count:' + id), async () => {
    const updates = await Promise.all(ids.map(async id => {
      const articleCount = await Article.countDocuments({ deletedAt: null, tags: id })
      return { updateOne: { filter: { _id: id }, update: { $set: { articleCount } }, timestamps: false } }
    }))
    await Tag.bulkWrite(updates)
  })
}
