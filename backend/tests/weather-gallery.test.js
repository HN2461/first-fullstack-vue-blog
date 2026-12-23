import request from 'supertest'
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest'
import { createApp } from '../src/app.js'
import { WEATHER_BUILTINS, WEATHER_GROUPS } from '#modules/settings/constants/weatherGallery.js'
import { personalScenerySchema, weatherGallerySchema } from '#modules/settings/validators/weatherGallery.validator.js'
import { weatherAdditions } from '../src/scripts/expandBuiltinGalleries.js'
import { updateSettings } from '#modules/settings/services/setting.service.js'
import { User } from '#modules/user/models/User.js'
import { Media } from '#modules/media/models/Media.js'
import { MediaReference } from '#modules/media/models/MediaReference.js'
import { deleteMedia } from '#modules/media/services/media.service.js'
import { reconcileResources } from '#modules/media/services/resourceMigration.service.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { pngFixture } from './helpers/resourceFixtures.js'
import { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

const adminUrl = '/api/admin/settings/weather-gallery'
const viewUrl = '/api/location/weather-gallery'
const uploadUrl = '/api/resources/upload/weather-gallery-image'
const crop = { x: 50, y: 50, zoom: 110 }
const playback = {
  mode: 'weather', fixedId: '', selectedIds: [], stay: 18, transition: 6, direction: 'right',
  order: 'sequence', avoidRepeat: true, rotate: true, dayNight: true, localFirst: false,
  rain: 'normal', snow: 'normal', glimmer: true, brightness: 74
}
const work = { id: 'jiuzhai', title: '九寨沟', imageMediaId: '', enabled: true, reflection: true, desktop: crop, mobile: crop, dialog: crop, notes: '仅后台' }
const groups = Object.fromEntries(WEATHER_GROUPS.map(key => [key, ['jiuzhai']]))
const config = { playback, works: [work], groups }

it('旧天气图库只在分组保持默认时追加，保留原照片设置，不复活停用、替换或移除的内容', () => {
  const works = WEATHER_BUILTINS.map(id => ({ ...work, id }))
  const defaults = { ...config, works, groups: { ...groups, sun: ['jiuzhai', 'yalong'] } }
  const old = { ...config, works: works.slice(0, 23), playback: { ...playback, stay: 42 } }
  const original = structuredClone(old)
  const delta = weatherAdditions(old, defaults)
  expect(delta.works.map(row => row.id)).toEqual(WEATHER_BUILTINS.slice(23))
  expect(delta.groups.sun).toEqual(['yalong'])
  expect(old).toEqual(original)
  expect(weatherAdditions(defaults, defaults)).toBeNull()
  expect(weatherAdditions({ ...old, groups: { ...groups, rain: [] } }, defaults)).toBeNull()
  expect(weatherAdditions({ ...old, works: old.works.slice(1) }, defaults)).toBeNull()
  for (const change of [{ enabled: false }, { imageMediaId: 'a'.repeat(24) }]) {
    const edited = old.works.map((row, index) => index ? row : { ...row, ...change })
    expect(weatherAdditions({ ...old, works: edited }, defaults)).toBeNull()
  }
})

it('天气图库扩容后可再收录 100 张自定义风景，分组、选播和个人偏好均支持全选', () => {
  expect(WEATHER_BUILTINS.length).toBeGreaterThanOrEqual(53)
  const custom = Array.from({ length: 100 }, (_, i) => ({
    ...work, id: 'photo-' + i, imageMediaId: 'a'.repeat(24)
  }))
  const works = [...WEATHER_BUILTINS.map(id => ({ ...work, id })), ...custom]
  const ids = works.map(row => row.id)
  const gallery = {
    works, groups: { ...groups, sun: ids },
    playback: { ...playback, mode: 'selected', selectedIds: ids }
  }
  expect(weatherGallerySchema.safeParse(gallery).success).toBe(true)
  const extra = { ...custom[0], id: 'photo-extra' }
  expect(weatherGallerySchema.safeParse({ ...gallery, works: [...works, extra] }).success).toBe(false)
  const personal = { custom: true, playback: gallery.playback, liked: ids, hidden: [] }
  expect(personalScenerySchema.safeParse(personal).success).toBe(true)
  expect(personalScenerySchema.safeParse({ ...personal, liked: [...ids, extra.id] }).success).toBe(false)
})

describe('天气风景库与个人偏好', () => {
  const app = createApp()
  let owner, auth, otherAuth
  beforeAll(connectTestDatabase)
  beforeEach(async () => {
    await clearTestDatabase()
    await ensureRbacSeed()
    owner = await User.create({ username: '风景管理员', email: 'view@example.com', passwordHash: 'test', role: 'super_admin' })
    const other = await User.create({ username: '其他管理员', email: 'other@example.com', passwordHash: 'test', role: 'admin' })
    auth = { Authorization: 'Bearer ' + signAccessToken(owner) }
    otherAuth = { Authorization: 'Bearer ' + signAccessToken(other) }
  })
  afterAll(disconnectTestDatabase)

  it('未设置保留内置图库，后台只允许超级管理员，工作台受天气权限限制', async () => {
    await request(app).get(viewUrl).expect(401)
    await request(app).get(viewUrl).set(otherAuth).expect(403)
    expect((await request(app).get(adminUrl).set(auth).expect(200)).body.data).toEqual({ configured: false })
    await request(app).get(adminUrl).set(otherAuth).expect(403)
    await request(app).put(adminUrl).set(otherAuth).send(config).expect(403)
    await request(app).post(uploadUrl).set(otherAuth).attach('file', pngFixture, 'test.png').expect(403)
    await request(app).get('/api/resources?scene=weather-gallery-image').set(otherAuth).expect(403)
    await expect(updateSettings({ weatherGallery: {} }, owner)).rejects.toMatchObject({ code: 'SETTING_KEY_RESERVED' })
    await request(app).put(adminUrl).set(auth).send(config).expect(200)
    expect((await request(app).get('/api/admin/settings').set(auth)).body.data).not.toHaveProperty('weatherGallery')
    const client = (await request(app).get(viewUrl).set(auth).expect(200)).body.data
    expect(client.works[0]).not.toHaveProperty('notes')
    expect(client.groups.rain).toEqual(['jiuzhai'])
    await request(app).put(adminUrl).set(auth).send({ ...config, works: [{ ...work, enabled: false }] }).expect(200)
    expect((await request(app).get(viewUrl).set(auth)).body.data.works).toEqual([])
  })

  it('错误链接、私带地址、无效坐标、越界时长和未知编号无法保存', () => {
    for (const edit of [{ source: 'javascript:alert(1)' }, { longitude: 77 }, { latitude: 91, longitude: 2 },
      { imageUrl: 'https://example.com' }, { id: 'not-builtin' }, { desktop: { ...crop, zoom: 50 } }]) {
      expect(weatherGallerySchema.safeParse({ ...config, works: [{ ...work, ...edit }] }).success).toBe(false)
    }
    for (const edit of [{ stay: 4 }, { transition: 21 }, { mode: 'fixed' }, { mode: 'selected', selectedIds: ['invalid'] }]) {
      expect(weatherGallerySchema.safeParse({ ...config, playback: { ...playback, ...edit } }).success).toBe(false)
    }
  })

  it('个人资料只保存自己的风景编号和播放参数，不能注入自定义图片', async () => {
    const scenery = { custom: true, liked: ['jiuzhai'], hidden: [], playback: { ...playback, stay: 35 } }
    const weather = { city: '', mode: 'icon', motion: true, tint: true, trips: true, favorites: [], scenery }
    const saved = await request(app).put('/api/profile').set(auth).send({ weather }).expect(200)
    expect(saved.body.data.weather.scenery).toEqual(scenery)
    expect((await request(app).get('/api/profile').set(otherAuth)).body.data.weather.scenery).toBeUndefined()
    weather.scenery.works = [work]
    await request(app).put('/api/profile').set(auth).send({ weather }).expect(400)
  })

  it('上传、复用、引用丢失修复、停用保护、私人隔离与最终解绑', async () => {
    const uploaded = await request(app).post(uploadUrl).set(auth).attach('file', pngFixture, 'lake.png').expect(201)
    const imageMediaId = uploaded.body.data.mediaId
    expect((await Media.findById(imageMediaId)).category).toBe('天气背景图片')
    const upload = { ...work, imageMediaId, id: 'photo-one' }
    const save = { ...config, works: [work, upload, { ...upload, id: 'photo-two', enabled: false }] }
    const result = await request(app).put(adminUrl).set(auth).send(save).expect(200)
    const path = result.body.data.works[1].imageUrl
    await request(app).get(path).expect(200)
    expect((await request(app).get('/api/resources?scene=weather-gallery-image').set(auth)).body.data.items.map(i => i.mediaId)).toContain(imageMediaId)
    expect(await MediaReference.countDocuments({ mediaId: imageMediaId })).toBe(1)
    await MediaReference.deleteMany({ mediaId: imageMediaId })
    await expect(deleteMedia(imageMediaId, owner)).rejects.toMatchObject({ code: 'MEDIA_REFERENCED' })
    expect((await reconcileResources({ apply: true })).bindings).toBe(1)
    expect((await reconcileResources()).bindings).toBe(0)
    await Media.updateOne({ _id: imageMediaId }, { $set: { accessScope: 'private' } })
    expect((await request(app).get(viewUrl).set(auth)).body.data.works).toHaveLength(1)
    await request(app).put(adminUrl).set(auth).send(save).expect(403)
    await Media.updateOne({ _id: imageMediaId }, { $set: { accessScope: 'public' } })
    await request(app).put(adminUrl).set(auth).send({ ...config, works: [work, save.works[2]] }).expect(200)
    await expect(deleteMedia(imageMediaId, owner)).rejects.toMatchObject({ code: 'MEDIA_REFERENCED' })
    await request(app).put(adminUrl).set(auth).send(config).expect(200)
    expect(await MediaReference.countDocuments({ mediaId: imageMediaId })).toBe(0)
    expect((await Media.findById(imageMediaId)).lifecycleStatus).toBe('pending')
  })
})
