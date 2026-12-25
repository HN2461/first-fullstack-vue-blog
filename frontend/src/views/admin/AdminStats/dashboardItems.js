import { CommentOutlined, EditOutlined } from '@ant-design/icons-vue'

/**
 * 只汇总需要跟进且当前账号可处理的事项。媒体库存保留在独立的统计卡中。
 * @param {object} stats 工作台返回的统计数据
 * @param {Function} canAccess 根据当前账号菜单检查业务入口
 * @returns {Array} 可访问的待办项，没有可处理入口时返回空列表
 */
export function dashboardPendingItems(stats, canAccess) {
  return [
    { label: '草稿文章', desc: '待发布确认', count: stats.draftCount || 0, icon: EditOutlined, color: '#faad14', route: '/console/manage/articles' },
    { label: '待审评论', desc: '待审核公开', count: stats.pendingCommentCount || 0, icon: CommentOutlined, color: '#f5222d', route: '/console/manage/comments' }
  ].filter(item => canAccess(item.route))
}

/**
 * 旧账号未配置时沿用前八个可用入口。已保存的空列表和被撤权后为空的列表均不自动回填。
 * @param {object|null} user 账号及其已保存的快捷操作，未登录时按未配置处理
 * @param {Array} actions 按动态菜单顺序排列的当前可用入口
 * @returns {string[]} 经过权限过滤的快捷路径，保持用户选择的顺序
 */
export function dashboardQuickRoutes(user, actions) {
  const available = actions.map(item => item.route)
  const saved = Array.isArray(user?.quickActions) ? user.quickActions : []
  if (user?.quickActionsConfigured || saved.length) {
    return saved.filter(route => available.includes(route))
  }
  return available.slice(0, 8)
}
