import { USER_ROLES } from '#constants/domain'
import { ManagementOperation } from '#modules/operations/services/operationHistory.service.js'
import { getRecentRequestMetrics } from '../src/middlewares/requestMetrics.js'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { User } from '#modules/user/models/User.js'
import { Role } from '#modules/rbac/models/Role.js'
import { Menu } from '#modules/rbac/models/Menu.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { Category } from '#modules/content/models/Category.js'
import { Tag } from '#modules/content/models/Tag.js'
import { Article } from '#modules/content/models/Article.js'
import { createArticle, deleteArticle, restoreArticle, updateArticleStatus, listArticles } from '#modules/content/services/article.service.js'
import { getArticleEditor, saveArticleEdit } from '#modules/content/services/articleRevision.service.js'
import { batchUpdateArticleMeta } from '#modules/content/services/articleBatch.service.js'
import { createEmployment, createWorkLog, createWorkReport, refreshWorkReportSources, updateWorkReport } from '#modules/workJournal/services/workJournal.service.js'
import { createResume, updateResume } from '#modules/resume/services/resume.service.js'
import { getPublicStats, getPublicHomeData } from '#modules/public/services/public.service.js'
import { createMemo } from '#modules/memo/services/memo.service.js'
import { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

let user
let auth
const app = createApp()
beforeAll(connectTestDatabase)
afterAll(disconnectTestDatabase)
beforeEach(async () => {
  await clearTestDatabase()
  await ensureRbacSeed()
  user = await User.create({ username: '测试甲', email: 'test-a@example.org', passwordHash: 'hashed' })
  auth = { Authorization: 'Bearer ' + signAccessToken(user) }
})

it('个人工作台按本人和实时权限读取，偏好与后台独立，未授权不能查询', async () => {
  const base = '/api/personal/workbench'
  const other = await User.create({ username: '测试乙', email: 'test-b@example.org', passwordHash: 'hashed' })
  await createMemo({ title: '隔离记录', content: '仅限本人' }, other._id)
  await createMemo({ title: '个人记录', content: '测试内容' }, user._id)
  await request(app).get(base).expect(401)
  await request(app).post('/api/personal/today').set(auth).send({ title: '测试待办' }).expect(201)
  const data = (await request(app).get(base).set(auth).expect(200)).body.data
  expect(data.failed).toEqual([])
  expect(data.data.todos.count).toBe(1)
  expect(data.data.memos.map(row => row.title)).toEqual(['个人记录'])
  expect(data.data.memos[0]).not.toHaveProperty('content')
  await request(app).put(base).set(auth).send({ order: [], hidden: [], quick: ['/console/manage/roles'] }).expect(409)
  await request(app).put(base).set(auth).send({ order: ['reading'], hidden: ['memos'], quick: [] }).expect(200)
  const changed = (await request(app).get(base).set(auth).expect(200)).body.data
  expect(changed.layout.order[0]).toBe('reading')
  expect(changed.layout.quick).toEqual([])
  expect(changed.data.memos).toBeUndefined()
  expect((await request(app).get('/api/personal/find?q=隔离').set(auth).expect(200)).body.data).toEqual([])
  const role = await Role.findOne({ code: 'visitor' })
  role.menuIds = [(await Menu.findOne({ code: 'knowledge.workbench' }))._id]
  await role.save()
  const limited = (await request(app).get(base).set(auth).expect(200)).body.data
  expect(limited.data.todos).toBeUndefined()
  expect(limited.data.memoCount).toBeUndefined()
  await request(app).post('/api/personal/today').set(auth).send({ title: '不应创建' }).expect(403)
  role.menuIds = []
  await role.save()
  await request(app).get(base).set(auth).expect(403)
})

it('批量发布合并工作稿和本次元数据，计数覆盖回收和恢复', async () => {
  const category = await Category.create({ name: '开发', slug: 'dev' })
  const tag = await Tag.create({ name: '前端', slug: 'front' })
  const article = await createArticle({ title: '测试', status: 'published', summary: '摘要', contentMarkdown: '发布稿',
    tags: [tag.id], category: category.id }, user)
  expect((await Tag.findById(tag.id)).articleCount).toBe(1)
  await updateArticleStatus(article.id, 'archived', user)
  const editor = await getArticleEditor(article.id)
  await saveArticleEdit(article.id, editor.token, { ...editor.working, contentMarkdown: '工作稿' }, user)
  expect((await listArticles({ quality: 'revision' })).total).toBe(1)
  const result = await batchUpdateArticleMeta([article.id], {
    status: { enabled: true, value: 'published' }, cover: { enabled: true, mode: 'overwrite', value: '/cover.png' }
  }, user)
  expect(result.publishedCount).toBe(1)
  expect(await getArticleEditor(article.id)).toMatchObject({ publishedRevision: 2, baseChanged: false,
    published: { contentMarkdown: '工作稿', cover: '/cover.png' } })
  expect((await listArticles({ category: category.id, quality: 'category' })).total).toBe(0)
  expect((await listArticles({ quality: 'resources' })).total).toBe(0)
  expect((await listArticles({ quality: 'links' })).total).toBe(0)
  await deleteArticle(article.id, user)
  expect((await Tag.findById(tag.id)).articleCount).toBe(0)
  await restoreArticle(article.id, user)
  expect((await Tag.findById(tag.id)).articleCount).toBe(1)
  for (const reader of [null, user._id]) {
    const full = await getPublicHomeData(reader)
    const compact = await getPublicHomeData(reader, true)
    expect(await getPublicStats(reader)).toEqual(full.overviewStats)
    expect(compact).toMatchObject({ stats: full.stats, overviewStats: full.overviewStats })
    expect(compact).not.toHaveProperty('tags')
    expect(compact).not.toHaveProperty('categories')
  }
  expect(await Article.countDocuments()).toBe(1)
})

it.each(['week', 'month'])('%s 手动补充空值与重复刷新保持幂等，旧窗口修改被拒绝', async period => {
  const id = user._id
  const job = await createEmployment(id, { company: '示例公司', position: '测试', startedOn: '2026-01-01' })
  await createWorkLog(id, { employmentId: job.id, workDate: '2026-06-02', title: '日报' })
  const report = await createWorkReport(id, { employmentId: job.id, date: '2026-06-02', period })
  const first = await refreshWorkReportSources(report.id, id)
  expect(first.contentMarkdown).toBe(report.contentMarkdown)
  const next = await refreshWorkReportSources(report.id, id, {
    version: first.version, title: '本期进展', contentMarkdown: first.contentMarkdown + '\n\n补充输入'
  })
  expect(next.title).toBe('本期进展')
  expect((await refreshWorkReportSources(report.id, id)).contentMarkdown).toBe(first.contentMarkdown + '\n\n补充输入')
  await expect(updateWorkReport(report.id, id, { version: first.version, title: '旧窗口' })).rejects.toMatchObject({ statusCode: 409 })
})

it('简历版本过期不能覆盖新内容', async () => {
  const item = await createResume(user._id, { title: '原始' })
  await updateResume(item.id, user._id, { title: '新版', version: item.version })
  await expect(updateResume(item.id, user._id, { title: '旧版', version: item.version })).rejects.toMatchObject({ statusCode: 409 })
})

it('管理操作只记录必要字段，普通账号不可查询，指标按模板聚合', async () => {
  const admin = await User.create({ username: '测试管理员', email: 'test-admin@example.org', role: USER_ROLES.SUPER_ADMIN, passwordHash: 'hashed' })
  const headers = { Authorization: 'Bearer ' + signAccessToken(admin) }
  await request(app).post('/api/admin/tags').set(headers).send({ name: '回归标签', slug: 'quality-tag' }).expect(201)
  const tag = await Tag.findOne({ slug: 'quality-tag' })
  await request(app).patch('/api/admin/tags/' + tag.id + '?filter=private-test').set(headers).send({ name: '修改标签' }).expect(200)
  await request(app).get('/api/admin/monitor/operations').set(auth).expect(403)
  expect(await ManagementOperation.countDocuments()).toBe(2)
  const { items } = (await request(app).get('/api/admin/monitor/operations').set(headers).expect(200)).body.data
  expect(items[0]).toMatchObject({ action: '修改', fields: ['name'], target: tag.id })
  expect(JSON.stringify(items)).not.toContain('修改标签')
  const paths = getRecentRequestMetrics().endpoints.map(row => row.path)
  expect(paths).toContain('PATCH /api/admin/tags/:id')
  expect(paths.join(',')).not.toContain('private-test')
})
