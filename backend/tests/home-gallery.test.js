import request from 'supertest'
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest'
import { createApp } from '../src/app.js'
import { defaultHomeGallery } from '#modules/settings/constants/homeGallery.js'
import { updateSettings } from '#modules/settings/services/setting.service.js'
import { homeGallerySchema } from '#modules/settings/validators/homeGallery.validator.js'
import { User } from '#modules/user/models/User.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { Media } from '#modules/media/models/Media.js'
import { MediaReference } from '#modules/media/models/MediaReference.js'
import { deleteMedia } from '#modules/media/services/media.service.js'
import { reconcileResources } from '#modules/media/services/resourceMigration.service.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { pngFixture } from './helpers/resourceFixtures.js'
import { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

describe('首页作品配置', () => {
  const app = createApp()
  const adminUrl = '/api/admin/settings/home-gallery'
  const publicUrl = '/api/public/home-gallery'
  const uploadUrl = '/api/resources/upload/home-gallery-image'
  let owner, auth, otherAuth
  const link = { kind: 'link', title: '声音实验', category: '声音', id: 'sound', linkUrl: 'https://example.org/sound' }
  const otherLink = { ...link, id: 'spare', title: '待整理作品' }
  beforeAll(connectTestDatabase)
  beforeEach(async () => {
    await clearTestDatabase()
    await ensureRbacSeed()
    owner = await User.create({ username: '展览管理者', email: 'gallery@example.com', passwordHash: 'test', role: 'super_admin' })
    const other = await User.create({ username: '站点管理员', email: 'gallery-admin@example.com', passwordHash: 'test', role: 'admin' })
    auth = { Authorization: 'Bearer ' + signAccessToken(owner) }
    otherAuth = { Authorization: 'Bearer ' + signAccessToken(other) }
  })
  afterAll(disconnectTestDatabase)

  it('未配置时默认每十五分钟轮播动画和风光摄影，游客访问不会向站点设置写入默认值', async () => {
    expect((await request(app).get('/api/public/site/profile').expect(200)).body.data.homeGalleryEnabled).toBe(true)
    expect((await request(app).get(publicUrl).expect(200)).body.data).toMatchObject({
      mode: 'shuffle', intervalMinutes: 15, schedules: [], works: [],
      selectedIds: defaultHomeGallery().selectedIds
    })
    expect(new Set(defaultHomeGallery().selectedIds).size).toBe(45)
    expect(defaultHomeGallery().selectedIds).toContain('builtin-aurora')
    expect(defaultHomeGallery().selectedIds).not.toContain('builtin-wave')
    expect((await request(app).get(adminUrl).set(auth).expect(200)).body.data).toEqual(defaultHomeGallery())
    expect(await Setting.exists({ key: 'homeGallery' })).toBeNull()
  })

  it('配置、上传和选择均限制为超管，通用设置不能注入作品', async () => {
    await request(app).get(adminUrl).expect(401)
    await request(app).get(adminUrl).set(otherAuth).expect(403)
    await request(app).put(adminUrl).set(otherAuth).send(defaultHomeGallery()).expect(403)
    await request(app).post(uploadUrl).set(otherAuth).attach('file', pngFixture, 'art.png').expect(403)
    await request(app).get('/api/resources?scene=home-gallery-image').set(otherAuth).expect(403)
    await request(app).patch('/api/admin/settings').set(auth).send({ homeGallery: {} }).expect(400)
    await expect(updateSettings({ homeGallery: {} }, owner)).rejects.toMatchObject({ code: 'SETTING_KEY_RESERVED' })
    expect((await request(app).get(adminUrl).set(auth)).body.data).toEqual(defaultHomeGallery())
  })

  it('固定、时段与经典模式仅发布各自的候选作品，允许只在晚间播放', async () => {
    const config = { ...defaultHomeGallery(), mode: 'fixed', fixedId: link.id, works: [link, otherLink] }
    await request(app).put(adminUrl).set(auth).send(config).expect(200)
    expect((await request(app).get(publicUrl)).body.data).toMatchObject({ fixedId: link.id, works: [link], selectedIds: [], schedules: [] })
    const profile = (await request(app).get('/api/public/site/profile')).body.data
    expect(profile.homeGalleryEnabled).toBe(true)
    expect(profile).not.toHaveProperty('homeGallery')
    expect((await request(app).get('/api/admin/settings').set(auth)).body.data).not.toHaveProperty('homeGallery')
    const schedules = [{ start: '23:00', end: '02:00', selectedIds: [otherLink.id] }]
    await request(app).put(adminUrl).set(auth).send({ ...config, mode: 'shuffle', schedules, selectedIds: [] }).expect(200)
    expect((await request(app).get(publicUrl)).body.data).toMatchObject({ fixedId: '', works: [otherLink], schedules, selectedIds: [] })
    await request(app).put(adminUrl).set(auth).send({ ...config, mode: 'classic', schedules }).expect(200)
    expect((await request(app).get('/api/public/site/profile')).body.data.homeGalleryEnabled).toBe(false)
    expect((await request(app).get(publicUrl)).body.data).toMatchObject({ mode: 'classic', works: [], selectedIds: [], schedules: [] })
    expect((await request(app).get(adminUrl).set(auth)).body.data.works).toHaveLength(2)
  })

  it('校验作品类型、链接、资源身份、唯一编号和跨午夜交叠', () => {
    const config = { ...defaultHomeGallery(), works: [link] }
    for (const linkUrl of ['javascript:alert(1)', '//example.org', 'https:/example.org', 'https://name:pwd@example.org', ' ']) {
      expect(homeGallerySchema.safeParse({ ...config, works: [{ ...link, linkUrl }] }).success).toBe(false)
    }
    for (const change of [
      { works: [{ ...link, imageUrl: 'https://example.org/image.png' }] },
      { works: [link, link] }, { works: [{ ...link, id: 'classic' }] }, { fixedId: 'missing' }, { selectedIds: ['missing'] },
      { schedules: [{ start: '22:00', end: '03:00', selectedIds: ['sound'] }, { start: '02:00', end: '08:00', selectedIds: ['sound'] }] }
    ]) expect(homeGallerySchema.safeParse({ ...config, ...change }).success).toBe(false)
  })

  it('公开图片上传、挑选、复用、检查权威引用并解绑，私人图片不会从封面公开', async () => {
    const uploaded = await request(app).post(uploadUrl).set(auth).attach('file', pngFixture, 'art.png').expect(201)
    const imageMediaId = uploaded.body.data.mediaId
    const imageUrl = '/api/resources/' + imageMediaId + '/content'
    const art = { kind: 'image', title: '画', category: '像素', id: 'art', imageMediaId }
    const config = { ...defaultHomeGallery(), mode: 'fixed', fixedId: 'art', works: [art, { ...link, imageMediaId }] }
    const saved = await request(app).put(adminUrl).set(auth).send(config).expect(200)
    expect(saved.body.data.works[0].imageUrl).toBe(imageUrl)
    await request(app).get(imageUrl).expect(200)
    expect((await request(app).get('/api/resources?scene=home-gallery-image').set(auth)).body.data.items.map((item) => item.mediaId)).toContain(imageMediaId)
    expect(await MediaReference.countDocuments({ mediaId: imageMediaId })).toBe(1)
    await MediaReference.deleteMany({ mediaId: imageMediaId })
    await expect(deleteMedia(imageMediaId, owner)).rejects.toMatchObject({ code: 'MEDIA_REFERENCED' })
    expect((await reconcileResources({ apply: true })).bindings).toBe(1)
    expect((await reconcileResources()).bindings).toBe(0)
    await Media.updateOne({ _id: imageMediaId }, { $set: { accessScope: 'private' } })
    expect((await request(app).get(publicUrl)).body.data.works).toEqual([])
    await request(app).put(adminUrl).set(auth).send(config).expect(403)
    await Media.updateOne({ _id: imageMediaId }, { $set: { accessScope: 'public' } })
    await request(app).put(adminUrl).set(auth).send({ ...config, fixedId: link.id, works: [{ ...link, imageMediaId }] }).expect(200)
    expect((await request(app).get(publicUrl)).body.data.works[0].imageUrl).toBe(imageUrl)
    await request(app).put(adminUrl).set(auth).send(defaultHomeGallery()).expect(200)
    expect(await MediaReference.countDocuments({ mediaId: imageMediaId })).toBe(0)
    expect((await Media.findById(imageMediaId)).lifecycleStatus).toBe('pending')
  })
})
