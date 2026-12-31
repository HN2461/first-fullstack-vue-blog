import path from 'node:path'
import fs from 'node:fs/promises'
import mongoose from 'mongoose'
import { connectDatabase, disconnectDatabase } from '#config/database'
import { User } from '#modules/user/models/User.js'
import { Role } from '#modules/rbac/models/Role.js'
import { Menu } from '#modules/rbac/models/Menu.js'
import { PROMO_MENU, PROMO_KEY, PromoChannel, assetScenes } from '#modules/promoVideo/models/PromoChannel.js'
import { addEdition, setCurrent } from '#modules/promoVideo/services/promo.service.js'
import { createResource } from '#modules/media/services/resourceFile.service.js'
import { validateResourceFile } from '#modules/media/services/resourceValidation.service.js'
import { resolveUploadPolicy } from '#modules/media/services/uploadPolicy.service.js'
import { getSettings } from '#modules/settings/services/setting.service.js'
import { Media } from '#modules/media/models/Media.js'

// 仅首发时使用，不覆盖后台创建的版本。文件清单固定，不接受 HTTP 上传传来的磁盘路径。
const files = { landscape: 'landscape.mp4', portrait: 'portrait.mp4', poster: 'poster.jpg', mobilePoster: 'mobile.jpg' }
const arg = key => process.argv.find(value => value.startsWith('--' + key + '='))?.split('=').slice(1).join('=')

async function install() {
  const apply = process.argv.includes('--apply')
  const dir = arg('dir')
  if (apply) {
    const backup = arg('backup')
    if (!backup || !(await fs.stat(path.join(backup, 'menus.bson'))).size) throw new Error('请先核对 MongoDB 发布前备份')
  }
  // 不隐式初始化或迁移其他菜单，已有挂载和权限均保持不变。
  const menus = await Menu.find({ $or: [{ code: PROMO_MENU.code }, { routePath: PROMO_MENU.routePath }] })
  const existing = menus[0]
  if (menus.length > 1 || (existing && (existing.code !== PROMO_MENU.code || existing.routePath !== PROMO_MENU.routePath))) {
    throw new Error('宣传视频菜单编号或路径冲突')
  }
  const parent = await Menu.findOne({ code: 'content.group' })
  if (!existing && (!parent || !parent.enabled)) throw new Error('找不到已启用的内容管理菜单')
  const channel = await PromoChannel.findById(PROMO_KEY).lean()
  let data
  const inputs = {}
  let actor
  if (dir) {
    const roles = await Role.distinct('_id', { isSuperAdmin: true, status: 'active' })
    const owners = await User.find({ status: 'active', $or: [{ role: 'super_admin' }, { roles: { $in: roles } }] }).limit(2)
    if (owners.length !== 1) throw new Error('首发需唯一已启用的站点管理员，请改用后台上传')
    actor = owners[0]
    const settings = await getSettings()
    for (const [key, filename] of Object.entries(files)) {
      const file = { path: path.join(dir, filename), originalname: filename }
      const scene = assetScenes[key]
      const info = await validateResourceFile(file, resolveUploadPolicy(scene, settings))
      const reusable = await Media.findOne({
        uploader: actor._id, scene, sha256: info.sha256, accessScope: 'private', deletedAt: null,
        lifecycleStatus: { $in: ['pending', 'attached'] }
      })
      inputs[key] = { file, scene, reusable }
    }
    data = {
      title: '浩南驿站 · 从一篇笔记开始',
      description: '朋友间的一次提问，串起了学习、工作和生活。', allowDownload: false
    }
    if (channel?.versions.length) {
      const current = channel.versions.find(item => String(item._id) === String(channel.active))
      if (!current || !Object.keys(files).every(key => inputs[key].reusable && String(current[key]?.mediaId) === inputs[key].reusable.id)) {
        throw new Error('已有其他版本，后续请通过后台预览并发布')
      }
      data = null
    }
  }
  console.log(JSON.stringify({ apply, createMenu: !existing, newVersions: data ? 1 : 0,
    newFiles: Object.values(inputs).filter(item => !item.reusable).length, current: !!channel?.active }))
  if (!apply) return
  if (!existing) {
    const menu = await Menu.create({ ...PROMO_MENU, parentType: 'child', parentId: parent._id, level: parent.level + 1 })
    await Role.updateMany({ isSuperAdmin: true }, { $addToSet: { menuIds: menu._id } })
  }
  if (data) {
    for (const [key, input] of Object.entries(inputs)) {
      const media = input.reusable || await createResource(input.file, actor, { scene: input.scene })
      data[key] = media.id
    }
    const added = await addEdition(data, actor)
    await setCurrent({ id: added.id, revision: (channel?.revision || 0) + 1 }, actor)
  }
}

mongoose.set('autoCreate', false)
mongoose.set('autoIndex', false)
try {
  await connectDatabase()
  await install()
} finally {
  await disconnectDatabase()
}
