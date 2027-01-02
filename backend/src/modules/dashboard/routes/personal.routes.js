import { Router } from 'express'
import { z } from 'zod'
import { requireAuth, requireMenuAccess } from '#middlewares/auth.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { ok } from '#utils/apiResponse.js'
import { User } from '#modules/user/models/User.js'
import { captureToday, destinations, paths, personalSummary, widgets } from '../services/personal.service.js'
import { findPersonal } from '../services/personalSearch.service.js'

export const personalRouter = Router()
const workbench = requireMenuAccess('/console/workbench')
const preference = z.union([
  z.object({ reset: z.literal(true) }).strict(),
  z.object({
    order: z.array(z.enum(widgets)).max(widgets.length),
    hidden: z.array(z.enum(widgets)).max(widgets.length),
    quick: z.array(z.string().max(120)).max(12)
  }).strict()
])
const task = z.object({ title: z.string().trim().min(1).max(160), note: z.string().max(1000).optional() }).strict()

function parse(schema, value) {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  throw Object.assign(new Error('请核对输入内容和可用菜单'), { statusCode: 400 })
}

personalRouter.use(requireAuth, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})

personalRouter.get('/workbench', workbench, asyncHandler(async (req, res) => {
  res.json(ok(await personalSummary(req.user, req.rbacUser)))
}))

personalRouter.put('/workbench', workbench, asyncHandler(async (req, res) => {
  const input = parse(preference, req.body)
  if (!input.reset) {
    const allowed = new Set(destinations(req.rbacUser).map(row => row.path))
    if (input.quick.some(path => !allowed.has(path))) throw Object.assign(new Error('快捷入口已不可用，请刷新'), { statusCode: 409 })
    for (const key of ['order', 'hidden', 'quick']) input[key] = [...new Set(input[key])]
  }
  await User.updateOne({ _id: req.user._id }, input.reset
    ? { $unset: { workbenchPreferences: 1 } } : { $set: { workbenchPreferences: input } })
  res.json(ok({ saved: true }))
}))

personalRouter.post('/today', requireMenuAccess(paths.todos), asyncHandler(async (req, res) => {
  res.status(201).json(ok(await captureToday(req.user._id, parse(task, req.body))))
}))

personalRouter.get('/find', workbench, asyncHandler(async (req, res) => {
  const q = parse(z.string().trim().max(80), req.query.q || '')
  res.json(ok(await findPersonal(req.user._id, req.rbacUser, q)))
}))
