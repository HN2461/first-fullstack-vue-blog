import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { signAccessToken } from '#utils/jwt.js'
import { User } from '#modules/user/models/User.js'
import { MediaReference } from '#modules/media/models/MediaReference.js'
import { Media } from '#modules/media/models/Media.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { reconcileResources } from '#modules/media/services/resourceMigration.service.js'
import { deleteMedia } from '#modules/media/services/media.service.js'
import { connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'
import { pngFixture } from './helpers/resourceFixtures.js'

const app = createApp()
const admin = '/api/admin/promo-video'
const upload = '/api/resources/upload/promo-video'
const pub = '/api/public/promo'

// 只构造检查容器所需的盒结构。另用成片验证实际 H.264 播放及时间轴。
function atom(type, ...parts) {
  const content = Buffer.concat(parts)
  const head = Buffer.alloc(8)
  head.writeUInt32BE(content.length + 8)
  head.write(type, 4)
  return Buffer.concat([head, content])
}
function movie(width, height) {
  const header = Buffer.alloc(32)
  header.writeUInt32BE(1000, 12)
  header.writeUInt32BE(120000, 16)
  const avc = Buffer.alloc(78)
  avc.writeUInt16BE(width, 24)
  avc.writeUInt16BE(height, 26)
  const table = atom('stbl', atom('stsd', Buffer.alloc(8), atom('avc1', avc, atom('avcC', Buffer.from([1, 66, 0, 30])))))
  const media = atom('mdia', atom('hdlr', Buffer.alloc(8), Buffer.from('vide')), atom('minf', table))
  return Buffer.concat([atom('ftyp', Buffer.from('isom0000isom')), atom('moov', atom('mvhd', header), atom('trak', media)), atom('mdat', Buffer.alloc(123))])
}

describe('固定宣传页与版本引用', () => {
  let owner, auth, other
  beforeAll(async () => {
    await connectTestDatabase()
    await ensureRbacSeed()
    owner = await User.create({ username: '发布人', email: 'owner@example.test', role: 'super_admin', passwordHash: 'test' })
    const member = await User.create({ username: '阅读者', email: 'reader@example.test', role: 'user', passwordHash: 'test' })
    auth = { Authorization: 'Bearer ' + signAccessToken(owner) }
    other = { Authorization: 'Bearer ' + signAccessToken(member) }
  })
  afterAll(disconnectTestDatabase)

  it('拒绝未授权管理、假视频和越权资源', async () => {
    await request(app).get(admin).expect(401)
    await request(app).get(admin).set(other).expect(403)
    await request(app).post(upload).set(other).attach('file', movie(8, 4), 'sample.mp4').expect(403)
    await request(app).post(upload).set(auth).attach('file', Buffer.from('not a movie'), 'test.mp4').expect(400)
    await request(app).post(admin).set(auth).send({ title: '外链', landscape: 'https://example.com' }).expect(400)
  })

  it('双屏发布、拖动、替换、回滚、撤下及删除，全程保护剩余版本', async () => {
    const send = async (body, name, path = upload) =>
      (await request(app).post(path).set(auth).attach('file', body, name).expect(201)).body.data
    const h = await send(movie(960, 540), 'long.mp4')
    const v = await send(movie(540, 960), 'short.mp4')
    const cover = await send(pngFixture, 'cover.png', '/api/resources/upload/promo-poster')
    const payload = { title: '驿站', landscape: h.mediaId, portrait: v.mediaId, poster: cover.mediaId }
    const create = async data => (await request(app).post(admin).set(auth).send(data).expect(201)).body.data
    const change = (id, revision) => request(app).put(admin + '/current').set(auth).send({ id, revision })
    const erase = (id, revision) => request(app).delete(admin + '/' + id).set(auth).send({ revision })
    await request(app).get(h.url).expect(401)
    await request(app).get(h.url).set(other).expect(403)
    await request(app).post(admin).set(auth).send({ ...payload, poster: h.mediaId }).expect(403)
    await request(app).post(admin).set(auth).send({ ...payload, captions: 'broken' }).expect(400)
    const one = await create({ ...payload, captions: '1\n00:00:01,000 --> 00:00:03,000\n第一站' })
    await request(app).get(pub).expect(404)
    await change(one.id, 1).expect(200)
    const output = (await request(app).get(pub).expect(200)).body.data
    expect(output.captions).toContain('WEBVTT')
    expect(output.landscape.seconds).toBe(120)
    expect(JSON.stringify(output)).not.toContain(h.mediaId)
    await request(app).get(output.landscape.url).set('Range', 'bytes=1-9').expect(206).expect('Content-Length', '9')
    await request(app).get(output.portrait.url).set('Range', 'bytes=-6').expect(206)
    await request(app).get(output.landscape.url).set('Range', 'bytes=999999-').expect(416)
    await request(app).get(output.poster.url).expect(200)
    await erase(one.id, 2).expect(409)
    const two = await create({ title: '第二版', landscape: h.mediaId })
    await change(two.id, 2).expect(409)
    await change(two.id, 3).expect(200)
    await request(app).get(output.landscape.url).expect(404)
    await change(one.id, 4).expect(200)
    await erase(two.id, 5).expect(200)
    expect(await MediaReference.countDocuments({ mediaId: h.mediaId })).toBe(1)
    await expect(deleteMedia(h.mediaId, owner)).rejects.toBeTruthy()
    await MediaReference.deleteOne({ mediaId: v.mediaId })
    await reconcileResources({ apply: true })
    expect(await MediaReference.countDocuments({ mediaId: v.mediaId })).toBe(1)
    await change(null, 6).expect(200)
    await request(app).get(output.landscape.url).expect(404)
    await request(app).get(pub).expect(404)
    await erase(one.id, 7).expect(200)
    expect((await Media.findById(h.mediaId)).lifecycleStatus).toBe('pending')
  })
})
