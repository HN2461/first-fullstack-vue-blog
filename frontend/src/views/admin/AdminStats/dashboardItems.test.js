import { describe, expect, it } from 'vitest'
import { dashboardPendingItems, dashboardQuickRoutes } from './dashboardItems'

describe('管理工作台的待办及快捷操作', () => {
  const actions = Array.from({ length: 10 }, (_, index) => ({ route: '/console/' + index }))

  it('已有库存不产生待办，保留草稿和待审评论', () => {
    const items = dashboardPendingItems({ draftCount: 0, pendingCommentCount: 0, mediaCount: 300 }, () => true)
    expect(items.map(item => item.label)).toEqual(['草稿文章', '待审评论'])
    expect(items.reduce((sum, item) => sum + item.count, 0)).toBe(0)
  })

  it('只有评论菜单时只统计待审评论', () => {
    const items = dashboardPendingItems({ draftCount: 12, pendingCommentCount: 3 }, path => path === '/console/manage/comments')
    expect(items.map(item => item.count)).toEqual([3])
    expect(dashboardPendingItems({}, () => false)).toEqual([])
  })

  it('首次使用及旧的未配置账号显示前八项，主动清空后维持空白', () => {
    const defaults = actions.slice(0, 8).map(item => item.route)
    expect(dashboardQuickRoutes({}, actions)).toEqual(defaults)
    expect(dashboardQuickRoutes({ quickActions: [] }, actions)).toEqual(defaults)
    expect(dashboardQuickRoutes({ quickActions: [], quickActionsConfigured: true }, actions)).toEqual([])
  })

  it('旧配置按原顺序过滤无权入口，全部失效后不会自动补入其他功能', () => {
    const user = { quickActions: ['/console/9', '/console/10', '/console/1'] }
    expect(dashboardQuickRoutes(user, actions)).toEqual(['/console/9', '/console/1'])
    expect(dashboardQuickRoutes(user, actions.slice(0, 1))).toEqual([])
  })
})
