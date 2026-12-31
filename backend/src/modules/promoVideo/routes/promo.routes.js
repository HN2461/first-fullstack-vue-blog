import { Router } from 'express'
import { requireAuth, requireAdmin, requireMenuAccess } from '#middlewares/auth.js'
import { ok } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { resolveResourcePath } from '#modules/media/services/resourceStorage.service.js'
import { getResourceContentHeaders } from '#modules/media/utils/resourceResponse.util.js'
import { PROMO_ROUTE } from '../models/PromoChannel.js'
import { publicPromo, listEditions, addEdition, setCurrent, removeEdition } from '../services/promo.service.js'

export const promoAdmin = Router()
export const promoPublic = Router()

// 管理入口和公开入口完全分离，历史视频仅通过统一资源的管理员鉴权预览。
promoAdmin.use(requireAuth, requireAdmin, requireMenuAccess(PROMO_ROUTE))
promoAdmin.get('/', asyncHandler(async (req, res) => res.json(ok(await listEditions(req.query)))))
promoAdmin.post('/', asyncHandler(async (req, res) => {
  res.status(201).json(ok(await addEdition(req.body, req.user)))
}))
promoAdmin.put('/current', asyncHandler(async (req, res) => {
  await setCurrent(req.body, req.user)
  res.json(ok(null))
}))
promoAdmin.delete('/:id', asyncHandler(async (req, res) => {
  await removeEdition({ id: req.params.id, revision: req.body?.revision })
  res.json(ok(null))
}))

promoPublic.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
promoPublic.get('/', asyncHandler(async (_req, res) => res.json(ok(await publicPromo()))))
promoPublic.get('/:id/:slot', asyncHandler(async (req, res) => {
  const { media, allowDownload } = await publicPromo(req.params.id, req.params.slot)
  const path = await resolveResourcePath(media)
  res.set(getResourceContentHeaders(media, allowDownload && req.query.download === '1'))
  // 复用 sendFile 的单段、后缀范围及 416 处理，避免媒体读取时先缓存整个文件。
  res.sendFile(path, { dotfiles: 'allow', acceptRanges: true, cacheControl: false })
}))
