import multer from 'multer'
import { Router } from 'express'
import { withResourceLocks } from '#modules/media/services/resourceLock.service.js'
import { MulterError } from 'multer'
import { requireAnyMenuAccess, requireAuth } from '#middlewares/auth.js'
import { ok } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import {
  createLedgerBook,
  listLedgerBooks,
  reorderLedgerBooks,
  updateLedgerBook
} from '#modules/ledger/services/ledgerBook.service.js'
import {
  createLedgerCategory,
  listLedgerCategories,
  updateLedgerCategory
} from '#modules/ledger/services/ledgerCategory.service.js'
import {
  batchUpdateLedgerEntries,
  createLedgerEntry,
  deleteLedgerEntry,
  listLedgerEntries,
  updateLedgerEntry
} from '#modules/ledger/services/ledgerEntry.service.js'
import { getLedgerDailyMatrix } from '#modules/ledger/services/ledgerDaily.service.js'
import { getLedgerInsights, getLedgerSummary } from '#modules/ledger/services/ledgerSummary.service.js'
import {
  commitLedgerImport,
  listLedgerImports,
  previewLedgerImport
} from '#modules/ledger/services/ledgerImport.service.js'
import {
  createLedgerMoment,
  deleteLedgerMoment,
  listLedgerMoments,
  updateLedgerMoment
} from '#modules/ledger/services/ledgerMoment.service.js'
import {
  ledgerBookCreateSchema,
  ledgerBookOrderSchema,
  ledgerBookUpdateSchema,
  ledgerCategoryCreateSchema,
  ledgerCategoryUpdateSchema,
  ledgerDailyQuerySchema,
  ledgerEntryBatchUpdateSchema,
  ledgerEntryCreateSchema,
  ledgerEntryQuerySchema,
  ledgerEntryUpdateSchema,
  ledgerImportPreviewSchema,
  ledgerImportQuerySchema,
  ledgerInsightsQuerySchema,
  ledgerMomentCreateSchema,
  ledgerMomentQuerySchema,
  ledgerMomentUpdateSchema,
  ledgerSummaryQuerySchema,
  parseBody
} from '#modules/ledger/validators/ledger.validator.js'

export const ledgerRouter = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 1
  }
})

function handleImportUpload(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (error instanceof MulterError) {
      error.statusCode = 400
      error.code = error.code || 'LEDGER_IMPORT_UPLOAD_ERROR'
      if (error.code === 'LIMIT_FILE_SIZE') {
        error.message = 'Excel 文件不能超过 8MB'
      } else if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
        error.message = '单次只能上传 1 个 Excel 文件'
      }
    }
    next(error)
  })
}

const canAccessLedger = requireAnyMenuAccess([
  '/console/ledger/overview',
  '/console/ledger/entries',
  '/console/ledger/daily',
  '/console/ledger/monthly',
  '/console/ledger/moments'
])
const canAccessLedgerOverview = requireAnyMenuAccess(['/console/ledger/overview'])
const canAccessLedgerEntries = requireAnyMenuAccess(['/console/ledger/entries', '/console/ledger/daily'])
const canAccessLedgerCategories = requireAnyMenuAccess(['/console/ledger/overview'])
const canAccessLedgerImports = requireAnyMenuAccess(['/console/ledger/overview'])
const canAccessLedgerDaily = requireAnyMenuAccess(['/console/ledger/daily', '/console/ledger/monthly'])
const canAccessLedgerMoments = requireAnyMenuAccess(['/console/ledger/moments'])

ledgerRouter.use(requireAuth)

/**
 * 按登录用户串行执行账本列表读取和账务写入，避免归档、排序与导入交错。
 * 接收已鉴权的路由处理器，返回 Express 中间件。异常交给统一错误处理并释放锁。
 * 与项目其他业务一致，此锁用于当前 PM2 单进程环境。
 */
function serializedLedgerHandler(handler) {
  return asyncHandler((req, res) =>
    withResourceLocks(['ledger:' + req.user._id], () => handler(req, res)))
}

ledgerRouter.get('/books', canAccessLedger, serializedLedgerHandler(async (req, res) => {
  res.json(ok(await listLedgerBooks(req.user._id, req.query)))
}))

ledgerRouter.post('/books', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerBookCreateSchema, req.body)
  res.status(201).json(ok(await createLedgerBook(req.user._id, input), '账本已创建'))
}))

ledgerRouter.patch('/books/order', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerBookOrderSchema, req.body)
  res.json(ok(await reorderLedgerBooks(req.user._id, input), '账本顺序已保存'))
}))

