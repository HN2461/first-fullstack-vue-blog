import { describe, expect, it } from 'vitest'
import { afterAuthPath, brandTargetPath, consoleHomeOptions, resolveConsoleHome } from './consoleHome'

function account(admin = false) {
  return {
    user: { consoleHomeMenuId: 'work' },
    rootMenus: [{ id: 'root', name: '常用', children: [
      { id: 'work', name: '每日安排', parentId: 'root', routePath: '/console/todos' },
      { id: 'group', name: '二级', parentId: 'root', children: [
        { id: 'reading', name: '每日安排', parentId: 'group', routePath: '/console/articles' }
      ] },
      { id: 'hidden', parentId: 'root', routePath: '/console/memos', hidden: true },
      { id: 'template', parentId: 'root', routePath: '/console/articles/:slug' },
      { id: 'unavailable', parentId: 'root', routePath: '/console/new-module' }
    ] }],
    canAccessPath: path => admin || path !== '/console'
  }
}

const router = {
  resolve: path => ({ name: path === '/console/new-module' ? 'NotFound' : 'Example', params: {}, matched: [] })
}

describe('工作台首页', () => {
  it('按菜单编号跟随名称和路径调整，同名候选显示完整层级', () => {
    const auth = account()
    expect(consoleHomeOptions(auth, router).map(item => item.label)).toEqual(['常用 / 每日安排', '常用 / 二级 / 每日安排'])
    expect(resolveConsoleHome(auth, router)).toBe('/console/todos')
    auth.rootMenus[0].children[0].routePath = '/console/memos'
    expect(resolveConsoleHome(auth, router)).toBe('/console/memos')
    auth.rootMenus[0].hidden = true
    expect(resolveConsoleHome(auth, router)).toBe('/console/articles')
  })

  it('失去菜单、无可用页面或未设置时沿用角色默认，品牌单独指定的目标不影响登录', () => {
    const admin = account(true)
    expect(brandTargetPath('home', admin, router)).toBe('/console/todos')
    expect(brandTargetPath('articles', admin, router)).toBe('/console/articles')
    expect(brandTargetPath('portal', admin, router)).toBe('/')
    admin.rootMenus[0].children[1].hidden = true
    expect(brandTargetPath('articles', admin, router)).toBe('/console/todos')
    for (const id of ['', 'unknown', 'hidden', 'template', 'unavailable']) {
      admin.user.consoleHomeMenuId = id
      expect(resolveConsoleHome(admin, router)).toBe('/console')
    }
    const member = account()
    member.canAccessPath = path => path === '/console/articles'
    expect(resolveConsoleHome(member, router)).toBe('/console/articles')
  })

  it('认证结束保留站内原地址，工作台入口和认证页循环跳转使用个人首页', () => {
    const auth = account()
    const original = '/console/articles/example?page=2#comments'
    expect(afterAuthPath(original, auth, router)).toBe(original)
    for (const redirect of [undefined, '/login?redirect=/console', '/register', '/console', 'https://example.com']) {
      expect(afterAuthPath(redirect, auth, router)).toBe('/console/todos')
    }
  })
})

it('普通成员默认进入个人工作台，保留有效自选首页，撤权时回到文章列表', () => {
  const auth = account()
  auth.rootMenus[0].children.push({ id: 'board', parentId: 'root', routePath: '/console/workbench', name: '个人工作台' })
  expect(resolveConsoleHome(auth, router)).toBe('/console/todos')
  auth.user.consoleHomeMenuId = ''
  expect(resolveConsoleHome(auth, router)).toBe('/console/workbench')
  auth.canAccessPath = path => path === '/console/articles'
  expect(resolveConsoleHome(auth, router)).toBe('/console/articles')
})
