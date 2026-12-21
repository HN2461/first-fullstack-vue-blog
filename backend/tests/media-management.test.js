import request from 'supertest'
import { beforeEach, afterAll, beforeAll, it, expect } from 'vitest'
import { createApp } from '../src/app.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { User } from '#modules/user/models/User.js'
import { Media } from '#modules/media/models/Media.js'
import { MediaReference } from '#modules/media/models/MediaReference.js'
import { Menu } from '#modules/rbac/models/Menu.js'
import { Role } from '#modules/rbac/models/Role.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { installMediaMenus } from '#modules/media/services/mediaMenu.service.js'
import { createResource } from '#modules/media/services/resourceFile.service.js'
import { getMediaThumbnailFile } from '#modules/media/services/mediaThumbnail.service.js'
import { expireMediaTrash } from '#modules/media/services/media.service.js'
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'
import { jpegFixture } from './helpers/resourceFixtures.js'

let app, owner, other
beforeAll(connectTestDatabase)
afterAll(disconnectTestDatabase)
beforeEach(async () => {
  await clearTestDatabase()
  await ensureRbacSeed()
  app = createApp()
  owner = await User.create({ username: '资源维护', email: 'maintenance@example.com', passwordHash: 'hash', role: 'super_admin' })
  other = await User.create({ username: '其他用户', email: 'other@example.com', passwordHash: 'hash', role: 'user' })
})
function call(method, path, actor = owner) {
  return request(app)[method]('/api/admin/media' + path).set('Authorization', 'Bearer ' + signAccessToken(actor))
}
function image(actor = owner, name = '原图.jpg') {
  return createResource({ buffer: jpegFixture, originalname: name, mimetype: 'image/jpeg', size: jpegFixture.length }, actor, {
    scene: 'admin-library', retained: true
  })
}

it('按媒体资产实际父级安装，继承旧权限交集，重跑不还原人工撤权、不改文章回收站', async () => {
  const parent = await Menu.create({ name: '资源管理', code: 'resource.root' })
  const media = await Menu.findOneAndUpdate({ code: 'content.media' }, { parentId: parent._id, level: 2 })
  const trash = await Menu.findOne({ code: 'governance.trash' })
  await Menu.deleteMany({ code: { $in: ['resource.trash', 'resource.maintenance'] } })
  const role = await Role.create({ code: 'media-with-trash', name: '原权限', menuIds: [media._id, trash._id] })
  const before = await installMediaMenus()
  expect(before).toMatchObject({ parent: '资源管理', create: ['资源回收站', '资源维护'], inheritedRoles: 1 })
  expect(await Menu.exists({ code: 'resource.trash' })).toBeNull()
  await installMediaMenus(true)
  const added = await Menu.findOne({ code: 'resource.trash' })
  expect(String(added.parentId)).toBe(String(parent._id))
  expect((await Role.findById(role._id)).menuIds.map(String)).toContain(String(added._id))
  await Role.updateOne({ _id: role._id }, { $pull: { menuIds: added._id } })
  expect((await installMediaMenus(true)).create).toEqual([])
  expect((await Role.findById(role._id)).menuIds.map(String)).not.toContain(String(added._id))
  expect((await Menu.findById(trash._id)).parentId).toEqual(trash.parentId)
})

