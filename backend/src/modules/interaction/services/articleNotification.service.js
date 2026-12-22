import { Article } from '#modules/content/models/Article.js'
import { User } from '#modules/user/models/User.js'
import { Notification } from '#modules/notification/models/Notification.js'

/**
 * 仅在评论可见或点赞成功后，按文章作者的站内互动偏好投递。
 * @param {'comment'|'like'} kind 互动来源
 * @param {object} event 已写入的评论或点赞，含文章、互动者和记录编号
 * @returns {Promise<void>} 自己的互动、关闭的提醒和已投递事件直接跳过
 * @description 通知失败只记日志，不把已提交的互动报告为失败。
 */
export async function notifyArticleAuthor(kind, event) {
  try {
    const article = await Article.findOne({
      _id: event.article || event.targetId, status: 'published', deletedAt: null
    }).select('createdBy title slug').lean()
    const recipient = article?.createdBy
    if (!recipient || String(recipient) === String(event.user)) return
    const user = await User.findById(recipient).select('notificationSettings status').lean()
    const prefs = user?.notificationSettings
    if (!user || user.status === 'disabled' || prefs?.site === false) return
    if (kind === 'like' ? prefs?.like !== true : prefs?.comment === false) return

    // 评论重复审核、同一账号反复取消再点赞均不重复通知。
    const eventKey = kind === 'comment' ? 'comment:' + event._id : 'like:' + article._id + ':' + event.user
    const action = kind === 'comment' ? '收到新评论' : '收到点赞'
    await Notification.updateOne({ eventKey }, {
      $setOnInsert: {
        eventKey, type: 'system', recipient, author: event.user, title: '文章' + action,
        content: '你的文章《' + article.title + '》' + action + '。',
        link: '/console/articles/' + encodeURIComponent(article.slug),
        isActive: true, autoPopup: false
      }
    }, { upsert: true })
  } catch (error) {
    console.error('文章互动通知投递失败', error.message)
  }
}
