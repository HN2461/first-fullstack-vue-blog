import path from 'node:path'
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { env } from '#config/env'
import { createApp } from '../src/app.js'
import { signAccessToken } from '#utils/jwt.js'
import { Media } from '#modules/media/models/Media.js'
import { MediaCategory } from '#modules/media/models/MediaCategory.js'
import { User } from '#modules/user/models/User.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'
import { pngFixture } from './helpers/resourceFixtures.js'
import { resolveManualMediaCategory } from '#modules/media/services/mediaCategory.service.js'

const root = path.join(env.rootDir, 'tests/.tmp/builtin-fixture')
const hash = data => createHash('sha256').update(data).digest('hex')
const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>'
const entries = [
  { key: 'weather:west-lake', folder: 'weather:photo', workId: 'west-lake', title: '杭州西湖', filename: 'west-lake.webp', file: 'assets/west-lake-v2.webp', sha256: hash(pngFixture), size: pngFixture.length },
  { key: 'festival:lantern', folder: 'festival:theme', title: '灯笼', keywords: ['春节'], filename: 'lantern.svg', svg, sha256: hash(svg), size: svg.length }
]
async function writeManifest(items) {
  await fs.writeFile(path.join(root, 'builtin-media.json'), JSON.stringify({ schema: 1, entries: items, indexHash: hash('fixture'), version: hash(JSON.stringify(items)) }))
}

