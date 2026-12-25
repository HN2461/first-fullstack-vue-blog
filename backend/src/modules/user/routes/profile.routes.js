import { Router } from 'express'
import { ok } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { getBusinessDate } from '#utils/businessDate.js'
import { requireAuth } from '#middlewares/auth.js'
import { User } from '#modules/user/models/User.js'
import { Article } from '#modules/content/models/Article.js'
import { Comment } from '#modules/interaction/models/Comment.js'
import bcrypt from 'bcryptjs'
import { env } from '#config/env'
import {
  createPermissionRequest,
  hydrateUserPermissions,
  listPermissionRequestRoles,
  listPermissionRequests
} from '#modules/rbac/services/rbac.service.js'
import { decryptCredential } from '#utils/authSecurity.js'
import { festivalEffectActionSchema, notificationSettingsSchema, parseBody, passwordUpdateSchema, profileUpdateSchema, quickActionsSchema, themePreferenceSchema, vaultPasswordUpdateSchema } from '#modules/user/validators/profile.validator.js'
import { permissionRequestQuerySchema, permissionRequestSchema } from '#modules/rbac/validators/rbac.validator.js'
import { isBirthdayOnDate } from '#modules/user/utils/birthday.js'
import { getFestivalCalendar } from '#modules/festival/services/festival.service.js'
import { listMyLoginSessions } from '#modules/auth/services/loginSession.service.js'
import { changeMediaVaultPassword, getMediaVaultStatus } from '#modules/media/services/mediaVault.service.js'

import { receiveResourceFile } from '#modules/media/handlers/resourceUpload.handler.js'
import { saveAvatarResource } from '#modules/user/services/avatarResource.service.js'

const router = Router()

// 上传入口保留在个人信息中，校验和存储统一交给媒体模块。
const handleAvatarUpload = receiveResourceFile('user-avatar', 'avatar')

/**
 * GET /api/profile
 * 获取当前用户详细信息
 */
router.get('/', requireAuth, asyncHandler(async (req, res) => {
  res.json(ok(await hydrateUserPermissions(req.user)))
}))

/**
 * GET /api/profile/stats
 * 获取当前用户的统计数据
 */
router.get('/stats', requireAuth, asyncHandler(async (req, res) => {
  const userId = req.user._id

  // 并行查询文章数和评论数
  const [articleCount, commentCount, totalLikes] = await Promise.all([
    // 用户创建的文章数（未删除）
    Article.countDocuments({ createdBy: userId, deletedAt: null }),
    // 用户发布的评论数
    Comment.countDocuments({ user: userId }),
    // 用户文章获得的总点赞数
    Article.aggregate([
      { $match: { createdBy: userId, deletedAt: null } },
      { $group: { _id: null, total: { $sum: '$likeCount' } } }
    ]).then(result => result[0]?.total || 0)
  ])

  res.json(ok({
    articles: articleCount,
    comments: commentCount,
    likes: totalLikes
  }))
}))

function isVisibleHomeMenu(items = [], menuId, parentId = null) {
  return items.some(menu => {
    // 上级停用后子项可能暂时出现在树的根部，不能将其视为有效首页。
    if (menu.hidden || menu.enabled === false || menu.parentId !== parentId) return false
    if (menu.id === menuId) {
      return /^\/console(?:\/[a-zA-Z0-9_-]+)*$/.test(menu.routePath) && menu.routePath !== '/console/unavailable'
    }
    return isVisibleHomeMenu(menu.children, menuId, menu.id)
  })
}

/**
 * PUT /api/profile
 * 更新个人信息、个人入场动效和网站欢迎屏蔽偏好。
 * @param {object} req 当前账号和变更字段，首页菜单传空字符串恢复默认
 * @param {object} res 返回最新个人信息和菜单，首页不可用时返回 400 并保留原设置
 */
router.put('/', requireAuth, asyncHandler(async (req, res) => {
  const updates = parseBody(profileUpdateSchema, req.body)
  if (updates.consoleHomeMenuId) {
    const account = await hydrateUserPermissions(req.user)
    if (!isVisibleHomeMenu(account?.permissions?.rootMenus, updates.consoleHomeMenuId)) {
      throw Object.assign(new Error('该首页菜单已不可用，请刷新后重新选择'), { statusCode: 400, code: 'INVALID_CONSOLE_HOME' })
    }
  } else if (updates.consoleHomeMenuId === '') {
    updates.consoleHomeMenuId = null
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: updates },
    { returnDocument: 'after' }
  )

  res.json(ok(await hydrateUserPermissions(user), '个人信息更新成功'))
}))

