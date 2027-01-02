import mongoose from 'mongoose'
import { invalidateSiteStats } from '#modules/public/services/public.service.js'

const operationSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  domain: String, method: String, action: String, target: String, fields: [String], status: Number,
  occurredAt: { type: Date, default: Date.now }
})
export const ManagementOperation = mongoose.model('ManagementOperation', operationSchema)

const names = {
  articles: '文章', categories: '分类', tags: '标签', settings: '站点配置',
  roles: '角色', users: '用户', menus: '菜单', comments: '评论', notifications: '公告'
}
const actions = {
  publish: '发布', status: '变更状态', restore: '恢复', permanent: '彻底删除', move: '移动',
  reorder: '排序', delete: '删除', roles: '分配角色', meta: '批量设置', commit: '确认导入',
  titles: '批量改名', category: '更换分类', review: '审核', empty: '清空回收站'
}
const methods = { POST: '新增', PUT: '保存', PATCH: '修改', DELETE: '删除' }
const allowedFields = new Set(['title', 'status', 'category', 'tags', 'cover', 'menuIds', 'enabled', 'name', 'roles', 'summary', 'isRecommended'])

/**
 * 记录管理写操作的对象、字段名及结果。正文、查询值与私有资源不进入此记录。
 * @param {object} req 已进入管理域的请求
 * @param {object} res 响应
 * @param {Function} next 后续处理
 * @returns {void} 非管理写操作跳过，日志异常不改变业务响应。
 */
export function recordManagement(req, res, next) {
  const [, key, target] = req.path.split('/')
  if (!Object.hasOwn(names, key) || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
  const segment = req.path.split('/').at(-1)
  if (['preview', 'title-preview', 'export', 'check'].includes(segment)) return next()
  const action = Object.hasOwn(actions, segment) ? actions[segment] : methods[req.method]
  res.once('finish', () => {
    if (!req.user?._id || !req.rbacUser || res.statusCode === 403) return
    if (res.statusCode < 400) invalidateSiteStats()
    const ids = req.body?.ids
    ManagementOperation.create({
      actor: req.user._id, domain: names[key], action, method: req.method, status: res.statusCode,
      target: /^[a-f\d]{24}$/i.test(target || '') ? target : Array.isArray(ids) ? ids.length + ' 项' : '管理操作',
      fields: Object.keys(typeof req.body?.content === 'object' && req.body.content || req.body || {}).filter(field => allowedFields.has(field))
    }).catch(() => console.error('管理操作记录写入失败'))
  })
  next()
}

/**
 * 管理端读取最近操作，按页返回，不回显业务字段值。
 * @param {object} query 页码与每页条数
 * @returns {Promise<object>} 记录和总数，查询异常由接口统一处理。
 */
export async function recentOperations(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1)
  const pageSize = Math.min(50, Math.max(1, parseInt(query.pageSize, 10) || 10))
  const [items, total] = await Promise.all([
    ManagementOperation.find().sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize)
      .populate('actor', 'username').lean(),
    ManagementOperation.countDocuments()
  ])
  return { items: items.map(row => ({ ...row, id: String(row._id), actor: row.actor?.username || '已移除账号' })), total, page, pageSize }
}
