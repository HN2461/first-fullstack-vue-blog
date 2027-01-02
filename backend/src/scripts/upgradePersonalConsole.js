import mongoose from 'mongoose'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { env } from '../config/env.js'

// 只处理此版入口和查询索引。使用原生集合避免预演期间初始化模型、设置或权限种子。
const apply = process.argv.includes('--apply')
const backup = process.argv.find(arg => arg.startsWith('--backup-dir='))?.slice(13)
const menuCode = 'knowledge.workbench'
const routePath = '/console/workbench'
const readerKeys = { status: 1, deletedAt: 1, publishedAt: -1, createdAt: -1, _id: -1 }

async function corrections(db, collection, field) {
  const counts = await db.collection('articles').aggregate([
    { $match: { deletedAt: null } },
    ...(field === 'tags' ? [{ $unwind: '$tags' }, { $group: { _id: { article: '$_id', tag: '$tags' } } }] : []),
    { $group: { _id: field === 'tags' ? '$_id.tag' : '$category', total: { $sum: 1 } } }
  ]).toArray()
  const lookup = new Map(counts.map(row => [String(row._id), row.total]))
  const rows = await db.collection(collection).find({}, { projection: { articleCount: 1 } }).toArray()
  return rows.flatMap(row => {
    const total = lookup.get(String(row._id)) || 0
    if (total === row.articleCount) return []
    return [{ updateOne: {
      filter: { _id: row._id, articleCount: row.articleCount ?? { $exists: false } },
      update: { $set: { articleCount: total } }
    } }]
  })
}

async function run() {
  const db = mongoose.connection.db
  const menus = db.collection('menus')
  const root = await menus.findOne({ code: 'knowledge.root', enabled: true })
  const existing = await menus.find({ $or: [{ code: menuCode }, { routePath }] }).toArray()
  if (!root || existing.some(row => row.code !== menuCode || row.routePath !== routePath) || existing.length > 1) {
    throw new Error('知识库入口缺失或工作台路径冲突')
  }
  const indexes = await db.collection('articles').indexes()
  const createIndex = !indexes.some(index => JSON.stringify(index.key) === JSON.stringify(readerKeys))
  if (createIndex && indexes.some(index => index.name === 'reader_recent')) throw new Error('索引重名，请核对')
  const menu = existing[0]
  // 已有菜单的停用、重挂载和撤权全部保留。首次安装只分配给两种内置基础角色。
  const roles = menu ? [] : await db.collection('roles').find({
    code: { $in: ['visitor', 'admin-base'] }, isBuiltin: true, status: 'active'
  }).project({ code: 1 }).toArray()
  const tags = await corrections(db, 'tags', 'tags')
  const categories = await corrections(db, 'categories', 'category')
  const pending = Number(!menu) + Number(createIndex) + tags.length + categories.length + roles.length
  console.log(JSON.stringify({ database: db.databaseName, apply, pending, addMenu: !menu,
    grant: roles.map(row => row.code), createIndex, tags: tags.length, categories: categories.length }))
  if (process.argv.includes('--verify') && pending) throw new Error('仍有待处理项目')
  if (!apply || !pending) return
  if (!backup || path.basename(backup) !== db.databaseName) throw new Error('请指定本次数据库备份')
  for (const key of ['menus', 'roles', 'articles', 'tags', 'categories']) {
    const file = await stat(path.join(backup, key + '.bson'))
    if (!file.isFile() || !file.size) throw new Error('备份不完整 ' + key)
  }
  if (createIndex) await db.collection('articles').createIndex(readerKeys, { name: 'reader_recent' })
  for (const [key, updates] of [['tags', tags], ['categories', categories]]) {
    if (updates.length) await db.collection(key).bulkWrite(updates)
  }
  if (!menu) {
    const now = new Date()
    const { insertedId } = await menus.insertOne({
      name: '个人工作台', code: menuCode, routePath, routeKey: menuCode, icon: 'DashboardOutlined',
      parentType: 'child', parentId: root._id, level: root.level + 1, type: 'system',
      openMode: 'current', sortOrder: 5, enabled: true, hidden: false, pageCacheEnabled: false,
      createdAt: now, updatedAt: now, __v: 0
    })
    const result = await db.collection('roles').updateMany({ _id: { $in: roles.map(row => row._id) } },
      { $addToSet: { menuIds: insertedId }, $set: { updatedAt: now } })
    if (result.modifiedCount !== roles.length) throw new Error('角色分配数量有变化，需核对')
  }
}

try {
  await mongoose.connect(env.mongodbUri, { autoCreate: false, autoIndex: false })
  await run()
} finally {
  await mongoose.disconnect()
}
