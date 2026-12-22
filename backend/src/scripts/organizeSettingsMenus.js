import mongoose from 'mongoose'
import { env } from '#config/env'

// 限定既有内置入口及已知旧位置，站点自行改名、改挂载的入口交给管理员核对。
const targets = [
  {
    code: 'knowledge.profile', path: '/console/profile', names: ['个人信息', '个人中心'],
    name: '个人中心'
  },
  {
    code: 'content.migration', path: '/console/manage/migration',
    names: ['迁移配置', '文章迁移配置', '分类编排与文章迁移'], name: '分类编排与文章迁移',
    sources: ['system.group', 'content.group'], parent: 'content.group', order: 35
  },
  {
    code: 'personal.weatherquota', path: '/console/weather-quota',
    names: ['高德用量'], name: '高德用量',
    sources: ['weatherandmap', 'knowledge.root', 'system.group'], parent: 'system.group', order: 45
  }
]

/**
 * 只整理三个既有入口，保留菜单编号、业务路径、隐藏状态和角色授权。
 * @param {object} collection 当前环境的菜单集合
 * @param {boolean} apply 仅显式传入 --apply 才执行
 * @returns {Promise<number>} 命中且需要调整的菜单数量，缺失的菜单不创建
 * @throws {Error} 编码冲突、存在子菜单、挂载不符或并发变动时停止
 */
async function organize(collection, apply) {
  const menus = await collection.find({}, {
    projection: { code: 1, name: 1, routePath: 1, parentId: 1, level: 1, sortOrder: 1, updatedAt: 1, enabled: 1 }
  }).toArray()
  const changes = []
  for (const target of targets) {
    const matches = menus.filter(menu => menu.code === target.code || menu.routePath === target.path)
    if (!matches.length) continue
    const [row] = matches
    if (matches.length !== 1 || row.code !== target.code || row.routePath !== target.path || !target.names.includes(row.name)) {
      throw new Error('请人工核对入口 ' + target.code)
    }
    const next = {}
    if (row.name !== target.name) next.name = target.name
    if (target.parent) {
      const source = menus.find(menu => String(menu._id) === String(row.parentId))
      const parent = menus.find(menu => menu.code === target.parent)
      if (!parent?.enabled || !target.sources.includes(source?.code) || menus.some(menu => String(menu.parentId) === String(row._id))) {
        throw new Error('请人工核对挂载关系 ' + row.code)
      }
      if (source.code !== parent.code) {
        Object.assign(next, { parentId: parent._id, parentType: 'child', level: parent.level + 1, sortOrder: target.order })
      }
    }
    if (Object.keys(next).length) changes.push({ row, next, target })
  }
  console.log(apply ? '执行菜单调整' : '预览菜单调整', changes.length)
  for (const { row, next, target } of changes) {
    console.log(row.code, row.name, '→', target.parent || '原位置', target.name, Object.keys(next))
  }
  if (apply) {
    for (const { row, next } of changes) {
      const result = await collection.updateOne(
        { _id: row._id, name: row.name, parentId: row.parentId, updatedAt: row.updatedAt },
        { $set: { ...next, updatedAt: new Date() } }
      )
      if (result.modifiedCount !== 1) throw new Error('菜单已变化，请重新预览 ' + row.code)
    }
  }
  return changes.length
}

try {
  await mongoose.connect(env.mongodbUri, { autoIndex: false, autoCreate: false })
  const menus = mongoose.connection.db.collection('menus')
  const apply = process.argv.includes('--apply')
  await organize(menus, apply)
  if (apply && await organize(menus, false)) throw new Error('菜单整理后仍有差异')
} finally {
  await mongoose.disconnect()
}
