import mongoose from 'mongoose'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { env } from '../config/env.js'

// 本次仅迁移双角色成员，不改账号身份、个人数据和超管。脚本不会在启动服务时运行。
const apply = process.argv.includes('--apply')
const verify = process.argv.includes('--verify')
const backup = process.argv.find(arg => arg.startsWith('--backup-dir='))?.slice(13)
const expected = Number(process.argv.find(arg => arg.startsWith('--expected-users='))?.split('=')[1])
const extensions = [
  'knowledge.ledger.overview', 'knowledge.ledger.daily', 'knowledge.ledger.monthly',
  'knowledge.ledger.entries', 'knowledge.ledger.moments', 'knowledge.ledger.categories',
  'knowledge.ledger.imports', 'resume.list', 'resume.templates', 'resume.exports', 'resume.interviews',
  'questionbank.overview', 'questionbank.practice', 'questionbank.review', 'questionbank.attempts',
  'knowledge.logrelay'
]
const extraCode = 'member-tools'

// 以明确的业务清单初始化两个历史角色。仅首次迁移使用，以后不覆盖站长自己的配置。
const memberDefaults = [
  'knowledge.root', 'knowledge.workbench', 'knowledge.articles', 'knowledge.directory',
  'knowledge.search', 'knowledge.profile', 'knowledge.categories', 'knowledge.tags',
  'knowledge.todos', 'knowledge.memos', 'knowledge.bookmarks', 'knowledge.tools',
  'knowledge.feedback', 'collaboration.discussions', 'knowledge.workjournal',
  'knowledge.workjournal.daily', 'knowledge.workjournal.weekly', 'knowledge.workjournal.monthly',
  'knowledge.workjournal.employments', 'knowledge.workjournal.attendance', 'knowledge.workjournal.trash'
]

function ensure(value, message) {
  if (!value) throw new Error(message)
}

