import { Router } from 'express'
import { listVisibleComments } from '#modules/interaction/services/comment.service.js'
import { getPopupAnnouncements, listActiveAnnouncements, getUnreadCount, markAllAsRead, markAsRead } from '#modules/notification/services/notification.service.js'
import { getKnowledgeMenuData, getPublicArticleBySlug, getPublicHomeData, getPublicStats, listPublicArticles } from '#modules/public/services/public.service.js'
import { getSearchSuggestions, searchArticles } from '#modules/search/services/search.service.js'
import { getPublicSiteProfile } from '#modules/settings/services/setting.service.js'
import { getPublicHomeGallery } from '#modules/settings/services/homeGallery.service.js'
import { optionalAuth, requireAuth } from '#middlewares/auth.js'
import { ok } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { getBusinessDate } from '#utils/businessDate.js'
import { getFestivalCalendar, getFestivalYear } from '#modules/festival/services/festival.service.js'

export const publicRouter = Router()

// 保留控制台使用的接口路径，全文搜索和搜索建议由登录会话访问。
publicRouter.get('/search/suggest', requireAuth, asyncHandler(async (req, res) => {
  res.json(ok(await getSearchSuggestions(req.query, req.user._id)))
}))

publicRouter.get('/search', requireAuth, asyncHandler(async (req, res) => {
  const result = await searchArticles(req.query, req.user._id)
  req.searchSummary = { candidates: result.meta.candidateCount, matches: result.total, tookMs: result.tookMs }
  res.json(ok(result))
}))

publicRouter.get('/articles', (req, res, next) => {
  // 分类或标签浏览可以公开，带关键词的旧调用遵循全文搜索的登录要求。
  const authenticate = req.query.q || req.query.search ? requireAuth : optionalAuth
  return authenticate(req, res, next)
}, asyncHandler(async (req, res) => {
  res.json(ok(await listPublicArticles(req.query, req.user?._id)))
}))

publicRouter.use(optionalAuth)

publicRouter.get('/home-gallery', asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(ok(await getPublicHomeGallery()))
}))

publicRouter.get('/home', asyncHandler(async (req, res) => {
  res.json(ok(await getPublicHomeData(req.user?._id, req.query.compact === '1')))
}))

publicRouter.get('/knowledge-menu', asyncHandler(async (req, res) => {
  res.json(ok(await getKnowledgeMenuData(req.user?._id)))
}))

publicRouter.get('/site/stats', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store').json(ok(await getPublicStats(req.user?._id)))
}))

publicRouter.get('/site/profile', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store').json(ok(await getPublicSiteProfile()))
}))

publicRouter.get('/festival-effect', asyncHandler(async (req, res) => {
  const now = new Date()
  const calendar = await getFestivalCalendar(getBusinessDate(now))
  res.json(ok({
    serverTime: now.toISOString(),
    serverDate: getBusinessDate(now),
    festival: calendar.today.find((item) => item.isHoliday || item.isMajor) || null
  }))
}))

publicRouter.get('/festivals', asyncHandler(async (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : getBusinessDate()
  res.json(ok(await getFestivalCalendar(date)))
}))

publicRouter.get('/festivals/year', asyncHandler(async (req, res) => {
  const year = Number(req.query.year) || Number(getBusinessDate().slice(0, 4))
  if (year < 2000 || year > 2100) {
    const error = new Error('年份范围不正确')
    error.statusCode = 400
    throw error
  }
  res.json(ok(await getFestivalYear(year)))
}))


publicRouter.get('/announcements', asyncHandler(async (req, res) => {
  const userId = req.user?._id || null
  const result = await listActiveAnnouncements(userId, req.query)
  res.json(ok(result))
}))

publicRouter.get('/announcements/unread-count', asyncHandler(async (req, res) => {
  const userId = req.user?._id
  const count = await getUnreadCount(userId)
  res.json(ok({ count }))
}))

publicRouter.get('/announcements/popups', asyncHandler(async (req, res) => {
  const userId = req.user?._id
  if (!userId) {
    res.json(ok({ items: [] }))
    return
  }
  const items = await getPopupAnnouncements(userId)
  res.json(ok({ items }))
}))

publicRouter.post('/announcements/:id/read', requireAuth, asyncHandler(async (req, res) => {
  const result = await markAsRead(req.params.id, req.user._id)
  res.json(ok(result))
}))

publicRouter.post('/announcements/read-all', requireAuth, asyncHandler(async (req, res) => {
  const result = await markAllAsRead(req.user._id)
  res.json(ok(result, `已标记 ${result.modifiedCount} 条公告为已读`))
}))

publicRouter.get('/articles/:slug', asyncHandler(async (req, res) => {
  res.json(ok(await getPublicArticleBySlug(req.params.slug, req.user?._id || null)))
}))

publicRouter.get('/articles/:id/comments', asyncHandler(async (req, res) => {
  res.json(ok(await listVisibleComments(req.params.id, req.user?._id)))
}))
