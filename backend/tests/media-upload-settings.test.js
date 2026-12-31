import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { USER_ROLES } from '#constants/domain'
import { createApp } from '../src/app.js'
import { User } from '#modules/user/models/User.js'
import { Media } from '#modules/media/models/Media.js'
import { signAccessToken } from '../src/utils/jwt.js'
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase
} from './helpers/testDatabase.js'

async function createAdmin() {
  return User.create({
    username: 'media-admin',
    email: `media-admin-${Date.now()}-${Math.random()}@example.com`,
    passwordHash: 'hashed-password',
    role: USER_ROLES.SUPER_ADMIN
  })
}

describe('media upload settings', () => {
  let app
  let adminToken

  beforeAll(async () => {
    await connectTestDatabase()
  })

  beforeEach(async () => {
    await clearTestDatabase()
    app = createApp()
    const admin = await createAdmin()
    adminToken = signAccessToken(admin)
  })

  afterAll(async () => {
    await disconnectTestDatabase()
  })

  it('persists allowed extensions and rejects disabled media extensions', async () => {
    const settingsResponse = await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        mediaMaxFilesPerUpload: 10,
        mediaMaxFileSizeMB: 200,
        mediaAllowedExtensions: ['.zip']
      })
      .expect(200)

    expect(settingsResponse.body.data.mediaAllowedExtensions).toEqual(['.zip'])

    const blockedResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('installer payload'), {
        filename: 'tool.exe',
        contentType: 'application/octet-stream'
      })
      .expect(400)

    expect(blockedResponse.body.code).toBe('MEDIA_UPLOAD_EXTENSION_NOT_ALLOWED')
    expect(await Media.countDocuments()).toBe(0)

    const uploadResponse = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('zip payload'), {
        filename: 'tool.zip',
        contentType: 'application/zip'
      })
      .expect(201)

    expect(uploadResponse.body.data.fileClass).toBe('archive')
    expect(await Media.countDocuments()).toBe(1)
  })

  it.each([
    ['letter.eml', 'message/rfc822', 'Subject: test\r\n\r\nHello'],
    ['report.xls', 'application/vnd.ms-excel', '<table><tr><td>工号</td></tr></table>'],
    ['report.ods', 'application/vnd.oasis.opendocument.spreadsheet', 'spreadsheet'],
    ['report.tsv', 'text/tab-separated-values', 'ID\tName']
  ])('按文档登记 %s，原件下载不改变文件内容', async (filename, mimeType, body) => {
    const bytes = Buffer.from(body)
    const { body: { data } } = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', bytes, { filename, contentType: 'application/octet-stream' })
      .expect(201)

    expect(data).toMatchObject({ fileClass: 'document', originalName: filename, mimeType })
    const response = await request(app)
      .get(data.url)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(response.headers['content-disposition']).toContain('attachment')
    expect(response.body).toEqual(bytes)
  })

  it('管理员设置的扩展名限制对新增邮件格式同样生效', async () => {
    await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mediaAllowedExtensions: ['.xls', '.ods', '.tab'] })
      .expect(200)
    const response = await request(app)
      .post('/api/admin/media')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', Buffer.from('Subject: test'), 'letter.eml')
      .expect(400)
    expect(response.body.code).toBe('MEDIA_UPLOAD_EXTENSION_NOT_ALLOWED')
  })

  it('accepts the 1GB media limit and rejects values above the absolute limit', async () => {
    const accepted = await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mediaMaxFileSizeMB: 1024 })
      .expect(200)

    expect(accepted.body.data.mediaMaxFileSizeMB).toBe(1024)

    const rejected = await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mediaMaxFileSizeMB: 1025 })
      .expect(400)

    expect(rejected.body.message).toContain('1024MB')
  })
})
