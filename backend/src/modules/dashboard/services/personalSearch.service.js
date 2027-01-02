import { Article } from '#modules/content/models/Article.js'
import { readableArticleFilter } from '#modules/content/services/articleAudience.service.js'
import { Memo } from '#modules/memo/models/Memo.js'
import { TodoItem } from '#modules/todo/models/TodoItem.js'
import { WorkLog } from '#modules/workJournal/models/WorkLog.js'
import { Bookmark } from '#modules/bookmark/models/Bookmark.js'
import { Media } from '#modules/media/models/Media.js'
import { Resume } from '#modules/resume/models/Resume.js'
import { Question } from '#modules/questionBank/models/Question.js'
import { destinations, paths } from './personal.service.js'

/**
 * 快速查找只返回标题和站内目标，详情仍走各自业务接口。
 * @param {object} id 登录用户
 * @param {object} identity 数据库菜单
 * @param {string} q 已限制长度的关键词
 * @returns {Promise<Array>} 每类最多六条，空词或未授权模块不发起查询。
 */
export async function findPersonal(id, identity, q) {
  if (!q) return []
  const match = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
  const groups = []
  const menus = destinations(identity).filter(row => match.test(row.label)).slice(0, 6)
  if (menus.length) groups.push(menus.map(row => ({ type: '菜单', label: row.label, path: row.path })))
  function find(type, path, model, where, fields, link, extra = '') {
    if (!identity.permissions.menuPaths.includes(path)) return
    const filter = { ...where, $or: fields.map(key => ({ [key]: match })) }
    groups.push(model.find(filter).select(fields[0] + ' ' + extra).sort({ updatedAt: -1, _id: -1 }).limit(6).lean()
      .then(rows => rows.map(row => ({ type, label: String(row[fields[0]] || '').slice(0, 160), path: link(row, path) }))))
  }
  const keyword = encodeURIComponent(q)
  find('文章', paths.reading, Article, readableArticleFilter(id), ['title', 'summary', 'contentMarkdown', 'document.extractedText'],
    row => '/console/article-directory/articles/' + encodeURIComponent(row.slug), 'slug')
  find('个人记录', paths.memos, Memo, { createdBy: id }, ['title', 'content', 'tags'], (row, path) => path + '?record=' + row._id)
  find('待办', paths.todos, TodoItem, { createdBy: id }, ['title', 'note'], (row, path) => path + '?list=' + row.listId, 'listId')
  find('日报', paths.journal, WorkLog, { createdBy: id, deletedAt: null }, ['title', 'summary', 'accomplishments', 'contentMarkdown'],
    (row, path) => path + '?logId=' + row._id)
  find('书签', '/console/bookmarks', Bookmark, { userId: id }, ['title', 'tags'], (row, path) =>
    path + '?workspace=' + row.workspaceId + '&keyword=' + encodeURIComponent(row.title), 'workspaceId')
  find('简历', '/console/resumes', Resume, { ownerId: id }, ['title', 'targetRole'],
    (row, path) => path + '/editor?id=' + row._id)
  find('题库', '/console/question-bank/questions', Question, { status: 'ready' }, ['stem', 'tags'], (_, path) => path + '?keyword=' + keyword)
  // 仅索引本人公开上传的文件名，私有业务与密码箱继续从独立入口访问。
  find('文件', '/console/manage/media', Media, { uploader: id, deletedAt: null, accessScope: 'public' }, ['originalName'],
    (_, path) => path + '?keyword=' + keyword)
  return (await Promise.all(groups)).flat()
}
