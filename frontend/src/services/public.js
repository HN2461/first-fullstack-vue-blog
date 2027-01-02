import http from './http'

export function getPublicSiteProfile() {
  return http.get('/api/public/site/profile')
}

export function getPublicFestivalEffectState() {
  return http.get('/api/public/festival-effect')
}

export function getPublicFestivalCalendar(date) {
  return http.get('/api/public/festivals', { params: date ? { date } : {} })
}

/**
 * 读取当前访问者可见的首页文章和站点统计。
 * @param {AbortSignal} [signal] 在离开首页或切换身份时取消原请求。
 * @returns {Promise<object>} 文章列表与统计；查询失败或取消时拒绝。
 */
export function getPublicHome(signal) {
  return http.get('/api/public/home', { signal, params: { compact: '1' } })
}

/** 获取当前统计口径的三项数量。无参数，失败时由认证页显示占位符。 */
export function getPublicStats() {
  return http.get('/api/public/site/stats')
}

/**
 * 获取访客首页当前已启用的作品目录。
 * @param {AbortSignal} signal 离开首页或身份变化时取消请求。
 * @returns {Promise<object>} 展示模式、时段与已发布作品；异常由首页回退经典入口。
 */
export function getPublicHomeGallery(signal) {
  return http.get('/api/public/home-gallery', { signal })
}

export function getKnowledgeMenu() {
  return http.get('/api/public/knowledge-menu')
}

export function listPublicArticles(params = {}) {
  return http.get('/api/public/articles', { params })
}

export function searchPublicArticles({ signal, ...params } = {}) {
  return http.get('/api/public/search', { params, signal })
}

export function getSearchSuggestions({ signal, ...params } = {}) {
  return http.get('/api/public/search/suggest', { params, signal })
}

export function getPublicArticle(slug) {
  return http.get(`/api/public/articles/${encodeURIComponent(slug)}`)
}

// ==================== 公告通知相关 ====================

export function listPublicAnnouncements(params = {}) {
  return http.get('/api/public/announcements', { params })
}

export function getUnreadCount() {
  return http.get('/api/public/announcements/unread-count')
}

export function getPopupAnnouncements() {
  return http.get('/api/public/announcements/popups')
}

export function markAnnouncementRead(id) {
  return http.post(`/api/public/announcements/${id}/read`)
}

export function markAllAnnouncementsRead() {
  return http.post('/api/public/announcements/read-all')
}
