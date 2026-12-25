import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { User } from '#modules/user/models/User.js'
import { Menu } from '#modules/rbac/models/Menu.js'
import { Role } from '#modules/rbac/models/Role.js'
import { CustomFestival } from '#modules/festival/models/CustomFestival.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { SITE_DEFAULTS } from '#modules/settings/services/setting.service.js'
import {
  ensureRbacSeed, hydrateUserPermissions, syncMissingBuiltinMenus, updateMenu, updateRole
} from '#modules/rbac/services/rbac.service.js'
import { ensureSiteProfileAndFestival } from '../src/scripts/ensureSiteProfileAndFestival.js'
import { configureMenuPageCache } from '../src/scripts/configureMenuPageCache.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

beforeAll(connectTestDatabase)
afterAll(disconnectTestDatabase)
beforeEach(async () => {
  await clearTestDatabase()
  await ensureRbacSeed()
})

async function createUser(role) {
  return User.create({
    username: '配置测试', email: 'config@example.com', passwordHash: 'unused', roles: [role._id]
  })
}

describe('重启与维护不改写管理员的明确选择', () => {
  it('新库完整初始化，后续启动与显式补齐均不改分组、名称、图标、启停、缓存和角色设置', async () => {
    const journal = await Menu.findOne({ code: 'knowledge.workjournal' })
    const visitor = await Role.findOne({ code: 'visitor' })
    const root = await Menu.findOne({ code: 'knowledge.root' })
    const users = await Menu.findOne({ code: 'governance.users' })
    expect(await Menu.exists({ code: 'resource.maintenance' })).toBeTruthy()
    expect(visitor.menuIds.map(String)).toContain(String(journal._id))
    const menu = {
      name: '日常记录', icon: 'BookOutlined', parentType: 'root', parentId: null,
      enabled: false, hidden: true, sortOrder: 78, pageCacheEnabled: true
    }
    await updateMenu(journal._id, menu)
    const role = {
      name: '协作成员', description: '我的说明', remarkName: '自定义备注', sortOrder: 88,
      status: 'disabled', menuIds: [String(root._id)]
    }
    await updateRole(visitor._id, role)
    const custom = await Role.create({ name: '限定范围', code: 'limited', menuIds: [root._id, users._id] })
    const savedMenu = await Menu.findById(journal._id).lean()
    const savedRole = await Role.findById(visitor._id).lean()
    expect(savedMenu).toMatchObject(menu)
    expect(savedRole).toMatchObject({ name: role.name, status: 'disabled', remarkName: role.remarkName })

    // 测试环境不缓存初始化状态，每次调用均重新走后端启动路径。
    await ensureRbacSeed()
    await ensureRbacSeed({ forceBuiltinSync: true })
    expect(await Menu.findById(journal._id).lean()).toEqual(savedMenu)
    expect(await Role.findById(visitor._id).lean()).toEqual(savedRole)
    expect((await Role.findById(custom._id)).menuIds.map(String)).toEqual([String(root._id), String(users._id)])
  })

  it('停用指定角色后读取账号不会把已有分配替换成访客角色', async () => {
    const role = await Role.create({ code: 'paused', name: '暂停账号组', status: 'disabled' })
    const user = await createUser(role)
    const fresh = await hydrateUserPermissions(user)
    expect(fresh.roles).toEqual([])
    expect(fresh.permissions.flatMenus).toEqual([])
    expect((await User.findById(user._id)).roles.map(String)).toEqual([String(role._id)])
  })

  it('启动不复建已删除的自定义菜单，显式升级只补缺项，不自动继承同组授权', async () => {
    const code = 'governance.onlineusers'
    const users = await Menu.findOne({ code: 'governance.users' })
    const custom = await Role.create({ name: '用户管理员', code: 'users-only', menuIds: [users._id] })
    await Menu.deleteOne({ code })
    await ensureRbacSeed()
    expect((await syncMissingBuiltinMenus()).create).toEqual([code])
    expect(await Menu.exists({ code })).toBeNull()
    await syncMissingBuiltinMenus(true)
    expect((await syncMissingBuiltinMenus()).create).toEqual([])
    expect((await Role.findById(custom._id)).menuIds.map(String)).toEqual([String(users._id)])
    await Menu.updateOne({ code }, { $set: { code: 'custom.online' } })
    expect((await syncMissingBuiltinMenus()).conflicts).toHaveLength(1)
    await expect(syncMissingBuiltinMenus(true)).rejects.toThrow('路径重复')
    expect(await Menu.exists({ code })).toBeNull()
  })

  it('页面缓存脚本区分未配置与明确关闭，两次运行后无额外变化', async () => {
    const code = 'content.articles'
    await Menu.updateOne({ code }, { $unset: { pageCacheEnabled: 1 } })
    await Menu.updateOne({ code: 'content.media' }, { $set: { pageCacheEnabled: false } })
    expect(await configureMenuPageCache()).toMatchObject({ pending: [code], updated: 0 })
    expect(await configureMenuPageCache(true)).toMatchObject({ pending: [code], updated: 1 })
    expect(await configureMenuPageCache(true)).toMatchObject({ pending: [], updated: 0 })
    expect((await Menu.findOne({ code: 'content.media' })).pageCacheEnabled).toBe(false)
  })

  it('旧站点资料脚本只补缺项，不回填空简介，不重开已停用的纪念日', async () => {
    await Setting.create({ key: 'siteDescription', value: '' })
    await Setting.create({ key: 'siteTitle', value: '自定义标题' })
    const festival = await CustomFestival.create({
      name: '网站首次成功部署纪念日', month: 6, day: 17, enabled: false, greeting: '手工修改'
    })
    const before = await ensureSiteProfileAndFestival()
    expect(before).toEqual({ missing: ['authorName', 'systemVersion'], missingFestival: false })
    expect(await Setting.countDocuments()).toBe(2)
    expect(await ensureSiteProfileAndFestival(true)).toEqual(before)
    expect(await ensureSiteProfileAndFestival(true)).toEqual({ missing: [], missingFestival: false })
    expect((await Setting.findOne({ key: 'siteDescription' })).value).toBe('')
    expect((await Setting.findOne({ key: 'siteTitle' })).value).toBe('自定义标题')
    expect((await Setting.findOne({ key: 'authorName' })).value).toBe(SITE_DEFAULTS.authorName)
    expect(await CustomFestival.findById(festival._id)).toMatchObject({ enabled: false, greeting: '手工修改' })
  })

  it('新站点沿用本版本的默认资料，已创建的纪念日不重复写入', async () => {
    await ensureSiteProfileAndFestival(true)
    expect((await Setting.findOne({ key: 'siteTitle' })).value).toBe(SITE_DEFAULTS.siteTitle)
    expect((await Setting.findOne({ key: 'siteDescription' })).value).toBe(SITE_DEFAULTS.siteDescription)
    expect(await ensureSiteProfileAndFestival(true)).toEqual({ missing: [], missingFestival: false })
    expect(await CustomFestival.countDocuments()).toBe(1)
  })

  it('工作台快捷操作可主动保存为空，再次读取账号仍能与首次使用区分', async () => {
    const app = createApp()
    const user = await createUser(await Role.findOne({ code: 'visitor' }))
    const auth = { Authorization: 'Bearer ' + signAccessToken(user) }
    const before = await request(app).get('/api/profile').set(auth).expect(200)
    expect(before.body.data.quickActionsConfigured).toBe(false)
    const selected = await request(app).put('/api/profile/quick-actions').set(auth)
      .send({ routes: ['/console/manage/users', '/console/articles'] }).expect(200)
    expect(selected.body.data).toEqual(['/console/articles'])
    await request(app).put('/api/profile/quick-actions').set(auth).send({ routes: [] }).expect(200)
    const profile = await request(app).get('/api/profile').set(auth).expect(200)
    expect(profile.body.data).toMatchObject({ quickActions: [], quickActionsConfigured: true })
  })
})
