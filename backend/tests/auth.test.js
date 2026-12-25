import request from 'supertest'
import crypto from 'node:crypto'
import { USER_ROLES, USER_STATUS } from '#constants/domain'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import {
  loginUser,
  registerUser
} from '#modules/auth/services/auth.service.js'
import { User } from '#modules/user/models/User.js'
import { Menu } from '#modules/rbac/models/Menu.js'
import { PermissionRequest } from '#modules/rbac/models/PermissionRequest.js'
import { Role } from '#modules/rbac/models/Role.js'
import { ensureRbacSeed } from '#modules/rbac/services/rbac.service.js'
import { Setting } from '#modules/settings/models/Setting.js'
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase
} from './helpers/testDatabase.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { getBusinessDate } from '../src/utils/businessDate.js'
import { isBirthdayOnDate } from '#modules/user/utils/birthday.js'

function encryptCredential(challenge, purpose, payload) {
  const encrypted = crypto.publicEncrypt(
    {
      key: challenge.publicKey,
      oaepHash: 'sha256',
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING
    },
    Buffer.from(JSON.stringify({
      purpose,
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      ...payload
    }), 'utf8')
  )

  return {
    challengeId: challenge.challengeId,
    payload: encrypted.toString('base64')
  }
}

describe('auth service', () => {
  beforeAll(async () => {
    await connectTestDatabase()
  })

  beforeEach(async () => {
    await clearTestDatabase()
  })

  afterAll(async () => {
    await disconnectTestDatabase()
  })

  it('registers a user with a hashed password and safe profile', async () => {
    const result = await registerUser({
      username: '主人',
      email: 'owner@example.com',
      password: 'password123'
    })

    expect(result.token).toEqual(expect.any(String))
    expect(result.user).toMatchObject({
      username: '主人',
      email: 'owner@example.com',
      role: USER_ROLES.USER,
      status: USER_STATUS.ACTIVE,
      gender: 'unknown',
      themePreference: 'default'
    })
    expect(result.user.passwordHash).toBeUndefined()
  })

  it('persists an explicitly selected registration gender', async () => {
    const result = await registerUser({
      username: 'female-reader',
      email: 'female-reader@example.com',
      password: 'password123',
      gender: 'female'
    })

    expect(result.user.gender).toBe('female')
    expect((await User.findOne({ email: 'female-reader@example.com' })).gender).toBe('female')
  })

  it('rejects duplicated email registration', async () => {
    await registerUser({
      username: 'first',
      email: 'same@example.com',
      password: 'password123'
    })

    await expect(registerUser({
      username: 'second',
      email: 'same@example.com',
      password: 'password456'
    })).rejects.toMatchObject({
      statusCode: 409,
      code: 'EMAIL_EXISTS'
    })
  })

  it('logs in an active user with correct credentials', async () => {
    await registerUser({
      username: 'reader',
      email: 'reader@example.com',
      password: 'password123'
    })

    const result = await loginUser({
      email: 'reader@example.com',
      password: 'password123'
    })

    expect(result.token).toEqual(expect.any(String))
    expect(result.user.email).toBe('reader@example.com')
  })

  it('locks an account after repeated invalid credentials', async () => {
    await registerUser({
      username: 'reader',
      email: 'reader@example.com',
      password: 'password123'
    })

    for (let i = 0; i < 5; i += 1) {
      await expect(loginUser({
        email: 'reader@example.com',
        password: 'wrong-password'
      })).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS'
      })
    }

    await expect(loginUser({
      email: 'reader@example.com',
      password: 'password123'
    })).rejects.toMatchObject({
      statusCode: 423,
      code: 'ACCOUNT_LOCKED'
    })
  })

  it('rejects invalid login credentials', async () => {
    await registerUser({
      username: 'reader',
      email: 'reader@example.com',
      password: 'password123'
    })

    await expect(loginUser({
      email: 'reader@example.com',
      password: 'wrong-password'
    })).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS'
    })
  })

})