async function upgrade(db) {
  const menus = db.collection('menus')
  const roles = db.collection('roles')
  const users = db.collection('users')
  const [member, admin, existing] = await Promise.all(['visitor', 'admin-base', extraCode].map(code => roles.findOne({ code })))
  ensure([member, admin].every(r => r?.isBuiltin && !r.isSuperAdmin && r.status === 'active'), '基础角色与预期不符')
  const all = await menus.find({}, { projection: { code: 1, name: 1, enabled: 1, parentId: 1, level: 1, routePath: 1 } }).toArray()
  const byCode = new Map(all.map(m => [m.code, m]))
  const root = byCode.get('knowledge.root')
  const feedback = byCode.get('knowledge.feedback')
  const tools = byCode.get('personalworkbench')
  const dashboard = byCode.get('console.dashboard')
  const same = (a, b) => String(a) === String(b)
  const equalSet = (a, b) => a.length === b.length && a.every(x => b.some(y => same(x, y)))
  ensure(root?.enabled && feedback?.enabled && feedback.routePath === '/console/feedback' && tools?.enabled &&
    dashboard?.enabled && dashboard.routePath === '/console', '请核对菜单结构')
  const move = !same(feedback.parentId, root._id)
  ensure(!move || same(feedback.parentId, byCode.get('operation.group')?._id), '意见反馈已改挂到其他位置')
  ensure(!all.some(m => same(m.parentId, feedback._id)), '意见反馈存在下级菜单')
  ensure(['个人工作台', '个人工具'].includes(tools.name), '个人工具分组已由管理员改名')
  const rename = tools.name === '个人工作台'
  const extraIds = extensions.map(code => {
    const menu = byCode.get(code)
    ensure(menu?.enabled && !/^\/console(?:$|\/manage\/|\/question-bank\/(questions|papers))/.test(menu.routePath || ''), '工具映射异常 ' + code)
    return menu._id
  })
  if (existing) ensure(existing.status === 'active' && !existing.isSuperAdmin && equalSet(existing.menuIds, extraIds), '同名扩展角色存在差异')
  const memberIds = memberDefaults.map(code => {
    const menu = byCode.get(code)
    ensure(menu?.enabled, '普通成员默认菜单缺失或停用 ' + code)
    return menu._id
  })
  const adminIds = [...memberIds, dashboard._id]
  const restrict = !equalSet(admin.menuIds, adminIds)
  const visitorMenus = member.menuIds.map(id => all.find(m => same(m._id, id)))
  ensure(visitorMenus.every(m => m && !/^\/console(?:$|\/manage\/|\/question-bank\/(questions|papers))/.test(m.routePath || '')), '普通角色存在其他管理授权')
  const candidates = await users.find({ roles: admin._id }, { projection: { role: 1, roles: 1, status: 1 } }).toArray()
  ensure(candidates.every(u => u.role === 'user' && u.status === 'active' && equalSet(u.roles, [admin._id, member._id])), '存在不属于原双角色范围的账号，停止变更')
  if (restrict) {
    const before = admin.menuIds.map(id => all.find(m => same(m._id, id)))
    const keep = [...member.menuIds, ...extraIds]
    ensure(before.every(m => m && (!m.enabled || !m.routePath || m.routePath === '/console' ||
      m.routePath.startsWith('/console/manage/') || ['questionbank.questions', 'questionbank.papers'].includes(m.code) ||
      keep.some(id => same(id, m._id)))), '有未纳入计划的个人功能')
    ensure(extraIds.every(id => admin.menuIds.some(item => same(item, id))), '存在未授权的扩展功能')
  }
  const nameChange = member.name === '访客角色' || !equalSet(member.menuIds, memberIds)
  const pending = [move, rename, !existing, restrict, nameChange].filter(Boolean).length + candidates.length
  console.log(JSON.stringify({ database: db.databaseName, apply, pending, move, rename, addRole: !existing,
    memberDefaults: memberIds.length, adminDefaults: adminIds.length, restrict, nameChange, members: candidates.length, extensions: extensions.length }))
  if (verify) ensure(!pending, '仍有待处理的变更')
  if (!apply || !pending) return
  ensure(!verify && expected === candidates.length && !existing && restrict && move && rename, '只允许应用已复核的初始方案')
  ensure(backup && path.basename(backup) === db.databaseName, '缺少本次数据库备份')
  for (const key of ['users', 'roles', 'menus']) {
    const file = await stat(path.join(backup, key + '.bson'))
    ensure(file.isFile() && file.size, '数据库备份不完整')
  }
  const now = new Date()
  const change = async (collection, filter, values) => {
    const result = await collection.updateOne(filter, { $set: { ...values, updatedAt: now } })
    ensure(result.matchedCount === 1, '执行期间数据已变化，请核对备份和剩余范围')
  }
  const { insertedId } = await roles.insertOne({
    code: extraCode, name: '个人功能扩展', menuIds: extraIds, status: 'active', sortOrder: 15,
    description: '个人账本、简历、学习练习、复习记录与日志中转，不含公共题库维护或后台管理。',
    isSuperAdmin: false, isBuiltin: false, createdAt: now, updatedAt: now, __v: 0
  })
  await change(menus, { _id: feedback._id, parentId: feedback.parentId }, { parentId: root._id, level: root.level + 1 })
  await change(menus, { _id: tools._id, name: tools.name }, { name: '个人工具' })
  if (nameChange) await change(roles, { _id: member._id, name: member.name, menuIds: member.menuIds },
    { name: '普通成员', menuIds: memberIds, description: '知识库、个人工作台、日常记录、工作日记、讨论及意见反馈。' })
  for (const u of candidates) {
    await change(users, { _id: u._id, status: 'active', role: 'user', roles: u.roles },
      { roles: u.roles.map(id => same(id, admin._id) ? insertedId : id) })
  }
  ensure(await users.countDocuments({ roles: admin._id }) === 0, '管理员基础角色分配发生变化')
  await change(roles, { _id: admin._id, menuIds: admin.menuIds }, {
    menuIds: adminIds, description: '普通成员功能和管理工作台，内容、资源、用户等管理页面需要单独授权。'
  })
}

try {
  await mongoose.connect(env.mongodbUri, { autoIndex: false, autoCreate: false })
  await upgrade(mongoose.connection.db)
} finally {
  await mongoose.disconnect()
}
