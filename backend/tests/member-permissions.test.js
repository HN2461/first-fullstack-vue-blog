import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { Role } from '#modules/rbac/models/Role.js'
import { Menu } from '#modules/rbac/models/Menu.js'
import { User } from '#modules/user/models/User.js'
import { createResume } from '#modules/resume/services/resume.service.js'
import { ensureRbacSeed, hydrateUserPermissions, previewRoles } from '#modules/rbac/services/rbac.service.js'
import { connectTestDatabase, clearTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

const app = createApp()
let user, role, auth

beforeAll(connectTestDatabase)
afterAll(disconnectTestDatabase)

beforeEach(async () => {
  await clearTestDatabase()
  await ensureRbacSeed()
  role = await Role.create({ name: '成员测试', code: 'member-sample' })
  user = await User.create({ username: '成员测试', email: 'member@example.org', passwordHash: 'fixture', roles: [role._id] })
  auth = { Authorization: 'Bearer ' + signAccessToken(user) }
})

async function assign(...paths) {
  const menus = await Menu.find({ routePath: { $in: paths } })
  role.menuIds = menus.map(row => row._id)
  await role.save()
}

it('意见反馈重挂到后台分组后仍是普通成员，工作台只认明确授权', async () => {
  const parent = await Menu.findOne({ code: 'operation.group' })
  await Menu.updateOne({ code: 'knowledge.feedback' }, { parentId: parent._id })
  await assign('/console/feedback', '/console/workbench')
  const state = await hydrateUserPermissions(user)
  expect(state.permissions.menuPaths.sort()).toEqual(['/console/feedback', '/console/workbench'])
  await request(app).get('/api/feedback').set(auth).expect(200)
  await request(app).get('/api/admin/stats').set(auth).expect(403)
  await assign('/console/manage/roles')
  await request(app).get('/api/admin/dashboard/context').set(auth).expect(403)
  const dashboard = await Menu.findOne({ code: 'console.dashboard' })
  role.menuIds.push(dashboard._id)
  await role.save()
  await request(app).get('/api/admin/stats').set(auth).expect(200)
})

it('预览与实际合并的菜单一致，停用或撤权后不再沿用原路径', async () => {
  await assign('/console/manage/roles')
  const visitor = await Role.findOne({ code: 'visitor' })
  user.roles.push(visitor._id)
  await user.save()
  const response = await request(app).post('/api/rbac/roles/preview').set(auth).send({ roleIds: [role.id, visitor.id] }).expect(200)
  expect(response.body.data.menuPaths.sort()).toEqual((await hydrateUserPermissions(user)).permissions.menuPaths.sort())
  expect(response.body.data.widgets).toContain('今日待办')
  expect(response.body.data).not.toHaveProperty('email')
  role.status = 'disabled'
  await role.save()
  await expect(previewRoles([role.id])).rejects.toMatchObject({ statusCode: 409 })
  await request(app).post('/api/rbac/roles/preview').set(auth).send({ roleIds: [visitor.id] }).expect(403)
})

it('独立回收站能读取列表，单独文章管理可以读取选择项', async () => {
  await assign('/console/manage/trash')
  await request(app).get('/api/admin/articles/trash/list').set(auth).expect(200)
  await request(app).get('/api/admin/articles').set(auth).expect(403)
  await assign('/console/manage/articles')
  for (const type of ['categories', 'tags']) {
    await request(app).get('/api/admin/article-options/' + type).set(auth).expect(200)
    await request(app).get('/api/admin/' + type).set(auth).expect(403)
  }
  await request(app).get('/api/admin/articles/trash/list').set(auth).expect(403)
})

it('面试与导出只读本人简历选项，撤权立即失效', async () => {
  const other = await User.create({ username: '其他成员', email: 'another@example.org', passwordHash: 'fixture' })
  await createResume(other._id, { title: '他人简历' })
  const own = await createResume(user._id, { title: '本人的简历' })
  for (const path of ['/console/resume-exports', '/console/resume-interviews']) {
    await assign(path)
    const result = await request(app).get('/api/resumes/options').set(auth).expect(200)
    expect(result.body.data).toEqual([{ id: own.id, title: own.title }])
    await request(app).get('/api/resumes').set(auth).expect(403)
  }
  await assign('/console/resume-templates')
  await request(app).get('/api/resumes/options').set(auth).expect(403)
})
