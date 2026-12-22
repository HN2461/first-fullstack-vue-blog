import { pngFixture } from './helpers/resourceFixtures.js'
import request from 'supertest'
import fs from 'node:fs'
import path from 'node:path'
import { USER_ROLES } from '#constants/domain'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { Media } from '#modules/media/models/Media.js'
import { Article } from '#modules/content/models/Article.js'
import { Notification } from '#modules/notification/models/Notification.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { User } from '#modules/user/models/User.js'
import { createArticle, updateArticle } from '#modules/content/services/article.service.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { resolveUploadRoot } from '../src/utils/uploadPath.js'
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase
} from './helpers/testDatabase.js'

async function createAdmin() {
  return User.create({
    username: 'admin',
    email: `ops-admin-${Date.now()}-${Math.random()}@example.com`,
    passwordHash: 'hashed-password',
    role: USER_ROLES.SUPER_ADMIN
  })
}

describe('operations routes', () => {
  let app
  let admin
  let adminToken

  beforeAll(async () => {
    await connectTestDatabase()
  })

  beforeEach(async () => {
    await clearTestDatabase()
    app = createApp()
    admin = await createAdmin()
    adminToken = signAccessToken(admin)
  })

  afterAll(async () => {
    await disconnectTestDatabase()
  })

  it('updates and exposes site settings', async () => {
    await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        siteTitle: '测试博客',
        authorName: '主人',
        siteEntranceEffect: {
          enabled: true,
          effectKey: 'cyber-broadcast',
          titleTemplate: '欢迎 {username} 回到 {siteTitle}',
          subtitle: '今晚的控制台已经准备好',
          duration: 4.5,
          triggerPages: ['home', 'consoleHome']
        }
      })
      .expect(200)

    const response = await request(app)
      .get('/api/public/site/profile')
      .expect(200)

    expect(response.body.data.siteTitle).toBe('测试博客')
    expect(response.body.data.authorName).toBe('主人')
    expect(response.body.data.siteEntranceEffect).toMatchObject({
      enabled: true,
      effectKey: 'cyber-broadcast',
      titleTemplate: '欢迎 {username} 回到 {siteTitle}',
      subtitle: '今晚的控制台已经准备好',
      duration: 4.5,
      triggerPages: ['home', 'consoleHome']
    })
  })

  it('站点资料与上传、回收策略独立保存，旧表单不能覆盖媒体限制', async () => {
    const auth = { Authorization: 'Bearer ' + adminToken }
    const media = { mediaMaxFileSizeMB: 48, mediaThumbnailSize: 512, mediaConcurrency: 1, mediaSessionHours: 12 }
    await request(app).patch('/api/admin/media-maintenance/settings').set(auth).send(media).expect(200)
    await request(app).put('/api/admin/media-maintenance/retention').set(auth).send({ days: 0 }).expect(200)
    const original = await request(app).get('/api/admin/settings').set(auth).expect(200)
    expect(Object.keys(original.body.data).some(key => key.startsWith('media'))).toBe(false)
    const identity = { brandName: '个人知识库', siteTitle: '我的博客', icpRegistration: '', policeRegistration: '' }
    const saved = await request(app).patch('/api/admin/settings').set(auth).send(identity).expect(200)
    expect(saved.body.data).toMatchObject(identity)
    expect(saved.body.data).not.toHaveProperty('mediaTrashPolicy')
    await request(app).patch('/api/admin/settings').set(auth)
      .send({ siteTitle: '旧标题', mediaMaxFileSizeMB: 20 }).expect(400)
    const profile = await request(app).get('/api/public/site/profile').expect(200)
    expect(profile.body.data).toMatchObject(identity)
    expect((await Setting.findOne({ key: 'mediaMaxFileSizeMB' })).value).toBe(48)
    expect((await Setting.findOne({ key: 'mediaThumbnailSize' })).value).toBe(512)
  })

  it('作者只收到已启用的可见评论和点赞通知，过滤本人和重复事件', async () => {
    const auth = { Authorization: 'Bearer ' + adminToken }
    const reader = await User.create({ username: '读者甲', email: 'notify-reader@example.com', passwordHash: 'test' })
    const from = { Authorization: 'Bearer ' + signAccessToken(reader) }
    const article = await createArticle({ title: '互动通知', slug: 'notification-test', status: 'published' }, admin)
    const notify = data => request(app).put('/api/profile/notifications').set(auth).send(data).expect(200)
    const comment = (content, who = from) => request(app).post('/api/comments').set(who)
      .send({ articleId: article.id, content }).expect(201)
    const count = () => Notification.countDocuments({ recipient: admin._id, type: 'system' })
    const like = '/api/articles/' + article.id + '/like'
    await comment('自己的评论', auth)
    await request(app).post(like).set(from).expect(200)
    expect(await count()).toBe(0)
    const pending = await comment('请参考 https://example.org/')
    expect(await count()).toBe(0)
    const review = '/api/admin/comments/' + pending.body.data.id
    await request(app).post(review + '/approve').set(auth).expect(200)
    await request(app).post(review + '/hide').set(auth).expect(200)
    await request(app).post(review + '/approve').set(auth).expect(200)
    expect(await count()).toBe(1)
    await notify({ comment: false, like: true })
    await comment('已关闭评论提醒')
    await request(app).delete(like).set(from).expect(200)
    await request(app).post(like).set(from).expect(200)
    await request(app).delete(like).set(from).expect(200)
    await request(app).post(like).set(from).expect(200)
    expect(await count()).toBe(2)
    expect(await Notification.countDocuments({ recipient: reader._id })).toBe(0)
    const disabled = await notify({ site: false, comment: true })
    expect(disabled.body.data.like).toBe(true)
    await comment('已关闭互动总开关')
    expect(await count()).toBe(2)
    await notify({ site: true })
    await comment('新公开评论')
    expect(await count()).toBe(3)
  })

  it('rejects unsupported site entrance effect settings', async () => {
    const response = await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        siteEntranceEffect: {
          enabled: true,
          effectKey: 'random-balls',
          titleTemplate: '欢迎进入',
          duration: 4,
          triggerPages: ['consoleHome']
        }
      })
      .expect(400)

    expect(response.body.code).toBe('VALIDATION_ERROR')
  })

  it('blocks non-super-admin accounts from reading or updating system settings', async () => {
    const manager = await User.create({
      username: 'manager',
      email: `manager-${Date.now()}@example.com`,
      passwordHash: 'hashed-password',
      role: USER_ROLES.ADMIN
    })
    const managerToken = signAccessToken(manager)

    const readResponse = await request(app)
      .get('/api/admin/settings')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(403)

    expect(readResponse.body.code).toBe('SUPER_ADMIN_REQUIRED')

    const writeResponse = await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        siteTitle: '不会生效'
      })
      .expect(403)

    expect(writeResponse.body.code).toBe('SUPER_ADMIN_REQUIRED')

    const dashboardContextResponse = await request(app)
      .get('/api/admin/dashboard/context')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200)

    expect(dashboardContextResponse.body.data).toMatchObject({
      siteTitle: expect.any(String),
      authorName: expect.any(String),
      systemVersion: expect.any(String)
    })
    const releaseInfo = dashboardContextResponse.body.data.releaseInfo
    expect(Object.keys(releaseInfo).sort()).toEqual(['lastSuccessfulReleaseAt', 'releaseId', 'target'])
    expect(releaseInfo.lastSuccessfulReleaseAt === null || typeof releaseInfo.lastSuccessfulReleaseAt === 'string').toBe(true)
    expect([null, 'full', 'backend', 'frontend']).toContain(releaseInfo.target)
    expect(releaseInfo.releaseId === null || typeof releaseInfo.releaseId === 'string').toBe(true)
    expect(dashboardContextResponse.body.data).not.toHaveProperty('accountRecovery')
  })

  it('blocks new comments when comment setting is disabled', async () => {
    const article = await createArticle({
      title: '关闭评论文章',
      slug: 'comment-disabled-post',
      status: 'published'
    }, admin)

    await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ commentEnabled: false })
      .expect(200)

    const response = await request(app)
      .post('/api/comments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        articleId: article.id,
        content: '这里不应该写入评论'
      })
      .expect(403)

    expect(response.body.code).toBe('COMMENTS_DISABLED')
  })

  it('keeps profile fields aligned between profile page and admin users', async () => {
    const profileResponse = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: '资料管理员',
        bio: '长期维护知识库',
        website: 'https://example.com',
        location: '深圳',
        consoleTabsEnabled: true
      })
      .expect(200)

    expect(profileResponse.body.data).toMatchObject({
      username: '资料管理员',
      bio: '长期维护知识库',
      website: 'https://example.com',
      location: '深圳',
      consoleTabsEnabled: true
    })

    const notificationResponse = await request(app)
      .put('/api/profile/notifications')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: false,
        site: true,
        comment: false,
        like: true
      })
      .expect(200)

    expect(notificationResponse.body.data).toEqual({
      email: false,
      site: true,
      comment: false,
      like: true
    })

    const usersResponse = await request(app)
      .get('/api/admin/users')
      .query({ keyword: '深圳' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(usersResponse.body.data.items[0]).toMatchObject({
      id: admin._id.toString(),
      username: '资料管理员',
      bio: '长期维护知识库',
      website: 'https://example.com',
      location: '深圳',
      notificationSettings: {
        email: false,
        site: true,
        comment: false,
        like: true
      }
    })

    const exactUserResponse = await request(app)
      .get('/api/admin/users')
      .query({ userId: admin._id.toString(), keyword: admin.username })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(exactUserResponse.body.data.items.map((item) => item.id)).toEqual([admin._id.toString()])

    const recordsResponse = await request(app)
      .get('/api/profile/login-records')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(recordsResponse.body.data).toEqual({
      items: [],
      total: 0,
      source: 'pending_integration'
    })
  })

  it('lets admins set backend-only remarks for ordinary users', async () => {
    const user = await User.create({
      username: 'ordinary-reader',
      email: 'ordinary-reader@example.com',
      passwordHash: 'hashed-password',
      role: USER_ROLES.USER
    })

    const remarkResponse = await request(app)
      .patch(`/api/admin/users/${user._id}/remark`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ remarkName: '同事测试账号' })
      .expect(200)

    expect(remarkResponse.body.data).toMatchObject({
      id: user._id.toString(),
      remarkName: '同事测试账号'
    })

    const usersResponse = await request(app)
      .get('/api/admin/users')
      .query({ keyword: '同事' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(usersResponse.body.data.total).toBe(1)
    expect(usersResponse.body.data.items[0]).toMatchObject({
      email: 'ordinary-reader@example.com',
      remarkName: '同事测试账号'
    })
  })

  it('creates admin announcements and lists active public announcements', async () => {
    await request(app)
      .post('/api/admin/announcements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: '系统公告',
        content: '博客系统上线'
      })
      .expect(201)

    const response = await request(app)
      .get('/api/public/announcements')
      .expect(200)

    expect(response.body.data.items).toHaveLength(1)
    expect(response.body.data.items[0].title).toBe('系统公告')
  })

  it('returns basic admin stats', async () => {
    const recentArticle = await createArticle({
      title: '统计文章',
      slug: 'stats-post',
      status: 'published'
    }, admin)

    const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
    await Article.create({
      title: '旧统计文章',
      slug: 'old-stats-post',
      status: 'published',
      publishedAt: oldDate,
      createdAt: oldDate,
      createdBy: admin._id,
      updatedBy: admin._id
    })
    await Article.collection.updateOne(
      { _id: recentArticle.id },
      { $set: { createdAt: new Date(), publishedAt: new Date() } }
    )

    const response = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(response.body.data.articleCount).toBe(2)
    expect(response.body.data.publishedCount).toBe(2)
    expect(response.body.data.userCount).toBe(1)
    expect(response.body.data.articleCreatedLast7Days).toBe(1)
    expect(response.body.data.articlePublishedLast7Days).toBe(1)
    expect(response.body.data.userCreatedLast7Days).toBe(1)
    expect(response.body.data).not.toHaveProperty('articleTrend')
  })

  it('returns monitor overview for admin users', async () => {
    await request(app)
      .get('/api/health')
      .expect(200)

    const response = await request(app)
      .get('/api/admin/monitor/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(response.body.data.system).toMatchObject({
      environment: expect.any(String),
      platform: expect.any(String),
      nodeVersion: expect.any(String),
      serviceVersion: expect.any(String)
    })
    expect(response.body.data.service.api.status).toBe('up')
    expect(response.body.data.service.database.readyState).toBe(1)
    expect(response.body.data.requests.totalRequests).toBeGreaterThanOrEqual(1)
    expect(Array.isArray(response.body.data.alerts)).toBe(true)
  })

  it('uploads media metadata', async () => {
    const response = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('hello'), {
        filename: 'hello.txt',
        contentType: 'text/plain'
      })
      .expect(201)

    expect(response.body.data.originalName).toBe('hello.txt')
    expect(response.body.data.kind).toBe('attachment')
  })

  it('reports media references and delete risks for article assets', async () => {
    const uploadResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', pngFixture, {
        filename: 'article-image.png',
        contentType: 'image/png'
      })
      .expect(201)

    // 物理文件断言读取服务端记录，客户端响应只包含安全的资源身份。
    expect(uploadResponse.body.data).not.toHaveProperty('storagePath')
    const media = await Media.findById(uploadResponse.body.data.id)
    const unrelatedMedia = await Media.create({
      filename: 'unrelated-image.png',
      originalName: 'unrelated-image.png',
      mimeType: 'image/png',
      size: 24,
      url: '/uploads/2026/10/unrelated-image.png',
      storagePath: '/uploads/2026/10/unrelated-image.png',
      kind: 'image',
      category: '默认素材',
      fileClass: 'image',
      uploader: admin._id
    })
    await createArticle({
      title: '引用媒体文章',
      slug: 'media-reference-post',
      contentMarkdown: `正文图片：![示例](${media.url})`,
      cover: media.url,
      resources: [{
        mediaId: media.id,
        name: media.originalName,
        url: media.url,
        kind: 'image',
        fileSize: media.size,
        mimeType: media.mimeType
      }],
      status: 'published'
    }, admin)
    const setting = await Setting.create({
      key: 'accountRecovery',
      group: 'system',
      value: { qq: { qrCode: { url: media.url } } }
    })
    admin.avatar = media.url
    await admin.save()

    const listResponse = await request(app)
      .get('/api/admin/media')
      .query({ usageStatus: 'referenced' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(listResponse.body.data.items[0].usage).toMatchObject({
      usageStatus: 'referenced',
      referenceCount: 5
    })

    const fullListResponse = await request(app)
      .get('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    const usageById = new Map(fullListResponse.body.data.items.map((item) => [item.id, item.usage]))
    expect(usageById.get(media.id)).toMatchObject({ usageStatus: 'referenced', referenceCount: 5 })
    expect(usageById.get(unrelatedMedia._id.toString())).toMatchObject({ usageStatus: 'unreferenced', referenceCount: 0 })

    const referencesResponse = await request(app)
      .get(`/api/admin/media/${media.id}/references`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(referencesResponse.body.data.references.map((item) => item.type)).toEqual(
      expect.arrayContaining(['articleContent', 'articleCover', 'articleResource', 'setting', 'userAvatar'])
    )
    const articleContentReference = referencesResponse.body.data.references.find((item) => item.type === 'articleContent')
    expect(articleContentReference.routePath).toMatch(/^\/console\/manage\/articles\/[a-f\d]{24}\/read$/i)
    expect(referencesResponse.body.data.references.find((item) => item.type === 'setting')).toMatchObject({
      ownerId: setting._id.toString(),
      routePath: '/console/manage/settings',
      routeQuery: { section: 'recovery', settingKey: 'accountRecovery' }
    })
    expect(referencesResponse.body.data.references.find((item) => item.type === 'userAvatar')).toMatchObject({
      ownerId: admin._id.toString(),
      routePath: '/console/manage/users',
      routeQuery: { userId: admin._id.toString(), keyword: admin.username }
    })

    const riskResponse = await request(app)
      .get('/api/admin/media/delete-risk')
      .query({ ids: media.id })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(riskResponse.body.data.referencedCount).toBe(1)
    expect(riskResponse.body.data.items[0].referenceCount).toBe(5)
  })

  it('blocks media deletion while referenced and rechecks references in the trash', async () => {
    const uploadResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', pngFixture, {
        filename: `${Date.now()}-avatar-guard.png`,
        contentType: 'image/png'
      })
      .expect(201)
    expect(uploadResponse.body.data).not.toHaveProperty('storagePath')
    const media = await Media.findById(uploadResponse.body.data.id)

    await User.findByIdAndUpdate(admin._id, { $set: { avatar: media.url } })

    const softDeleteResponse = await request(app)
      .delete(`/api/admin/media/${media.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409)
    expect(softDeleteResponse.body.code).toBe('MEDIA_REFERENCED')
    expect((await Media.findById(media.id)).deletedAt).toBeNull()

    await User.findByIdAndUpdate(admin._id, { $set: { avatar: '' } })
    await request(app)
      .delete(`/api/admin/media/${media.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    await User.findByIdAndUpdate(admin._id, { $set: { avatar: media.url } })

    const permanentResponse = await request(app)
      .delete(`/api/admin/media/${media.id}/permanent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409)
    expect(permanentResponse.body.code).toBe('MEDIA_REFERENCED')
    expect(await Media.findById(media.id)).toBeTruthy()
    expect(fs.existsSync(media.storagePath)).toBe(true)

    const emptyTrashResponse = await request(app)
      .delete('/api/admin/media/trash/empty')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409)
    expect(emptyTrashResponse.body.code).toBe('MEDIA_REFERENCED')
    expect(await Media.findById(media.id)).toBeTruthy()

    await User.findByIdAndUpdate(admin._id, { $set: { avatar: '' } })
    await request(app)
      .delete(`/api/admin/media/${media.id}/permanent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(await Media.findById(media.id)).toBeNull()
  })

  it('promotes saved editor images and keeps article bindings aligned with current content', async () => {
    const first = await Media.create({
      filename: 'first-content.png',
      originalName: 'first-content.png',
      mimeType: 'image/png',
      size: 10,
      url: '/uploads/2026/08/first-content.png',
      storagePath: '/uploads/2026/08/first-content.png',
      kind: 'image',
      category: '文章正文临时图片',
      fileClass: 'image',
      uploader: admin._id
    })
    const second = await Media.create({
      filename: 'second-content.png',
      originalName: 'second-content.png',
      mimeType: 'image/png',
      size: 10,
      url: '/uploads/2026/08/second-content.png',
      storagePath: '/uploads/2026/08/second-content.png',
      kind: 'image',
      category: '文章正文临时图片',
      fileClass: 'image',
      uploader: admin._id
    })

    const article = await createArticle({
      title: '正文图片绑定测试',
      slug: 'article-content-media-binding',
      contentMarkdown: `![第一张](${first.url})`,
      status: 'draft'
    }, admin)
    const storedFirst = await Media.findById(first._id)
    const untouchedSecond = await Media.findById(second._id)

    expect(storedFirst).toMatchObject({
      category: '文章正文图片'
    })
    expect(storedFirst.categoryId).toBeTruthy()
    expect(storedFirst.article.toString()).toBe(article.id)
    expect(untouchedSecond.category).toBe('文章正文临时图片')
    expect(untouchedSecond.article).toBeNull()

    await updateArticle(article.id, {
      title: article.title,
      summary: '',
      contentMarkdown: `<img src="${second.url}" alt="第二张">`,
      category: null,
      tags: [],
      cover: '',
      resources: [],
      isRecommended: false
    }, admin)
    const releasedFirst = await Media.findById(first._id)
    const storedSecond = await Media.findById(second._id)

    expect(releasedFirst.category).toBe('文章正文图片')
    expect(releasedFirst.article).toBeNull()
    expect(storedSecond.category).toBe('文章正文图片')
    expect(storedSecond.article.toString()).toBe(article.id)
  })

  it('scans and registers uploaded files that are missing media records', async () => {
    const uploadRoot = resolveUploadRoot()
    const uniqueName = `${Date.now()}-${Math.random().toString(16).slice(2)}-untracked.png`
    const relativePath = `inventory-test/${uniqueName}`
    const targetPath = path.join(uploadRoot, relativePath)
    fs.mkdirSync(path.dirname(targetPath), { recursive: true })
    fs.writeFileSync(targetPath, Buffer.from('untracked-image'))

    const scanResponse = await request(app)
      .get('/api/admin/media/unregistered')
      .query({ keyword: uniqueName, pageSize: 10 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(scanResponse.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          relativePath: relativePath.replace(/\\/g, '/'),
          kind: 'image',
          registered: false
        })
      ])
    )

    const registerResponse = await request(app)
      .post('/api/admin/media/register-untracked')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ relativePath }],
        category: '历史未登记资源'
      })
      .expect(201)

    expect(registerResponse.body.data).toMatchObject({
      createdCount: 1,
      skippedCount: 0
    })
    expect(registerResponse.body.data.items[0]).toMatchObject({
      url: `/uploads/${relativePath.replace(/\\/g, '/')}`,
      category: '历史未登记资源',
      fileClass: 'image'
    })

    const afterRegisterResponse = await request(app)
      .get('/api/admin/media/unregistered')
      .query({ keyword: uniqueName, pageSize: 10 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(afterRegisterResponse.body.data.items).toHaveLength(0)
    fs.rmSync(targetPath, { force: true })
  })

  it('clears only suspected test files from unregistered uploads', async () => {
    const uploadRoot = resolveUploadRoot()
    const testRelativePath = `2026/06/${Date.now()}-hello.txt`
    const normalRelativePath = `manual/${Date.now()}-important-note.txt`
    const testPath = path.join(uploadRoot, testRelativePath)
    const normalPath = path.join(uploadRoot, normalRelativePath)
    fs.mkdirSync(path.dirname(testPath), { recursive: true })
    fs.mkdirSync(path.dirname(normalPath), { recursive: true })
    fs.writeFileSync(testPath, Buffer.from('hello'))
    fs.writeFileSync(normalPath, Buffer.from('keep me'))

    const scanResponse = await request(app)
      .get('/api/admin/media/unregistered')
      .query({ suspectOnly: true, pageSize: 20 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(scanResponse.body.data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          relativePath: testRelativePath.replace(/\\/g, '/'),
          suspectedTest: true
        })
      ])
    )
    expect(scanResponse.body.data.items).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          relativePath: normalRelativePath.replace(/\\/g, '/')
        })
      ])
    )

    const clearResponse = await request(app)
      .delete('/api/admin/media/unregistered/suspected-tests')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(clearResponse.body.data.deletedCount).toBeGreaterThanOrEqual(1)
    expect(fs.existsSync(testPath)).toBe(false)
    expect(fs.existsSync(normalPath)).toBe(true)
    fs.rmSync(normalPath, { force: true })
  })

  it('renames media display name while keeping stored file path stable', async () => {
    const uploadResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('rename me'), {
        filename: 'untitled.txt',
        contentType: 'text/plain'
      })
      .expect(201)

    expect(uploadResponse.body.data).not.toHaveProperty('storagePath')
    const media = await Media.findById(uploadResponse.body.data.id)
    const renameResponse = await request(app)
      .patch(`/api/admin/media/${media.id}/name`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ originalName: '课程资料' })
      .expect(200)

    expect(renameResponse.body.data.originalName).toBe('课程资料.txt')
    expect(renameResponse.body.data).not.toHaveProperty('storagePath')

    const stored = await Media.findById(media.id)
    expect(stored.originalName).toBe('课程资料.txt')
    expect(stored.storagePath).toBe(media.storagePath)
    expect(fs.existsSync(media.storagePath)).toBe(true)
  })

  it('enforces configurable media upload limits', async () => {
    await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        mediaMaxFilesPerUpload: 1,
        mediaMaxFileSizeMB: 1
      })
      .expect(200)

    const countResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('first'), {
        filename: 'first.txt',
        contentType: 'text/plain'
      })
      .attach('files', Buffer.from('second'), {
        filename: 'second.txt',
        contentType: 'text/plain'
      })
      .expect(400)

    expect(countResponse.body.code).toBe('MEDIA_UPLOAD_COUNT_LIMIT')

    const sizeResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.alloc(1024 * 1024 + 1), {
        filename: 'large.bin',
        contentType: 'application/octet-stream'
      })
      .expect(400)

    expect(sizeResponse.body.code).toBe('MEDIA_UPLOAD_SIZE_LIMIT')
  })

  it('uses recycle bin lifecycle for media files', async () => {
    const uploadResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('recyclable file'), {
        filename: 'recycle.txt',
        contentType: 'text/plain'
      })
      .expect(201)

    expect(uploadResponse.body.data).not.toHaveProperty('storagePath')
    const media = await Media.findById(uploadResponse.body.data.id)
    expect(fs.existsSync(media.storagePath)).toBe(true)

    const softDeleteResponse = await request(app)
      .delete(`/api/admin/media/${media.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(softDeleteResponse.body.data).toMatchObject({
      id: media.id,
      deleted: true,
      mode: 'soft'
    })
    expect(fs.existsSync(media.storagePath)).toBe(true)
    expect(await Media.findById(media.id)).toBeTruthy()

    const activeResponse = await request(app)
      .get('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(activeResponse.body.data.total).toBe(0)

    const trashResponse = await request(app)
      .get('/api/admin/media/trash')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(trashResponse.body.data.total).toBe(1)
    expect(trashResponse.body.data.items[0].deletedAt).toBeTruthy()

    const restoreResponse = await request(app)
      .post(`/api/admin/media/${media.id}/restore`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(restoreResponse.body.data.deletedAt).toBeNull()

    await request(app)
      .delete(`/api/admin/media/${media.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    const permanentDeleteResponse = await request(app)
      .delete(`/api/admin/media/${media.id}/permanent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(permanentDeleteResponse.body.data).toMatchObject({
      id: media.id,
      deleted: true,
      mode: 'permanent',
      fileRemoved: true
    })
    expect(fs.existsSync(media.storagePath)).toBe(false)
    expect(await Media.findById(media.id)).toBeNull()
  })

  it('permanently deletes trash media even when legacy storagePath is invalid', async () => {
    const uploadResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('legacy path file'), {
        filename: 'legacy-delete.txt',
        contentType: 'text/plain'
      })
      .expect(201)

    expect(uploadResponse.body.data).not.toHaveProperty('storagePath')
    const media = await Media.findById(uploadResponse.body.data.id)
    expect(fs.existsSync(media.storagePath)).toBe(true)

    await Media.findByIdAndUpdate(media.id, {
      deletedAt: new Date(),
      storagePath: 'C:/Users/HN246/Desktop/legacy/backend/uploads/2026/06/legacy-delete.txt'
    })

    const permanentDeleteResponse = await request(app)
      .delete(`/api/admin/media/${media.id}/permanent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(permanentDeleteResponse.body.data).toMatchObject({
      id: media.id,
      deleted: true,
      mode: 'permanent',
      fileRemoved: true
    })
    expect(fs.existsSync(media.storagePath)).toBe(false)
    expect(await Media.findById(media.id)).toBeNull()
  })
})
