import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { signAccessToken } from '#utils/jwt.js'
import { User } from '#modules/user/models/User.js'
import { Media } from '#modules/media/models/Media.js'
import { MediaReference } from '#modules/media/models/MediaReference.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { deleteMedia } from '#modules/media/services/media.service.js'
import { findMediaReferences } from '#modules/media/services/mediaReference.service.js'
import { reconcileResources } from '#modules/media/services/resourceMigration.service.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { updateSettings } from '#modules/settings/services/setting.service.js'
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'
import { pngFixture } from './helpers/resourceFixtures.js'

const app = createApp()
const endpoint = '/api/admin/settings/site-icons'
const picker = '/api/resources?scene=site-icon'
const uploadEndpoint = '/api/resources/upload/site-icon'
const initial = { logo: { builtin: 'pages' }, favicon: null, version: null }
const fallback = { logoUrl: '/site-pages.png', faviconUrl: '/site-pages.png' }
const authFor = user => ({ Authorization: 'Bearer ' + signAccessToken(user) })
const read = async () => (await request(app).get('/api/public/site/profile').expect(200)).body.data.siteIcons

describe('站点图标', () => {
  let owner, auth, other
  beforeAll(connectTestDatabase)
  afterAll(disconnectTestDatabase)
  beforeEach(async () => {
    await clearTestDatabase()
    await ensureRbacSeed()
    owner = await User.create({ username: '站点管理', email: 'site-owner@example.com', passwordHash: 'test', role: 'super_admin' })
    auth = authFor(owner)
    other = authFor(await User.create({ username: '普通管理', email: 'site-other@example.com', passwordHash: 'test', role: 'admin' }))
  })

  it('缺省显示蓝色书页，配置、选择、上传均限超级管理员，禁止地址或通用接口直接覆盖', async () => {
    expect(await read()).toEqual(fallback)
    expect(await Setting.exists({ key: 'siteIcons' })).toBeNull()
    await request(app).get(endpoint).expect(401)
    await request(app).get(endpoint).set(other).expect(403)
    await request(app).get(picker).set(other).expect(403)
    await request(app).put(endpoint).set(other).send(initial).expect(403)
    await request(app).post(uploadEndpoint).set(other).attach('file', pngFixture, 'site.png').expect(403)
    await request(app).patch('/api/admin/settings').set(auth).send({ siteIcons: initial }).expect(400)
    await expect(updateSettings({ siteIcons: initial }, owner)).rejects.toMatchObject({ code: 'SETTING_KEY_RESERVED' })
    await request(app).put(endpoint).set(auth).send({ ...initial, favicon: { url: '/uploads/old.png' } }).expect(400)
    await request(app).put(endpoint).set(auth).send({ ...initial, logo: { builtin: 'invalid' } }).expect(400)
    await request(app).post(uploadEndpoint).set(auth).attach('file', Buffer.from('fake'), 'site.png').expect(400)
  })

  it('两处共用图片只记一次引用，恢复内置后解除最后一次绑定，丢失索引时仍能核对并阻止删除', async () => {
    const upload = await request(app).post(uploadEndpoint).set(auth).attach('file', pngFixture, 'icon.png').expect(201)
    const mediaId = upload.body.data.mediaId
    const url = '/api/resources/' + mediaId + '/content'
    const icon = { mediaId }
    const put = data => request(app).put(endpoint).set(auth).send(data)
    const original = await request(app).get(endpoint).set(auth).expect(200)
    expect(original.body.data).toMatchObject(initial)
    const shared = await put({ ...initial, logo: icon, favicon: icon }).expect(200)
    expect(shared.body.data.version).toBe(1)
    expect(await read()).toEqual({ logoUrl: url, faviconUrl: url })
    await request(app).get(url).expect(200)
    expect((await request(app).get(picker).set(auth).expect(200)).body.data.items.map(row => row.mediaId)).toContain(mediaId)
    expect(await MediaReference.countDocuments({ mediaId })).toBe(1)
    await put(initial).expect(409)
    await put({ version: 1, logo: { builtin: 'book' }, favicon: icon }).expect(200)
    expect(await read()).toEqual({ logoUrl: '/favicon.svg', faviconUrl: url })
    expect(await MediaReference.countDocuments({ mediaId })).toBe(1)
    await MediaReference.deleteMany({ mediaId })
    const references = await findMediaReferences(await Media.findById(mediaId))
    expect(references).toContainEqual(expect.objectContaining({ routeQuery: { section: 'site', settingKey: 'siteIcons' } }))
    await expect(deleteMedia(mediaId, owner)).rejects.toMatchObject({ code: 'MEDIA_REFERENCED' })
    expect((await reconcileResources({ apply: true })).bindings).toBe(1)
    expect((await reconcileResources()).bindings).toBe(0)
    await put({ ...initial, version: 2 }).expect(200)
    expect(await read()).toEqual(fallback)
    expect(await MediaReference.countDocuments({ mediaId })).toBe(0)
    expect((await Media.findById(mediaId)).lifecycleStatus).toBe('pending')
  })

  it('只选择公开素材，失效图片回退，过期窗口不会替换新配置或产生多余引用', async () => {
    const library = await request(app).post('/api/resources/upload/admin-library').set(auth).attach('file', pngFixture, 'brand.png').expect(201)
    const { mediaId } = library.body.data
    const input = { ...initial, logo: { mediaId } }
    await request(app).put(endpoint).set(auth).send(input).expect(200)
    const url = '/api/resources/' + mediaId + '/content'
    expect(await read()).toEqual({ logoUrl: url, faviconUrl: url })
    const next = await request(app).post(uploadEndpoint).set(auth).attach('file', pngFixture, 'second.png').expect(201)
    await request(app).put(endpoint).set(auth).send({ ...initial, logo: { mediaId: next.body.data.mediaId } }).expect(409)
    expect(await MediaReference.countDocuments({ mediaId: next.body.data.mediaId })).toBe(0)
    await Media.updateOne({ _id: mediaId }, { $set: { accessScope: 'private' } })
    expect(await read()).toEqual(fallback)
    await request(app).get(url).expect(401)
    await request(app).put(endpoint).set(auth).send({ ...input, version: 1 }).expect(403)
    expect((await request(app).get(picker).set(auth).expect(200)).body.data.items).toHaveLength(0)
    expect((await reconcileResources()).errors.length).toBeGreaterThan(0)
    await request(app).put(endpoint).set(auth).send({ ...initial, version: 1 }).expect(200)
    expect((await Media.findById(mediaId)).lifecycleStatus).toBe('retained')
  })
})
