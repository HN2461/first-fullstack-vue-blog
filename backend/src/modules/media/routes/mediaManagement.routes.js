import { Router } from 'express'
import { z } from 'zod'
import { ok } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { parseBody } from '#modules/content/validators/content.validator.js'
import { RESOURCE_SCENES } from '../constants/resourceScenes.js'
import { settingSchema } from '#modules/settings/validators/setting.validator.js'
import { updateSettings } from '#modules/settings/services/setting.service.js'
import { requireSuperAdmin, requireMenuAccess } from '#middlewares/auth.js'
import { inspectMedia, listEvents, rebuildPreviews, recycleDuplicate, setLimit, storageOverview, uploadPolicies } from '../services/mediaMaintenance.service.js'
import { changeTag, listMarks, markMedia, readVersions, renameBatch, updateVersions } from '../services/mediaLibrary.service.js'
import { cleanupExpiredMediaUploads } from '../services/mediaUploadSession.service.js'
import { listResourceTrash } from '../services/media.service.js'
import { auditBuiltins } from '../services/builtinCatalog.service.js'
import { invalidateMediaStorageUsageCache } from '../services/mediaStorage.service.js'

const id = z.string().regex(/^[0-9a-f]{24}$/, '资源编号不正确')
const positive = z.coerce.number().int().min(1)
const page = { page: positive.default(1), pageSize: positive.max(100).default(20) }
const quota = z.number().int().min(0).max(1048576)
const settings = settingSchema.pick({ mediaAllowedExtensions: true, mediaMaxFileSizeMB: true, mediaMaxFilesPerUpload: true }).extend({
  mediaSceneLimits: z.object(Object.fromEntries(
    Object.entries(RESOURCE_SCENES).filter(([key]) => key !== 'admin-library')
      .map(([key, rule]) => [key, positive.max(rule.maxBytes / 1024 / 1024).optional()])
  )).strict().optional(),
  mediaThumbnailSize: z.number().int().min(128).max(1280).optional(),
  mediaThumbnailQuality: z.number().int().min(40).max(95).optional(),
  mediaPrebuildThumbnail: z.boolean().optional(),
  mediaRetryCount: z.number().int().min(0).max(5).optional(),
  mediaConcurrency: z.number().int().min(1).max(20).optional(),
  mediaSessionHours: z.number().int().min(1).max(168).optional()
}).strict()

export const maintenanceRouter = Router()
maintenanceRouter.use(requireMenuAccess('/console/manage/media-maintenance'), requireSuperAdmin)
maintenanceRouter.get('/builtins', asyncHandler(async (_req, res) => {
  res.json(ok(await auditBuiltins()))
}))
maintenanceRouter.get('/storage', asyncHandler(async (req, res) => {
  res.json(ok(await storageOverview(req.query.refresh === 'true')))
}))
maintenanceRouter.get('/policies', asyncHandler(async (_req, res) => {
  res.json(ok(await uploadPolicies()))
}))
maintenanceRouter.patch('/settings', asyncHandler(async (req, res) => {
  await updateSettings(parseBody(settings, req.body), req.user)
  res.json(ok({ saved: true }))
}))
maintenanceRouter.put('/retention', asyncHandler(async (req, res) => {
  const { days } = parseBody(z.object({ days: z.union([z.literal(0), z.number().int().min(7).max(365)]) }).strict(), req.body)
  // 每次重新设置时从当前时间起算，不追溯已有回收记录。
  await updateSettings({ mediaTrashPolicy: { days, since: new Date() } }, req.user)
  res.json(ok({ days }))
}))
maintenanceRouter.put('/quota/:id', asyncHandler(async (req, res) => {
  const input = parseBody(z.object({ capacityMB: quota, dailyMB: quota, dailyFiles: quota }).strict(), req.body)
  res.json(ok(await setLimit(parseBody(id, req.params.id), input)))
}))
maintenanceRouter.get('/events', asyncHandler(async (req, res) => {
  res.json(ok(await listEvents(parseBody(z.object({ ...page, action: z.string().max(40).optional() }), req.query))))
}))
maintenanceRouter.get('/inspect/:mode', asyncHandler(async (req, res) => {
  const mode = parseBody(z.enum(['references', 'duplicates', 'similar', 'files']), req.params.mode)
  res.json(ok(await inspectMedia(mode)))
}))
maintenanceRouter.post('/duplicates/recycle', asyncHandler(async (req, res) => {
  const input = parseBody(z.object({ id, keep: id }).strict(), req.body)
  res.json(ok(await recycleDuplicate(input.id, input.keep, req.user)))
}))
maintenanceRouter.post('/rebuild', asyncHandler(async (req, res) => {
  const result = await rebuildPreviews(parseBody(z.array(id).min(1).max(50), req.body.ids))
  invalidateMediaStorageUsageCache()
  res.json(ok(result))
}))
maintenanceRouter.post('/expired-uploads', asyncHandler(async (_req, res) => {
  const removed = await cleanupExpiredMediaUploads()
  invalidateMediaStorageUsageCache()
  res.json(ok({ removed }))
}))

export const libraryRouter = Router()
libraryRouter.use(requireMenuAccess('/console/manage/media'))
libraryRouter.post('/batch-rename', asyncHandler(async (req, res) => {
  const input = parseBody(z.object({
    ids: z.array(id).min(1).max(100), prefix: z.string().trim().min(1).max(80).regex(/^[^\\/<>:"|?*\x00-\x1f]+$/),
    start: z.number().int().min(1).max(99999)
  }).strict(), req.body)
  res.json(ok(await renameBatch(req.user, input)))
}))
libraryRouter.get('/marks', asyncHandler(async (req, res) => {
  res.json(ok(await listMarks(req.user)))
}))
libraryRouter.patch('/tags', asyncHandler(async (req, res) => {
  const input = parseBody(z.object({ from: z.string().trim().min(1).max(24), to: z.string().trim().max(24) }), req.body)
  res.json(ok(await changeTag(req.user, input)))
}))
libraryRouter.patch('/marks/:id', asyncHandler(async (req, res) => {
  const input = parseBody(z.object({
    used: z.literal(true).optional(),
    favorite: z.boolean().optional(),
    tags: z.array(z.string().trim().min(1).max(24)).max(15).optional()
  }).strict(), req.body)
  res.json(ok(await markMedia(req.user, parseBody(id, req.params.id), input)))
}))
libraryRouter.get('/versions/:id', asyncHandler(async (req, res) => {
  res.json(ok(await readVersions(req.user, parseBody(id, req.params.id))))
}))
libraryRouter.post('/versions/:id', asyncHandler(async (req, res) => {
  const input = parseBody(z.discriminatedUnion('action', [
    z.object({ action: z.literal('add'), mediaId: id, note: z.string().trim().max(120).optional() }),
    z.object({ action: z.literal('restore'), mediaId: id }),
    z.object({ action: z.literal('unlink') })
  ]), req.body)
  res.json(ok(await updateVersions(req.user, parseBody(id, req.params.id), input)))
}))

// 仅接收回收站自己的过滤条件，不让请求参数替换服务端可见范围。
export const trashListHandler = asyncHandler(async (req, res) => {
  const input = parseBody(z.object({
    ...page, keyword: z.string().max(200).optional(), fileClass: z.string().max(30).optional(),
    category: z.string().max(100).optional(), categoryId: id.optional(),
    start: z.string().datetime().optional(), end: z.string().datetime().optional(),
    workspace: z.enum(['folders', 'all', 'vault']).default('folders'),
    sort: z.enum(['time', 'size']).default('time')
  }), req.query)
  res.json(ok(await listResourceTrash(input, req.user)))
})