/**
 * PUT /api/profile/theme
 * 保存当前登录用户的个人主题偏好。
 * 参数：themePreference 支持 default、light、dark；default 表示继承管理员配置的站点默认主题。
 * 返回：包含最新权限和主题偏好的安全用户信息。
 * 边界：未登录返回 401，不支持的值或额外字段返回 400。
 */
router.put('/theme', requireAuth, asyncHandler(async (req, res) => {
  const { themePreference } = parseBody(themePreferenceSchema, req.body)
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { themePreference } },
    { returnDocument: 'after' }
  )

  res.json(ok(await hydrateUserPermissions(user), '主题偏好已保存'))
}))

/**
 * GET /api/profile/festival-effect
 * 返回节日特效所需的可信服务器日期和当前用户生日配置。
 */
router.get('/festival-effect', requireAuth, asyncHandler(async (req, res) => {
  const now = new Date()
  const today = getBusinessDate(now)
  const safeUser = req.user.toSafeJSON()
  const isBirthdayToday = isBirthdayOnDate(safeUser.birthday, safeUser.birthdayCalendar, today)
  const calendar = await getFestivalCalendar(today, { personalDates: safeUser.personalDates })

  res.json(ok({
    serverTime: now.toISOString(),
    serverDate: today,
    birthday: safeUser.birthday,
    birthdayCalendar: safeUser.birthdayCalendar,
    closeBirthEffect: safeUser.closeBirthEffect,
    closeMajorFestivalEffect: safeUser.closeMajorFestivalEffect,
    lastBirthEffectDate: safeUser.lastBirthEffectDate,
    isBirthdayToday,
    shouldShowBirthEffect: isBirthdayToday && !safeUser.closeBirthEffect && safeUser.lastBirthEffectDate !== today,
    festival: calendar.today.find((item) => item.isHoliday || item.isMajor) || null,
    calendar
  }))
}))

/**
 * PUT /api/profile/festival-effect
 * 记录生日弹窗已触发或永久关闭，使用服务器日期避免重复骚扰。
 */
router.put('/festival-effect', requireAuth, asyncHandler(async (req, res) => {
  const input = parseBody(festivalEffectActionSchema, req.body)
  const today = getBusinessDate()
  const updates = input.action === 'close-birth-effect'
    ? { closeBirthEffect: true, lastBirthEffectDate: today }
    : { lastBirthEffectDate: today }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: updates },
    { returnDocument: 'after' }
  )

  res.json(ok(await hydrateUserPermissions(user), '节日特效状态已保存'))
}))

/**
 * POST /api/profile/avatar
 * 上传头像
 */
router.post('/avatar', requireAuth, handleAvatarUpload, asyncHandler(async (req, res) => {
  if (!req.file) {
    const error = new Error('请选择要上传的图片')
    error.statusCode = 400
    throw error
  }

  const user = await saveAvatarResource(req.user, req.file)

  res.json(ok(await hydrateUserPermissions(user), '头像上传成功'))
}))

/**
 * DELETE /api/profile/avatar
 * 删除当前用户头像并解除文件引用；仍被使用的文件继续保留，待绑定文件由统一清理任务处理。
 */
router.delete('/avatar', requireAuth, asyncHandler(async (req, res) => {
  const user = await saveAvatarResource(req.user, null)

  res.json(ok(await hydrateUserPermissions(user), '头像已删除'))
}))

/**
 * GET /api/profile/notifications
 * 获取当前用户通知偏好
 */
router.get('/notifications', requireAuth, asyncHandler(async (req, res) => {
  res.json(ok(req.user.toSafeJSON().notificationSettings))
}))

/**
 * PUT /api/profile/notifications
 * 更新当前用户通知偏好
 */
