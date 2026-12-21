import { Menu } from '#modules/rbac/models/Menu.js'
import { Role } from '#modules/rbac/models/Role.js'

const entries = [
  { code: 'resource.trash', name: '资源回收站', icon: 'DeleteOutlined', routePath: '/console/manage/media-trash', routeKey: 'admin.media-trash.list' },
  { code: 'resource.maintenance', name: '资源维护', icon: 'SettingOutlined', routePath: '/console/manage/media-maintenance', routeKey: 'admin.media-maintenance.list' }
]

/**
 * 只在媒体资产的实际父级末尾补齐缺失入口，不覆写线上菜单的挂载、排序或授权。
 * @param {boolean} apply 默认仅预览；仅首次创建回收站时继承旧媒体和文章回收站的权限交集。
 * @returns {Promise<object>} 将创建的入口、父级和授权角色数。
 * @throws {Error} 已有路径或菜单编码冲突、父级缺失时停止。
 */
export async function installMediaMenus(apply = false) {
  const media = await Menu.findOne({ routePath: '/console/manage/media' })
  const parent = media?.parentId && await Menu.findById(media.parentId)
  if (!parent) throw new Error('未找到媒体资产的实际上级菜单')
  const last = await Menu.findOne({ parentId: parent._id }).sort({ sortOrder: -1 })
  const legacy = await Menu.findOne({ routePath: '/console/manage/trash' })
  const create = []
  for (const entry of entries) {
    const existing = await Menu.find({ $or: [{ code: entry.code }, { routePath: entry.routePath }] })
    if (!existing.length) create.push(entry)
    else if (existing.length !== 1 || existing[0].routePath !== entry.routePath || existing[0].code !== entry.code) {
      throw new Error('存在冲突菜单，请先核对' + entry.name)
    }
  }
  const roles = legacy?.enabled && media.enabled
    ? await Role.find({ menuIds: { $all: [media._id, legacy._id] }, isSuperAdmin: false }).select('_id')
    : []
  const report = { parent: parent.name, create: create.map((entry) => entry.name), inheritedRoles: create.includes(entries[0]) ? roles.length : 0 }
  if (apply) {
    for (const [i, entry] of create.entries()) {
      const menu = await Menu.create({
        ...entry, parentId: parent._id, parentType: 'child', level: parent.level + 1,
        sortOrder: (last?.sortOrder || 0) + (i + 1) * 10
      })
      const grants = [{ isSuperAdmin: true }]
      if (entry === entries[0]) grants.push({ _id: { $in: roles.map((r) => r._id) } })
      await Role.updateMany({ $or: grants }, { $addToSet: { menuIds: menu._id } })
    }
  }
  return report
}