describe('内置资源只读目录', () => {
  let app, owner, auth
  const url = '/api/admin/media'
  const get = route => request(app).get(route).set('Authorization', auth)
  beforeAll(async () => {
    await connectTestDatabase()
    await fs.mkdir(path.join(root, 'assets'), { recursive: true })
    await fs.writeFile(path.join(root, 'index.html'), 'fixture')
    await fs.writeFile(path.join(root, entries[0].file), pngFixture)
    app = createApp()
  })
  beforeEach(async () => {
    await clearTestDatabase()
    await ensureRbacSeed()
    await writeManifest(entries)
    owner = await User.create({ username: '内置验收', email: 'catalog@example.com', passwordHash: 'test', role: 'super_admin' })
    auth = 'Bearer ' + signAccessToken(owner)
  })
  afterAll(async () => {
    await fs.rm(root, { recursive: true, force: true })
    await disconnectTestDatabase()
  })
  it('按权限浏览只读树，支持关键词、清单版本与内联原件，不形成上传记录', async () => {
    const result = (await get(url + '/categories?includeBuiltins=true').expect(200)).body.data
    expect(result.find(row => row.id === 'builtin')).toMatchObject({ count: 6, childCount: 3, readonly: true })
    expect(result.find(row => row.id === 'builtin:weather:photo')).toMatchObject({ parentId: 'builtin:weather', count: 1 })
    expect(await MediaCategory.countDocuments({ name: '内置资源' })).toBe(0)
    const list = (await get(url).query({ categoryId: 'builtin:festival', keyword: '春节' }).expect(200)).body.data
    expect(list.total).toBe(1)
    const [item] = list.items
    expect(item.id).toBe('builtin:festival:lantern')
    for (const hidden of ['file', 'root', 'svg', 'storagePath']) expect(item[hidden]).toBeUndefined()
    await request(app).get(item.url).expect(401)
    const user = await User.create({ username: '普通用户', email: 'user@example.com', passwordHash: 'test', role: 'user' })
    await request(app).get(item.url).set('Authorization', 'Bearer ' + signAccessToken(user)).expect(403)
    await get(item.url).expect('Content-Type', /svg/).expect(200)
    await get(item.url + '&download=1').expect('Content-Disposition', /attachment/).expect(200)
    await get(url + '/builtins/builtin:festival:lantern?v=old').expect(409)
    await get(url + '/builtins/builtin:missing').expect(404)
    await get(url + '/builtins/builtin:font:pdf:cjk:bold?download=1').expect(403)
    expect(await Media.countDocuments()).toBe(0)
  })
  it('旧版节日图标注明旧地址用途，原目录、搜索和原件读取保持可用', async ({ onTestFinished }) => {
    const legacy = {
      key: 'legacy:2744', folder: 'legacy:festival', title: '雪花', filename: '2744.svg',
      file: 'assets/festival-icons/2744.svg', sha256: hash(svg), size: svg.length
    }
    await fs.mkdir(path.join(root, 'assets/festival-icons'), { recursive: true })
    await fs.writeFile(path.join(root, legacy.file), svg)
    onTestFinished(() => fs.rm(path.join(root, legacy.file), { force: true }))
    await writeManifest([...entries, legacy])
    const folders = (await get(url + '/categories?includeBuiltins=true').expect(200)).body.data
    expect(folders.find(row => row.id === 'builtin:legacy')).toMatchObject({ name: '旧版节日图标', count: 1 })
    const list = (await get(url).query({ builtinMode: 'builtin', keyword: '历史兼容' }).expect(200)).body.data
    expect(list.total).toBe(1)
    const [item] = list.items
    expect(item).toMatchObject({
      id: 'builtin:legacy:2744', categoryId: 'builtin:legacy:festival', category: 'Twemoji 图标',
      status: '仅保留旧地址', usageText: expect.stringContaining('已使用新版图标')
    })
    const folder = (await get(url).query({ categoryId: item.categoryId }).expect(200)).body.data
    expect(folder.items).toEqual([item])
    await get(item.url).expect('Content-Type', /svg/).expect(200)
  })
  it('上传与内置跨页统计一致，范围排除密码箱，业务替换不修改原件', async () => {
    const doc = { uploader: owner._id, category: '未分类', fileClass: 'document', kind: 'attachment',
      size: 10, filename: 'note.txt', originalName: 'note.txt', mimeType: 'text/plain', storagePath: '/test', url: '/example' }
    await Media.create([doc, { ...doc, accessScope: 'vault' }])
    await Setting.create({ key: 'weatherGallery', value: { works: [{ id: 'west-lake', enabled: true, imageMediaId: 'test' }] } })
    const params = { builtinMode: 'combined', pageSize: 2 }
    const one = (await get(url).query(params).expect(200)).body.data
    const two = (await get(url).query({ ...params, page: 2 }).expect(200)).body.data
    expect(one.total).toBe(7)
    expect(one.items[0].originalName).toBe('note.txt')
    expect(one.items[1]).toMatchObject({ id: 'builtin:weather:west-lake', status: '已替换' })
    expect(two.items[0].title).toBe('灯笼')
    const stats = (await get(url + '/statistics').query(params).expect(200)).body.data
    expect(stats.byFileClass).toMatchObject({ image: 2, document: 1, font: 4 })
    expect((await get(url).query({ ...params, fileClass: 'font' })).body.data.total).toBe(4)
    expect((await get(url).query({ builtinMode: 'builtin', keyword: '西湖' })).body.data.total).toBe(1)
    await get(one.items[1].url).expect(200)
    expect((await get(url + '/builtins/builtin:font:pdf:cjk:bold').expect(200)).headers['content-type']).toContain('image/png')
  })
  it('单条和混合批量写操作不能触及内置文件或目录', async () => {
    const id = 'builtin:festival:lantern'
    for (const route of ['/' + id, '/' + id + '/permanent', '/categories/builtin:weather', '/builtins/' + id]) {
      await request(app).delete(url + route).set('Authorization', auth).expect(403)
    }
    await request(app).patch(url + '/' + id + '/name').set('Authorization', auth).send({ originalName: '改名' }).expect(403)
    await request(app).post(url + '/batch/delete').set('Authorization', auth).send({ ids: [owner.id, id] }).expect(403)
    await request(app).post(url + '/categories').set('Authorization', auth).send({ name: '目录', parentId: 'builtin' }).expect(403)
    await request(app).post(url + '/categories').set('Authorization', auth).send({ name: '内置资源' }).expect(409)
    await request(app).post(url).set('Authorization', auth).field('categoryId', 'builtin:weather').attach('file', pngFixture, 'image.png').expect(403)
    await request(app).post('/api/resources/upload/admin-library?categoryId=builtin').set('Authorization', auth).expect(403)
    await request(app).post('/api/resources/upload/admin-library').set('Authorization', auth)
      .field('category', '内置资源').attach('file', pngFixture, 'image.png').expect(403)
    await request(app).post('/api/admin/media-uploads').set('Authorization', auth)
      .send({ uploadId: 'db2cc720-cc1c-4a06-b1f5-0a4ac6b88882', name: 'a.png', size: 100, categoryId: 'builtin:weather' }).expect(400)
    await request(app).patch(url + '/category/batch').set('Authorization', auth)
      .send({ ids: [owner.id], categoryId: 'builtin:weather' }).expect(403)
    await expect(resolveManualMediaCategory('内置资源', owner)).rejects.toMatchObject({ statusCode: 403 })
    expect(await Media.countDocuments()).toBe(0)
  })
  it('维护检查识别缺失原件和未知业务，非法清单不影响普通上传目录', async () => {
    await fs.writeFile(path.join(root, entries[0].file), 'changed')
    const check = (await get('/api/admin/media-maintenance/builtins').expect(200)).body.data
    expect(check.issues.some(i => i.id === 'builtin:weather:west-lake')).toBe(true)
    await get(url + '/builtins/builtin:weather:west-lake').expect(409)
    await writeManifest([{ ...entries[0], file: '../outside.webp' }])
    await get(url).query({ builtinMode: 'builtin' }).expect(503)
    await get(url + '/categories?includeBuiltins=true').expect(200)
    await get(url).expect(200)
  })
})