router.put('/notifications', requireAuth, asyncHandler(async (req, res) => {
  const input = parseBody(notificationSettingsSchema, req.body)
  // 单独更新已提交的通知开关，避免并发操作覆盖其他渠道的选择。
  const changes = Object.fromEntries(Object.entries(input).map(([key, value]) => ['notificationSettings.' + key, value]))
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: changes },
    { returnDocument: 'after' }
  )

  res.json(ok(user.toSafeJSON().notificationSettings, '通知设置已保存'))
}))

/**
 * PUT /api/profile/quick-actions
 * 保存当前用户的工作台快捷功能排序。只保留用户当前仍有权限访问的后台菜单路径，避免跨设备后出现无效入口。
 * @param {string[]} req.body.routes 快捷菜单路径，空数组表示主动清空
 * @returns {string[]} 已保存的可用路径，按请求顺序去重
 * @throws {Error} 未登录或参数非法时拒绝保存
 */
router.put('/quick-actions', requireAuth, asyncHandler(async (req, res) => {
  const input = parseBody(quickActionsSchema, req.body)
  const safeUser = await hydrateUserPermissions(req.user)
  const allowedPaths = new Set((safeUser.permissions?.flatMenus || [])
    .filter(menu => menu.enabled !== false && !menu.hidden && menu.routePath && menu.routePath !== '/console')
    .map(menu => menu.routePath))
  const routes = [...new Set(input.routes)].filter((routePath) => allowedPaths.has(routePath))

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { quickActions: routes, quickActionsConfigured: true } },
    { returnDocument: 'after' }
  )

  res.json(ok((await hydrateUserPermissions(user)).quickActions || [], '快捷功能已保存'))
}))

/**
 * GET /api/profile/login-records
 * 返回当前用户最近的登录会话记录，不暴露其他用户的登录信息。
 */
router.get('/login-records', requireAuth, asyncHandler(async (req, res) => {
  res.json(ok(await listMyLoginSessions(req.user._id, {
    ...req.query,
    currentSessionId: req.authSessionId
  })))
}))

router.get('/permission-requests', requireAuth, asyncHandler(async (req, res) => {
  const input = parseBody(permissionRequestQuerySchema, req.query)
  res.json(ok(await listPermissionRequests({
    ...input,
    userId: req.user._id.toString()
  })))
}))

router.get('/permission-request-roles', requireAuth, asyncHandler(async (req, res) => {
  res.json(ok(await listPermissionRequestRoles(req.user)))
}))

router.post('/permission-requests', requireAuth, asyncHandler(async (req, res) => {
  const input = parseBody(permissionRequestSchema, req.body)
  const request = await createPermissionRequest(req.user, input)
  res.status(201).json(ok(request, '权限申请已提交'))
}))

/**
 * PUT /api/profile/password
 * 修改密码
 */
router.put('/password', requireAuth, asyncHandler(async (req, res) => {
  const input = req.body.credential
    ? decryptCredential(req.body.credential, 'change-password')
    : parseBody(passwordUpdateSchema, req.body)
  const { oldPassword, newPassword } = parseBody(passwordUpdateSchema, input)

  // 验证原密码
  const user = await User.findById(req.user._id)
  const isValid = await bcrypt.compare(oldPassword, user.passwordHash)
  if (!isValid) {
    const error = new Error('原密码错误')
    error.statusCode = 400
    throw error
  }

  // 更新密码
  const passwordHash = await bcrypt.hash(newPassword, 12)
  await User.findByIdAndUpdate(req.user._id, {
    $set: {
      passwordHash,
      passwordChangedAt: new Date(),
      failedLoginCount: 0,
      lockedUntil: null
    },
    $inc: { tokenVersion: 1 }
  })

  res.json(ok(null, '密码修改成功'))
}))

router.get('/media-vault/status', requireAuth, asyncHandler(async (req, res) => {
  res.json(ok(await getMediaVaultStatus(req.user, req)))
}))

router.put('/media-vault/password', requireAuth, asyncHandler(async (req, res) => {
  const input = req.body.credential
    ? decryptCredential(req.body.credential, 'change-vault-password')
    : req.body
  const parsed = parseBody(vaultPasswordUpdateSchema, input)
  res.json(ok(await changeMediaVaultPassword(req.user, parsed, req), '密码箱密码已更新，旧的解锁状态已失效'))
}))

export default router
