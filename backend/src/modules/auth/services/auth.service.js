import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { USER_GENDERS, USER_STATUS } from '#constants/domain'
import { User } from '#modules/user/models/User.js'
import { signAccessToken } from '#utils/jwt.js'
import { createPermissionRequest, getAdminBaseRole, getVisitorRole, hydrateUserPermissions } from '#modules/rbac/services/rbac.service.js'
import { createLoginSession } from '#modules/auth/services/loginSession.service.js'
import { getSettings } from '#modules/settings/services/setting.service.js'

const MAX_FAILED_LOGIN_COUNT = 5
const LOGIN_LOCK_MS = 15 * 60 * 1000

function createHttpError(statusCode, code, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  error.code = code
  return error
}
function isLocked(user) {
  return user.lockedUntil && user.lockedUntil.getTime() > Date.now()
}

async function registerFailedLogin(user) {
  user.failedLoginCount = (user.failedLoginCount || 0) + 1

  if (user.failedLoginCount >= MAX_FAILED_LOGIN_COUNT) {
    user.lockedUntil = new Date(Date.now() + LOGIN_LOCK_MS)
  }

  await user.save()
}

async function registerSuccessfulLogin(user) {
  user.failedLoginCount = 0
  user.lockedUntil = null
  user.lastLoginAt = new Date()
  await user.save()
}

/**
 * 公开注册并按需发起角色申请，管理员建号走独立流程。
 * @param {object} input 经校验的注册资料和可选申请说明
 * @param {object} context 请求上下文，用于创建登录会话
 * @returns {Promise<object>} 登录信息及当前账号的有效菜单
 * @throws {Error} 站点关闭注册或注册时的权限申请时在创建账号前返回 403，邮箱重复返回 409
 */
export async function registerUser(input, context = {}) {
  // 已经打开的旧表单可能仍显示入口，最终以提交时的站点策略为准。
  const policy = await getSettings()
  if (policy.registrationEnabled === false) {
    throw createHttpError(403, 'REGISTRATION_DISABLED', '当前站点已关闭公开注册，请联系管理员创建账号')
  }
  if (input.permissionRequestReason && policy.registrationRoleRequestEnabled === false) {
    throw createHttpError(403, 'REGISTRATION_ROLE_REQUEST_DISABLED', '当前不允许注册时申请权限，请取消申请后重新提交')
  }
  const email = input.email.trim().toLowerCase()
  const exists = await User.exists({ email })

  if (exists) {
    throw createHttpError(409, 'EMAIL_EXISTS', '该邮箱已注册')
  }

  const visitorRole = await getVisitorRole()
  if (visitorRole?.status !== 'active' || visitorRole.isSuperAdmin) {
    throw createHttpError(403, 'REGISTRATION_ROLE_UNAVAILABLE', '新账号的默认角色暂不可用，请联系管理员')
  }
  // 申请目标被停用时先提示取消申请，避免创建了账号却向用户报告注册失败。
  const targetRole = input.permissionRequestReason ? await getAdminBaseRole() : null
  if (input.permissionRequestReason && (targetRole?.status !== 'active' || targetRole.isSuperAdmin)) {
    throw createHttpError(403, 'REGISTRATION_ROLE_REQUEST_DISABLED', '申请的角色暂不可用，请取消申请后重新提交')
  }
  const passwordHash = await bcrypt.hash(input.password, 12)
  const user = await User.create({
    username: input.username.trim(),
    email,
    passwordHash,
    gender: input.gender || USER_GENDERS.UNKNOWN,
    roles: [visitorRole._id]
  })

  if (targetRole) {
    await createPermissionRequest(user, {
      targetRoleId: targetRole._id.toString(),
      reason: input.permissionRequestReason
    })
  }

  const sessionId = randomUUID()
  const token = signAccessToken(user, { sessionId })
  await createLoginSession({ user, sessionId, req: context.req })

  return {
    token,
    user: await hydrateUserPermissions(user)
  }
}
export async function loginUser(input, context = {}) {
  const email = input.email.trim().toLowerCase()
  const user = await User.findOne({ email })

  if (!user) {
    throw createHttpError(401, 'INVALID_CREDENTIALS', '邮箱或密码不正确')
  }

  if (user.status === USER_STATUS.DISABLED) {
    throw createHttpError(403, 'USER_DISABLED', '账号已被禁用')
  }

  if (isLocked(user)) {
    throw createHttpError(423, 'ACCOUNT_LOCKED', '登录失败次数过多，请稍后再试')
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash)

  if (!passwordMatches) {
    await registerFailedLogin(user)
    throw createHttpError(401, 'INVALID_CREDENTIALS', '邮箱或密码不正确')
  }

  await registerSuccessfulLogin(user)

  const sessionId = randomUUID()
  const token = signAccessToken(user, { sessionId })
  await createLoginSession({ user, sessionId, req: context.req })

  return {
    token,
    user: await hydrateUserPermissions(user)
  }
}