it('详情、个人标记和配额有独立边界，筛选发生在分页前，受保护文件不暴露个人标签', async () => {
  const a = await image()
  const b = await image(other)
  await call('get', '-maintenance/storage', other).expect(403)
  await call('patch', '-library/marks/' + b.id).send({ favorite: true }).expect(404)
  await call('patch', '-library/marks/' + a.id).send({ favorite: true, used: true, tags: ['资料'] }).expect(200)
  const page = await call('get', '').query({ quick: 'favorite', tag: '资料', pageSize: 1 }).expect(200)
  expect(page.body.data.total).toBe(1)
  expect(page.body.data.items[0].id).toBe(a.id)
  await call('patch', '-library/tags').send({ from: '资料', to: '项目资料' }).expect(200)
  expect((await call('get', '-library/marks')).body.data[0].tags).toEqual(['项目资料'])
  await call('patch', '-library/tags').send({ from: '项目资料', to: '' }).expect(200)
  expect((await call('get', '-library/marks')).body.data[0].tags).toEqual([])
  expect((await call('get', '/statistics').query({ quick: 'recent' }).expect(200)).body.data.byFileClass.image).toBe(1)
  await Media.updateOne({ _id: a._id }, { accessScope: 'vault' })
  expect((await call('get', '-library/marks')).body.data).toEqual([])
  const overview = await call('get', '-maintenance/storage').expect(200)
  expect(overview.body.data.entries.map((e) => e.id)).toEqual([b.id])
  expect(JSON.stringify(overview.body)).not.toContain(a.storagePath)
  await call('put', '-maintenance/quota/' + owner.id).send({ capacityMB: 0, dailyMB: 0, dailyFiles: 1 }).expect(200)
  await expect(image()).rejects.toMatchObject({ code: 'MEDIA_DAILY_LIMIT' })
  await call('get', '-maintenance/policies').expect(200)
  const events = await call('get', '-maintenance/events').expect(200)
  expect(events.body.data.items.some((item) => item.subject === b.id)).toBe(true)
  expect(JSON.stringify(events.body.data)).not.toContain(a.id)
})

it('同一用户的相同内容可人工整理，跨账号、版本保护和内容变化拒绝，恢复不破坏旧链接', async () => {
  const a = await image()
  const b = await image(owner, '第二份.jpg')
  const c = await image(other)
  const duplicate = await call('get', '-maintenance/inspect/duplicates').expect(200)
  expect(duplicate.body.data.groupCount).toBe(1)
  expect(duplicate.body.data.rows).toHaveLength(2)
  const url = '-library/versions/' + a.id
  await call('post', url).send({ action: 'add', mediaId: c.id }).expect(409)
  await call('post', url).send({ action: 'add', mediaId: b.id }).expect(200)
  expect((await call('get', url)).body.data.current).toBe(b.id)
  await call('post', url).send({ action: 'restore', mediaId: a.id }).expect(200)
  expect((await Media.findById(b.id)).url).toBe(b.url)
  await MediaReference.deleteMany({ targetType: 'media-version' })
  await call('delete', '/' + b.id).expect(409)
  await call('post', url).send({ action: 'unlink' }).expect(200)
  await call('post', '-maintenance/duplicates/recycle').send({ id: b.id, keep: c.id }).expect(409)
  await call('post', '-maintenance/duplicates/recycle').send({ id: b.id, keep: a.id }).expect(200)
  const deleted = await call('get', '/trash').query({ keyword: '第二份', start: new Date(Date.now() - 86400000).toISOString() }).expect(200)
  expect(deleted.body.data).toMatchObject({ total: 1, bytes: b.size })
  expect(deleted.body.data.items[0].deletedByName).toBe(owner.username)
  await call('post', '/' + b.id + '/restore').expect(200)
  expect((await Media.findById(b.id)).url).toBe(b.url)
})

it('检查与缓存重建不会清理原件，回收站拒绝未授权的单条及批量请求', async () => {
  const file = await image()
  await getMediaThumbnailFile(file)
  await call('post', '-maintenance/rebuild').send({ ids: [file.id] }).expect(200)
  for (const type of ['files', 'similar', 'references']) {
    const report = await call('get', '-maintenance/inspect/' + type).expect(200)
    expect(JSON.stringify(report.body)).not.toContain(file.storagePath)
  }
  const menu = await Menu.findOne({ code: 'content.media' })
  const role = await Role.create({ code: 'only-media', name: '仅素材', menuIds: [menu._id] })
  other.role = 'admin'
  other.roles = [role._id]
  await other.save()
  await call('get', '/trash', other).expect(403)
  await call('post', '/' + file.id + '/restore', other).expect(403)
  await call('delete', '/' + file.id + '/permanent', other).expect(403)
  await call('delete', '/trash/empty', other).expect(403)
  await call('get', '-maintenance/inspect/references', other).expect(403)
})

