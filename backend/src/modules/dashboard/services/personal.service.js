import { Article } from '#modules/content/models/Article.js'
import { Reaction } from '#modules/interaction/models/Reaction.js'
import { Memo } from '#modules/memo/models/Memo.js'
import { TodoList } from '#modules/todo/models/TodoList.js'
import { TodoItem } from '#modules/todo/models/TodoItem.js'
import { WorkLog } from '#modules/workJournal/models/WorkLog.js'
import { QuestionProgress } from '#modules/questionBank/models/QuestionProgress.js'
import { ArticleReadingProgress } from '#modules/readingProgress/models/ArticleReadingProgress.js'
import { listActiveAnnouncements } from '#modules/notification/services/notification.service.js'
import { listReadingProgress } from '#modules/readingProgress/services/readingProgress.service.js'
import { getBusinessDate } from '#utils/businessDate.js'
import { env } from '#config/env'
import { readableArticleFilter } from '#modules/content/services/articleAudience.service.js'
import { withResourceLocks } from '#modules/media/services/resourceLock.service.js'
import { createTodoItem, createTodoList } from '#modules/todo/services/todo.service.js'

export const paths = {
  todos: '/console/todos', reading: '/console/articles', memos: '/console/memos',
  journal: '/console/work-journal/daily', learning: '/console/question-bank/review'
}
export const widgets = ['stats', 'todos', 'quick', 'reading', 'memos', 'journal', 'notices', 'learning']

/**
 * 解析本人可见的快捷目标，隐藏父级及参数路由不列入。
 * @param {object} identity 当前授权菜单
 * @returns {Array} 可导航菜单，无权限返回空列表。
 */
export function destinations(identity) {
  const results = []
  function visit(list, parent = '') {
    for (const menu of list || []) {
      if (menu.hidden || menu.enabled === false) continue
      const label = parent ? parent + ' / ' + menu.name : menu.name
      if (/^\/console\/[\w/-]+$/.test(menu.routePath) && menu.routePath !== '/console/workbench') {
        results.push({ label, name: menu.name, path: menu.routePath, openMode: menu.openMode })
      }
      visit(menu.children, label)
    }
  }
  visit(identity.permissions.rootMenus)
  return results
}

/**
 * 预览与本人工作台共享可用模块规则，避免为了预览访问实际成员数据。
 * @param {object} identity 角色合并后的菜单权限
 * @param {object} preference 可选个人偏好
 * @returns {object} 过滤后的布局，未传偏好时用默认顺序。
 */
export function personalLayout(identity, preference) {
  const allowed = widgets.filter(key => !paths[key] || identity.permissions.menuPaths.includes(paths[key]))
  const order = [...new Set([...(preference?.order || []), ...widgets])].filter(key => allowed.includes(key))
  const hidden = (preference?.hidden || []).filter(key => allowed.includes(key))
  const targets = destinations(identity)
  const available = targets.map(item => item.path)
  // 常用场景优先，用户主动清空时不要重新填入默认值。
  const preferred = [paths.reading, paths.todos, paths.memos, paths.journal, '/console/bookmarks',
    '/console/resumes', '/console/ledger/entries', '/console/question-bank/practice', '/console/tools', '/console/feedback']
  const defaults = [...new Set([...preferred, ...available])].filter(path =>
    available.includes(path) && !path.startsWith('/console/manage')).slice(0, 8)
  const quick = (preference?.quick ?? defaults).filter(path => available.includes(path))
  return { order, hidden, targets, quick }
}

async function todayTasks(createdBy, date, detail) {
  const start = new Date(date + 'T00:00:00Z')
  const lists = await TodoList.find({ createdBy, status: 'active', planDate: { $lt: new Date(+start + 86400000) } })
    .select('title planDate').lean()
  const today = lists.filter(list => list.planDate && +list.planDate >= +start)
  const prior = lists.filter(list => list.planDate && +list.planDate < +start)
  const query = rows => ({ createdBy, completed: false, listId: { $in: rows.map(row => row._id) } })
  const [count, overdue, items] = await Promise.all([
    TodoItem.countDocuments(query(today)), TodoItem.countDocuments(query(prior)),
    detail ? TodoItem.find(query(today)).sort({ sortOrder: 1, _id: 1 }).limit(6).select('title listId priority').lean() : []
  ])
  const titles = new Map(today.map(row => [String(row._id), row.title]))
  return { count, overdue, items: items.map(item => ({ ...item, list: titles.get(String(item.listId)) })) }
}

/**
 * 放进本人的当日清单，并保留站内来源。
 * @param {object} createdBy 当前用户编号
 * @param {object} input 已校验的标题和备注
 * @returns {Promise<object>} 新事项，建单失败或归档冲突时拒绝。
 */
export function captureToday(createdBy, input) {
  const date = getBusinessDate()
  return withResourceLocks(['today:' + createdBy], async () => {
    const title = '今日待办'
    const existing = await TodoList.findOne({ createdBy, title, planDate: new Date(date), status: 'active' })
    const list = existing || await createTodoList(createdBy, { title, planDate: date })
    return createTodoItem(list.id, createdBy, input)
  })
}

/**
 * 汇总本人已启用模块。当模块关闭且统计无需该项时完全跳过读取。
 * @param {object} user 认证用户
 * @param {object} identity 当前菜单权限
 * @returns {Promise<object>} 布局与分区数据，单项加载失败独立标记。
 */
export async function personalSummary(user, identity) {
  const layout = personalLayout(identity, user.workbenchPreferences)
  const visible = key => layout.order.includes(key) && !layout.hidden.includes(key)
  const stats = visible('stats')
  const date = getBusinessDate()
  const id = user._id
  const tasks = {}
  const need = key => visible(key) || (stats && layout.order.includes(key))
  if (need('todos')) tasks.todos = todayTasks(id, date, visible('todos'))
  if (need('memos')) {
    const filter = { createdBy: id, status: { $ne: 'archived' } }
    if (stats) tasks.memoCount = Memo.countDocuments(filter)
    if (visible('memos')) tasks.memos = Memo.find(filter).sort({ updatedAt: -1 }).limit(5).select('title kind updatedAt').lean()
  }
  if (visible('reading')) tasks.reading = listReadingProgress(id, { pageSize: 5, status: 'unfinished' })
  if (need('reading') && stats) {
    const readable = ids => Article.countDocuments({ ...readableArticleFilter(id), _id: { $in: ids } })
    tasks.favorites = Reaction.distinct('targetId', { user: id, targetType: 'article', type: 'favorite' }).then(readable)
    tasks.monthlyReading = ArticleReadingProgress.distinct('articleId', {
      userId: id, progressPercent: { $gte: 5 },
      $expr: { $eq: [{ $dateToString: { date: '$lastReadAt', format: '%Y-%m', timezone: env.businessTimeZone } }, date.slice(0, 7)] }
    }).then(readable)
  }
  if (visible('journal')) tasks.journal = WorkLog.find({ createdBy: id, deletedAt: null, workDate: date })
    .select('title workHours status').limit(8).lean()
  if (visible('learning')) tasks.learning = QuestionProgress.countDocuments({ userId: id, nextReviewAt: { $ne: null, $lte: new Date() } })
  if (visible('notices')) tasks.notices = listActiveAnnouncements(id, { pageSize: 5 })
  const data = {}
  const failed = []
  await Promise.all(Object.entries(tasks).map(async ([key, task]) => {
    try {
      data[key] = await task
    } catch {
      failed.push(key)
    }
  }))
  return { layout, data, failed, date }
}