describe('auth routes', () => {
  beforeAll(async () => {
    await connectTestDatabase()
  })

  beforeEach(async () => {
    await clearTestDatabase()
  })

  afterAll(async () => {
    await disconnectTestDatabase()
  })

  it('关闭公开注册后保留现有账号登录，重新启用后可单独关闭注册时的角色申请', async () => {
    const app = createApp()
    const member = { username: '原成员', email: 'old@example.com', password: 'password123' }
    const data = { ...member, username: '新成员', email: 'new@example.com' }
    await request(app).post('/api/auth/register').send(member).expect(201)
    const registration = await Setting.create({ key: 'registrationEnabled', value: false })
    const closed = await request(app).post('/api/auth/register').send(data).expect(403)
    expect(closed.body.code).toBe('REGISTRATION_DISABLED')
    expect(await User.countDocuments()).toBe(1)
    await request(app).post('/api/auth/login').send({ email: member.email, password: member.password }).expect(200)

    await Setting.updateOne({ _id: registration._id }, { $set: { value: true } })
    await Setting.create({ key: 'registrationRoleRequestEnabled', value: false })
    const denied = await request(app).post('/api/auth/register')
      .send({ ...data, permissionRequestReason: '希望帮忙编辑文章' }).expect(403)
    expect(denied.body.code).toBe('REGISTRATION_ROLE_REQUEST_DISABLED')
    expect(await PermissionRequest.countDocuments()).toBe(0)
    await request(app).post('/api/auth/register').send(data).expect(201)
  })

  it('注册时默认角色或申请目标已停用，不留下无法按原流程完成的新账号', async () => {
    await ensureRbacSeed()
    const input = { username: '示例访客', email: 'visitor@example.com', password: 'password123' }
    await Role.updateOne({ code: 'admin-base' }, { $set: { status: 'disabled' } })
    await expect(registerUser({ ...input, permissionRequestReason: '参与编辑' }))
      .rejects.toMatchObject({ code: 'REGISTRATION_ROLE_REQUEST_DISABLED' })
    await Role.updateOne({ code: 'visitor' }, { $set: { status: 'disabled' } })
    await expect(registerUser(input)).rejects.toMatchObject({ code: 'REGISTRATION_ROLE_UNAVAILABLE' })
    expect(await User.countDocuments()).toBe(0)
  })

  it('个人首页只接受当前可见菜单的编号，支持清空且不改变用户授权', async () => {
    const app = createApp()
    const result = await registerUser({ username: '示例读者', email: 'reader-home@example.com', password: 'password123' })
    const auth = { Authorization: 'Bearer ' + result.token }
    const menu = await Menu.findOne({ code: 'knowledge.articles' })
    const management = await Menu.findOne({ code: 'governance.users' })
    const menuId = String(menu._id)
    const setHome = id => request(app).put('/api/profile').set(auth).send({ consoleHomeMenuId: id })
    expect(result.user.consoleHomeMenuId).toBe('')
    const saved = await setHome(menuId).expect(200)
    expect(saved.body.data.consoleHomeMenuId).toBe(menuId)
    expect(saved.body.data.permissions.menuPaths).toEqual(result.user.permissions.menuPaths)
    await setHome('/console/articles').expect(400)
    await setHome(String(management._id)).expect(400)
    await Menu.updateOne({ _id: menu.parentId }, { $set: { hidden: true } })
    await setHome(menuId).expect(400)
    expect((await request(app).get('/api/profile').set(auth)).body.data.consoleHomeMenuId).toBe(menuId)
    expect((await setHome('').expect(200)).body.data.consoleHomeMenuId).toBe('')
  })

  it('registers through POST /api/auth/register', async () => {
    const app = createApp()

    const challengeResponse = await request(app)
      .get('/api/auth/challenge')
      .query({ purpose: 'register' })
      .expect(200)
    const credential = encryptCredential(challengeResponse.body.data, 'register', {
      password: 'password123'
    })

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        username: 'reader',
        email: 'reader@example.com',
        credential
      })
      .expect(201)

    expect(response.body.data.token).toEqual(expect.any(String))
    expect(response.body.data.user.email).toBe('reader@example.com')
    expect(response.headers['set-cookie']?.join(';')).toContain('blog_session=')
  })

  it('logs in and fetches current user through secure cookie', async () => {
    const app = createApp()

    await request(app)
      .post('/api/auth/register')
      .send({
        username: 'reader',
        email: 'reader@example.com',
        password: 'password123'
      })
      .expect(201)

    const challengeResponse = await request(app)
      .get('/api/auth/challenge')
      .query({ purpose: 'login' })
      .expect(200)
    const credential = encryptCredential(challengeResponse.body.data, 'login', {
      password: 'password123'
    })

    const loginResponse = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'reader@example.com',
        credential
      })
      .expect(200)
    const cookie = loginResponse.headers['set-cookie']

    const meResponse = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(200)

    expect(meResponse.body.data.email).toBe('reader@example.com')
    expect(meResponse.body.data.themePreference).toBe('default')
  })

  it('persists the current user theme preference and rejects unsupported values', async () => {
    const app = createApp()
    const user = await User.create({
      username: 'theme-reader',
      email: 'theme-reader@example.com',
      passwordHash: 'test-password-hash'
    })
    const token = signAccessToken(user)

    const updateResponse = await request(app)
      .put('/api/profile/theme')
      .set('Authorization', `Bearer ${token}`)
      .send({ themePreference: 'dark' })
      .expect(200)

    expect(updateResponse.body.data.themePreference).toBe('dark')

    const meResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(meResponse.body.data.themePreference).toBe('dark')

    const invalidResponse = await request(app)
      .put('/api/profile/theme')
      .set('Authorization', `Bearer ${token}`)
      .send({ themePreference: 'system' })
      .expect(400)

    expect(invalidResponse.body.code).toBe('VALIDATION_ERROR')
  })

  it('rejects reused encrypted credential challenges', async () => {
    const app = createApp()

    await request(app)
      .post('/api/auth/register')
      .send({
        username: 'reader',
        email: 'reader@example.com',
        password: 'password123'
      })
      .expect(201)

    const challengeResponse = await request(app)
      .get('/api/auth/challenge')
      .query({ purpose: 'login' })
      .expect(200)
    const credential = encryptCredential(challengeResponse.body.data, 'login', {
      password: 'password123'
    })

    await request(app)
      .post('/api/auth/login')
      .send({
        email: 'reader@example.com',
        credential
      })
      .expect(200)

    const replayResponse = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'reader@example.com',
        credential
      })
      .expect(400)

    expect(replayResponse.body.code).toBe('AUTH_CHALLENGE_EXPIRED')
  })

  it('rejects current user request without token', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/auth/me')
      .expect(401)

    expect(response.body.code).toBe('UNAUTHORIZED')
  })

  it('does not expose the legacy email-only password reset route', async () => {
    const app = createApp()
    const response = await request(app)
      .post('/api/auth/reset-password')
      .send({
        email: 'reader@example.com',
        newPassword: 'newPassword123',
        confirmPassword: 'newPassword123'
      })
      .expect(410)
    expect(response.body.code).toBe('PASSWORD_RESET_DISABLED')
  })

  it('updates profile birthday and tracks birthday effect state with server date', async () => {
    const app = createApp()
    await registerUser({
      username: 'birthday-user',
      email: 'birthday@example.com',
      password: 'password123'
    })
    const user = await User.findOne({ email: 'birthday@example.com' })
    const token = signAccessToken(user)
    const today = getBusinessDate()
    const birthday = `1996-${today.slice(5)}`

    const profileResponse = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        username: 'birthday-user',
        gender: 'male',
        birthday,
        birthdayCalendar: 'both',
        closeBirthEffect: false
      })
      .expect(200)

    expect(profileResponse.body.data).toMatchObject({
      birthday,
      gender: 'male',
      birthdayCalendar: 'both',
      closeBirthEffect: false
    })

    const stateResponse = await request(app)
      .get('/api/profile/festival-effect')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(stateResponse.body.data).toMatchObject({
      serverDate: today,
      birthday,
      birthdayCalendar: 'both',
      isBirthdayToday: true,
      shouldShowBirthEffect: true
    })

    await request(app)
      .put('/api/profile/festival-effect')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'birth-shown' })
      .expect(200)

    const secondStateResponse = await request(app)
      .get('/api/profile/festival-effect')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(secondStateResponse.body.data).toMatchObject({
      lastBirthEffectDate: today,
      shouldShowBirthEffect: false
    })
  })

  it('rejects invalid and future profile birthdays', async () => {
    const app = createApp()
    await registerUser({
      username: 'birthday-validation-user',
      email: 'birthday-validation@example.com',
      password: 'password123'
    })
    const user = await User.findOne({ email: 'birthday-validation@example.com' })
    const token = signAccessToken(user)

    for (const birthday of ['1990-02-30', '2099-02-03']) {
      const response = await request(app)
        .put('/api/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ birthday })
        .expect(400)

      expect(response.body.code).toBe('VALIDATION_ERROR')
    }
  })

  it('rejects unsupported profile gender values', async () => {
    const app = createApp()
    const user = await User.create({
      username: 'gender-validation-user',
      email: 'gender-validation@example.com',
      passwordHash: 'hashed-password'
    })

    const response = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${signAccessToken(user)}`)
      .send({ gender: 'not-supported' })
      .expect(400)

    expect(response.body.code).toBe('VALIDATION_ERROR')
  })

  it('calculates recurring lunar and solar birthdays from one birth date', () => {
    expect(isBirthdayOnDate('1996-07-18', 'lunar', '2026-07-17')).toBe(true)
    expect(isBirthdayOnDate('1996-07-18', 'lunar', '2026-07-18')).toBe(false)
    expect(isBirthdayOnDate('1996-07-18', 'solar', '2026-07-18')).toBe(true)
    expect(isBirthdayOnDate('1996-07-18', 'both', '2026-07-17')).toBe(true)
  })

  it('updates profile entrance effect settings and rejects invalid triggers', async () => {
    const app = createApp()
    await registerUser({
      username: 'effect-user',
      email: 'effect@example.com',
      password: 'password123'
    })
    const user = await User.findOne({ email: 'effect@example.com' })
    const token = signAccessToken(user)

    const profileResponse = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        entranceEffect: {
          enabled: true,
          effectKey: 'starlight',
          duration: 4.5,
          triggerPages: ['home', 'consoleHome']
        },
        closeSiteEntranceEffect: true
      })
      .expect(200)

    expect(profileResponse.body.data.entranceEffect).toMatchObject({
      enabled: true,
      effectKey: 'starlight',
      duration: 4.5,
      triggerPages: ['home', 'consoleHome']
    })
    expect(profileResponse.body.data.closeSiteEntranceEffect).toBe(true)

    const meResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(meResponse.body.data.entranceEffect).toMatchObject({
      enabled: true,
      effectKey: 'starlight'
    })
    expect(meResponse.body.data.closeSiteEntranceEffect).toBe(true)

    const invalidResponse = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        entranceEffect: {
          enabled: true,
          effectKey: 'starlight',
          duration: 4,
          triggerPages: ['consoleHome', 'unknown']
        }
      })
      .expect(400)

    expect(invalidResponse.body.code).toBe('VALIDATION_ERROR')

    const invalidEffectResponse = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        entranceEffect: {
          enabled: true,
          effectKey: 'not-exists',
          duration: 4,
          triggerPages: ['consoleHome']
        }
      })
      .expect(400)

    expect(invalidEffectResponse.body.code).toBe('VALIDATION_ERROR')
  })

  it('keeps site entrance preference disabled by default and persists user choice', async () => {
    const app = createApp()
    await registerUser({
      username: 'site-effect-user',
      email: 'site-effect@example.com',
      password: 'password123'
    })
    const user = await User.findOne({ email: 'site-effect@example.com' })
    const token = signAccessToken(user)

    const meResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(meResponse.body.data.closeSiteEntranceEffect).toBe(false)
    expect(meResponse.body.data.closeMajorFestivalEffect).toBe(false)
    expect(meResponse.body.data.articleAuthorCardEnabled).toBe(false)

    const profileResponse = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        closeSiteEntranceEffect: true,
        closeMajorFestivalEffect: true,
        articleAuthorCardEnabled: true
      })
      .expect(200)

    expect(profileResponse.body.data.closeSiteEntranceEffect).toBe(true)
    expect(profileResponse.body.data.closeMajorFestivalEffect).toBe(true)
    expect(profileResponse.body.data.articleAuthorCardEnabled).toBe(true)

    const updatedMeResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(updatedMeResponse.body.data.closeSiteEntranceEffect).toBe(true)
    expect(updatedMeResponse.body.data.closeMajorFestivalEffect).toBe(true)
    expect(updatedMeResponse.body.data.articleAuthorCardEnabled).toBe(true)
  })
})