it('上传参数校验、批量重命名和重复检测均使用服务器端真实文件', async () => {
  await call('patch', '-maintenance/settings').send({ mediaThumbnailQuality: 0 }).expect(400)
  await call('patch', '-maintenance/settings').send({ mediaThumbnailQuality: 64, mediaThumbnailSize: 256, mediaRetryCount: 0, mediaSessionHours: 12, mediaConcurrency: 1 }).expect(200)
  expect((await call('get', '/upload-rules')).body.data.retries).toBe(0)
  const first = await image()
  const second = await image(owner, '第二张.jpg')
  const outsider = await image(other)
  const batch = { ids: [second.id, first.id], prefix: '产品', start: 4 }
  await call('post', '-library/batch-rename').send({ ...batch, ids: [first.id, outsider.id] }).expect(409)
  await call('post', '-library/batch-rename').send(batch).expect(200)
  expect((await Media.findById(first.id)).originalName).toBe('产品-005.jpg')
  const report = await call('get', '-maintenance/inspect/similar').expect(200)
  expect(report.body.data.groupCount).toBe(1)
  expect((await call('post', '-maintenance/rebuild').send({ ids: [first.id] })).body.data.succeeded).toBe(1)
  const cache = await call('get', '/thumbnail-cache').expect(200)
  expect(cache.body.data.items[0].mediaId).toBe(first.id)
  await Media.updateOne({ _id: first.id }, { accessScope: 'vault' })
  expect((await call('get', '/thumbnail-cache')).body.data.total).toBe(0)
  await call('post', '-maintenance/duplicates/recycle').send({ id: second.id, keep: first.id }).expect(409)
  expect((await Media.findById(second.id)).deletedAt).toBeNull()
})

it('锁定时回收站不返回密码箱数量、名字或占用，清空普通资源保留密码箱', async () => {
  const secret = await image()
  const regular = await image()
  await Media.updateOne({ _id: secret._id }, { accessScope: 'vault', deletedAt: new Date() })
  await call('delete', '/' + regular.id).send({ reason: '手动整理' }).expect(200)
  const page = await call('get', '/trash').query({ workspace: 'all' }).expect(200)
  expect(page.body.data.total).toBe(1)
  expect(page.body.data.items[0].deletionReason).toBe('手动整理')
  expect(page.body.data.bytes).toBe(regular.size)
  await call('delete', '/trash/empty').expect(200)
  expect(await Media.exists({ _id: regular._id })).toBeNull()
  expect(await Media.exists({ _id: secret._id })).toBeTruthy()
})

it('自动清理默认关闭，启用后排除已有库存、版本引用、回收后恢复的素材', async () => {
  const old = await image()
  const fresh = await image()
  const recovered = await image()
  const held = await image()
  const future = new Date(Date.now() + 35 * 86400000)
  await Media.updateOne({ _id: old._id }, { deletedAt: new Date(Date.now() - 86400000) })
  expect((await expireMediaTrash(future)).removed).toBe(0)
  await call('put', '-maintenance/retention').send({ days: 1 }).expect(400)
  await call('put', '-maintenance/retention').send({ days: 30 }).expect(200)
  for (const file of [fresh, recovered, held]) await call('delete', '/' + file.id).expect(200)
  await call('post', '/' + recovered.id + '/restore').expect(200)
  await MediaReference.create({ mediaId: held._id, targetType: 'media-version', targetId: 'test', field: 'versions', state: 'pending' })
  expect(await expireMediaTrash(future)).toEqual({ removed: 1, skipped: 1 })
  expect(await Media.exists({ _id: fresh._id })).toBeNull()
  expect(await Media.countDocuments()).toBe(3)
})