ledgerRouter.patch('/books/:id', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerBookUpdateSchema, req.body)
  res.json(ok(await updateLedgerBook(req.user._id, req.params.id, input), '账本已更新'))
}))

ledgerRouter.get('/categories', canAccessLedger, asyncHandler(async (req, res) => {
  res.json(ok(await listLedgerCategories(req.user._id, req.query)))
}))

ledgerRouter.post('/categories', canAccessLedgerCategories, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerCategoryCreateSchema, req.body)
  res.status(201).json(ok(await createLedgerCategory(req.user._id, input), '分类已创建'))
}))

ledgerRouter.patch('/categories/:id', canAccessLedgerCategories, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerCategoryUpdateSchema, req.body)
  res.json(ok(await updateLedgerCategory(req.user._id, req.params.id, input), '分类已更新'))
}))

ledgerRouter.get('/entries', canAccessLedgerEntries, asyncHandler(async (req, res) => {
  // 兼容旧版 Axios 默认的 tags[]=value 编码，同时统一为校验器使用的 tags 字段。
  const query = { ...req.query }
  if (query.tags === undefined && query['tags[]'] !== undefined) query.tags = query['tags[]']
  delete query['tags[]']
  const input = parseBody(ledgerEntryQuerySchema, query)
  res.json(ok(await listLedgerEntries(req.user._id, input)))
}))

ledgerRouter.post('/entries', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerEntryCreateSchema, req.body)
  res.status(201).json(ok(await createLedgerEntry(req.user._id, input), '流水已创建'))
}))

ledgerRouter.patch('/entries/batch', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerEntryBatchUpdateSchema, req.body)
  res.json(ok(await batchUpdateLedgerEntries(req.user._id, input), '流水已批量更新'))
}))

ledgerRouter.patch('/entries/:id', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerEntryUpdateSchema, req.body)
  res.json(ok(await updateLedgerEntry(req.user._id, req.params.id, input), '流水已更新'))
}))

ledgerRouter.delete('/entries/:id', canAccessLedgerEntries, serializedLedgerHandler(async (req, res) => {
  res.json(ok(await deleteLedgerEntry(req.user._id, req.params.id), '流水已删除'))
}))

ledgerRouter.get('/summary', canAccessLedgerOverview, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerSummaryQuerySchema, req.query)
  res.json(ok(await getLedgerSummary(req.user._id, input)))
}))

ledgerRouter.get('/insights', canAccessLedgerOverview, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerInsightsQuerySchema, req.query)
  res.json(ok(await getLedgerInsights(req.user._id, input)))
}))

ledgerRouter.get('/daily', canAccessLedgerDaily, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerDailyQuerySchema, req.query)
  res.json(ok(await getLedgerDailyMatrix(req.user._id, input)))
}))

ledgerRouter.get('/imports', canAccessLedgerImports, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerImportQuerySchema, req.query)
  res.json(ok(await listLedgerImports(req.user._id, input)))
}))

ledgerRouter.post('/imports/preview', canAccessLedgerImports, handleImportUpload, serializedLedgerHandler(async (req, res) => {
  const input = parseBody(ledgerImportPreviewSchema, req.body)
  res.json(ok(await previewLedgerImport(req.user._id, input, req.file), 'Excel 解析完成'))
}))

ledgerRouter.post('/imports/:id/commit', canAccessLedgerImports, serializedLedgerHandler(async (req, res) => {
  res.json(ok(await commitLedgerImport(req.user._id, req.params.id), '账本已按 Excel 同步'))
}))

ledgerRouter.get('/moments', canAccessLedgerMoments, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerMomentQuerySchema, req.query)
  res.json(ok(await listLedgerMoments(req.user._id, input)))
}))

ledgerRouter.post('/moments', canAccessLedgerMoments, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerMomentCreateSchema, req.body)
  res.status(201).json(ok(await createLedgerMoment(req.user._id, input), '重要记录已创建'))
}))

ledgerRouter.patch('/moments/:id', canAccessLedgerMoments, asyncHandler(async (req, res) => {
  const input = parseBody(ledgerMomentUpdateSchema, req.body)
  res.json(ok(await updateLedgerMoment(req.user._id, req.params.id, input), '重要记录已更新'))
}))

ledgerRouter.delete('/moments/:id', canAccessLedgerMoments, asyncHandler(async (req, res) => {
  res.json(ok(await deleteLedgerMoment(req.user._id, req.params.id), '重要记录已删除'))
}))
