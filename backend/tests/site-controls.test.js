import { beforeAll, afterAll, beforeEach, it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { User } from '#modules/user/models/User.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { getSettings } from '#modules/settings/services/setting.service.js'
import { createArticle } from '#modules/content/services/article.service.js'
import { getRecentRequestMetrics, requestMetricsMiddleware } from '../src/middlewares/requestMetrics.js'
import { refreshLegacySiteDescription } from '../src/scripts/refreshLegacySiteDescription.js'
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

const app = createApp()
let actor
let auth
const get = url => request(app).get('/api/admin/' + url).set(auth)
const patch = data => request(app).patch('/api/admin/settings').set(auth).send(data)

beforeAll(connectTestDatabase)
afterAll(disconnectTestDatabase)
beforeEach(async () => {
  await clearTestDatabase()
  actor = await User.create({ username: '站点测试', email: 'test-site@example.com', passwordHash: 'test', role: 'super_admin' })
  auth = { Authorization: 'Bearer ' + signAccessToken(actor) }
})

it('初次保存、旧记录升级和不同窗口的相互独立更新', async () => {
  await Setting.collection.insertOne({ key: 'siteDescription', value: '旧简介' })
  const start = (await get('settings').expect(200)).body.data.settingVersions
  expect(start.siteDescription).toBe(0)
  expect(start.accountRecovery).toBeNull()
  const saved = (await patch({ settingVersions: start, siteDescription: '', accountRecovery: { enabled: false } }).expect(200)).body.data
  expect(saved.settingVersions.accountRecovery).toBe(1)
  await patch({ settingVersions: start, siteTitle: '不能被写入', accountRecovery: { enabled: true } }).expect(409)
  expect(await Setting.exists({ key: 'siteTitle' })).toBeNull()
  await patch({ settingVersions: start, brandClickTarget: 'portal' }).expect(200)
  await patch({ settingVersions: saved.settingVersions, accountRecovery: { enabled: true } }).expect(200)
  await patch({ settingVersions: saved.settingVersions, accountRecovery: { enabled: false } }).expect(409)
  await patch({ settingVersions: {}, brandName: '遗漏版本' }).expect(400)
  const profile = (await request(app).get('/api/public/site/profile').expect(200)).body.data
  expect(profile.siteDescription).toBe('')
  expect(profile.brandClickTarget).toBe('portal')
  expect(profile.settingVersions).toBeUndefined()
  expect(profile.monitorThresholds).toBeUndefined()
})

it('两个窗口同时首次写入同一项，只有一个版本生效', async () => {
  await Setting.init()
  const writes = await Promise.all(['首页一', '首页二'].map(siteTitle => patch({ siteTitle, settingVersions: { siteTitle: null } })))
  expect(writes.map(r => r.status).sort()).toEqual([200, 409])
  expect(await Setting.countDocuments({ key: 'siteTitle' })).toBe(1)
})

it('登录文案和门户数量独立于菜单，隐藏栏目不会返回全量文章，访客计数可仅限可读', async () => {
  const initial = (await get('settings').expect(200)).body.data.portalDisplay
  await patch({ portalDisplay: { ...initial, features: Array(5).fill(initial.features[0]) } }).expect(400)
  await patch({ portalDisplay: { ...initial, recommendedLimit: 300 } }).expect(400)
  const display = { ...initial, loginTitle: '', features: [], showAuthStats: false, recentLimit: 0, recommendedLimit: 1, statsScope: 'readable' }
  await patch({ portalDisplay: display }).expect(200)
  for (const slug of ['test-a', 'test-b', 'test-c']) {
    await createArticle({ title: slug, slug, status: 'published', audience: slug === 'test-a' ? 'members' : 'public', isRecommended: true }, actor)
  }
  const profile = await request(app).get('/api/public/site/profile').expect(200)
  expect(profile.body.data.portalDisplay).toEqual(display)
  const { body: { data } } = await request(app).get('/api/public/home').expect(200)
  expect(data.overviewStats.articleCount).toBe(2)
  expect(data.recentArticles).toEqual([])
  expect(data.recommendedArticles).toHaveLength(1)
  expect(data.recommendedArticles[0].slug).not.toBe('test-a')
})

it('启用渠道必须有账号，欢迎可无副标题，启用时要有触发页', async () => {
  await patch({ accountRecovery: { enabled: true, qq: { enabled: true, account: '' } } }).expect(400)
  await patch({ accountRecovery: { enabled: true, email: { enabled: true, address: 'sample@example.com' } } }).expect(200)
  await patch({ accountRecovery: { contactHours: '工作日' } }).expect(200)
  expect((await getSettings()).accountRecovery.email.address).toBe('sample@example.com')
  await patch({ siteEntranceEffect: { enabled: true, triggerPages: [] } }).expect(400)
  await patch({ siteEntranceEffect: { enabled: true, triggerPages: ['home'], subtitle: '' } }).expect(200)
  expect((await getSettings()).siteEntranceEffect.subtitle).toBe('')
})

it('全部先审时普通文字评论也待审，站点关闭后仍禁止新增', async () => {
  const article = await createArticle({ title: '评论审核', slug: 'test-review', status: 'published' }, actor)
  const post = () => request(app).post('/api/comments').set(auth).send({ articleId: article.id, content: '普通文字评论' })
  await patch({ commentReviewMode: 'all' }).expect(200)
  expect((await post().expect(201)).body.data.status).toBe('pending')
  await patch({ commentEnabled: false }).expect(200)
  await post().expect(403)
})

it('管理页和真实上传使用相同上限，业务容量可独立收紧且不能超出预设', async () => {
  const save = data => request(app).patch('/api/admin/media-maintenance/settings').set(auth).send(data)
  await save({ mediaSceneLimits: { 'user-avatar': 6 } }).expect(400)
  await save({ mediaSceneLimits: { unknown: 1 } }).expect(400)
  await save({ mediaAllowedExtensions: ['.png'], mediaMaxFileSizeMB: 2, mediaSceneLimits: { 'weather-gallery-image': 1 } }).expect(200)
  const scenes = (await get('media-maintenance/policies').expect(200)).body.data.scenes
  for (const [id, mb] of [['site-icon', 2], ['weather-gallery-image', 1], ['home-gallery-image', 2]]) {
    const scene = scenes.find(item => item.id === id)
    expect(scene.maxBytes).toBe(mb * 1048576)
    expect(scene.extensions).toEqual(['.png'])
    const result = await request(app).post('/api/resources/upload/' + id).set(auth)
      .attach('file', Buffer.alloc(mb * 1048576 + 1), 'oversized.png').expect(400)
    expect(result.body.code).toBe('RESOURCE_SIZE_LIMIT')
    expect(result.body.message).toContain(mb + 'MB')
  }
  expect(scenes.find(item => item.id === 'user-avatar').maxBytes).toBe(5 * 1048576)
  await save({ mediaSceneLimits: {} }).expect(200)
  expect((await get('media-maintenance/policies')).body.data.scenes.find(item => item.id === 'weather-gallery-image').maxBytes).toBe(2 * 1048576)
})

it('监控策略校验范围、限制编辑人并拒绝旧版本，摘要和明细同时套用新阈值', async () => {
  const url = '/api/admin/monitor/policy'
  const policy = (await get('monitor/overview').expect(200)).body.data.policy
  const data = { revision: policy.revision, thresholds: { ...policy.thresholds, slowRequestMs: 50, disk: 99 } }
  const manager = await User.create({ username: '其他账号', email: 'manager@example.com', passwordHash: 'test', role: 'admin' })
  await request(app).put(url).set('Authorization', 'Bearer ' + signAccessToken(manager)).send(data).expect(403)
  await request(app).put(url).set(auth).send({ ...data, thresholds: { ...data.thresholds, cpu: 101 } }).expect(400)
  await request(app).put(url).set(auth).send(data).expect(200)
  await request(app).put(url).set(auth).send(data).expect(409)
  const overview = (await get('monitor/overview')).body.data
  expect(overview.policy.revision).toBe(1)
  expect(overview.requests.slowRequestThresholdMs).toBe(50)
  expect((await get('settings')).body.data).not.toHaveProperty('monitorThresholds')
  let finish
  requestMetricsMiddleware({ get: () => 'test-only', headers: {} }, { setHeader() {}, on(_, callback) { finish = callback } }, () => {})
  await new Promise(resolve => setTimeout(resolve, 60))
  finish()
  const metrics = getRecentRequestMetrics(50)
  expect(metrics.recentSlowRequests[0].requestId).toBe('test-only')
  expect(metrics.slowRequests).toBeGreaterThan(0)
  expect(getRecentRequestMetrics(60000).recentSlowRequests).toEqual([])
})

it('介绍更新脚本只认完整旧文案，拒绝无备份写入与覆盖自定义文案', async () => {
  await patch({ siteDescription: '一个持续建设的个人技术知识库，记录前端、后端、数据库、项目部署与日常实践。' }).expect(200)
  expect(await refreshLegacySiteDescription()).toEqual({ matched: 1, modified: 0 })
  await expect(refreshLegacySiteDescription(true)).rejects.toThrow('备份')
  await patch({ siteDescription: '自定义描述' }).expect(200)
  expect(await refreshLegacySiteDescription(true)).toEqual({ matched: 0, modified: 0 })
})
