import { Router } from 'express'
import { requireAdmin, requireAuth, requireSuperAdmin } from '#middlewares/auth.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { ok } from '#utils/apiResponse.js'
import { parseBody } from '#modules/content/validators/content.validator.js'
import { siteIconsSchema } from '../validators/siteIcons.validator.js'
import { getSiteIcons, updateSiteIcons } from '../services/siteIcons.service.js'

export const siteIconsRouter = Router()
siteIconsRouter.use(requireAuth, requireAdmin, requireSuperAdmin)

/** 读取图标设置，无参数，返回当前图标、预览地址和版本，普通账号返回 403。 */
siteIconsRouter.get('/', asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(ok(await getSiteIcons(true)))
}))

/** 提交两种图标身份和读取时的版本，成功返回最新配置，旧版本返回 409。 */
siteIconsRouter.put('/', asyncHandler(async (req, res) => {
  const input = parseBody(siteIconsSchema, req.body)
  res.json(ok(await updateSiteIcons(input, req.user), '站点图标已保存'))
}))
