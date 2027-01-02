import { recentOperations } from '#modules/operations/services/operationHistory.service.js'
import { maintenanceRouter, libraryRouter, trashListHandler } from '#modules/media/routes/mediaManagement.routes.js'
import { appendBuiltinFolders, queryMediaCatalog } from '#modules/media/services/builtinMedia.service.js'
import { readBuiltin } from '#modules/media/services/builtinCatalog.service.js'
import { getResourceStorageAreas } from '#modules/media/services/resourceStorage.service.js'
import { articleRevisionRouter } from '#modules/content/routes/articleRevision.routes.js'
import fs from 'node:fs'
import multer from 'multer'
import { Router } from 'express'
import { MulterError } from 'multer'
import { requireAdmin, requireAnyMenuAccess, requireAuth, requireMenuAccess, requireSuperAdmin } from '#middlewares/auth.js'
import { batchDeleteArticles, batchPermanentDeleteArticles, batchRestoreArticles, batchUpdateArticleStatus, createArticle, deleteArticle, emptyTrash, getArticleById, listArticles, listDeletedArticles, permanentDeleteArticle, publishArticle, restoreArticle, updateArticle, updateArticleStatus } from '#modules/content/services/article.service.js'
import { batchUpdateArticleMeta, batchUpdateArticleTitles, listArticleTitlePreview } from '#modules/content/services/articleBatch.service.js'
import { reorderCategoryArticles } from '#modules/content/services/articleOrder.service.js'
import { batchDeleteCategories, batchUpdateCategoryStatus, createCategory, deleteCategory, listCategories, listCategoryArticles, listCategoryTree, moveArticleCategory, moveArticlesCategory, moveCategoryBranch, updateCategory } from '#modules/content/services/category.service.js'
import { batchDeleteAdminUsers, batchReviewComments, batchUpdateUserRoles, batchUpdateUserStatus, createAdminUser, deleteAdminUser, listAdminComments, listUsers, reviewComment, updateUserGender, updateUserRemark, updateUserRoles, updateUserStatus } from '#modules/interaction/services/comment.service.js'
import { createPasswordResetLink, deletePasswordResetRecord, listPasswordResetRecords, resetPasswordDirectly, revokePasswordResetLink } from '#modules/passwordReset/services/passwordReset.service.js'
import { directPasswordResetSchema, passwordResetCredentialSchema, passwordResetLinkCreateSchema } from '#modules/passwordReset/validators/passwordReset.validator.js'
import { createMediaCategory, deleteMediaCategory, listMediaCategories, updateMediaCategory } from '#modules/media/services/mediaCategory.service.js'
import { batchDeleteMedia, batchPermanentDeleteMedia, batchRestoreMedia, deleteMedia, emptyMediaTrash, getMediaContent, getMediaDeleteRisk, getMediaReferences, getUploadSubdir, moveMediaCategories, moveMediaCategory, permanentDeleteMedia, renameMedia, restoreMedia } from '#modules/media/services/media.service.js'
import { getMediaStorageUsage, invalidateMediaStorageUsageCache } from '#modules/media/services/mediaStorage.service.js'
import { clearMediaThumbnailCache, getMediaThumbnailCacheOverview } from '#modules/media/services/mediaThumbnail.service.js'
import { attachMediaVaultAccess, changeMediaVaultPassword, getMediaVaultStatus, lockMediaVault, setupMediaVault, unlockMediaVault } from '#modules/media/services/mediaVault.service.js'
import { handleMediaUpload } from '#modules/media/handlers/mediaUpload.handler.js'
import { clearSuspectedUntrackedMedia, clearUnreferencedAvatarFiles, getUnregisteredMediaFileDetail, listUnregisteredMediaFiles, registerUntrackedMedia } from '#modules/media/services/mediaInventory.service.js'
import { saveMonitorPolicy, monitorPolicySchema } from '#modules/operations/services/monitorPolicy.service.js'
import { getMonitorOverview } from '#modules/operations/services/monitor.service.js'
import { batchDeleteAnnouncements, batchToggleAnnouncement, createAnnouncement, deleteAnnouncement, getAnnouncementById, listAnnouncements, updateAnnouncement } from '#modules/notification/services/notification.service.js'
import { createProjectTimelineRecord, exportProjectTimelineRecords, importProjectTimelinePayloads, importProjectTimelineRecords, listProjectTimelineRecords, updateProjectTimelineRecord } from '#modules/projectTimeline/services/projectTimeline.service.js'
import { getSettings, siteSettingsOnly, updateSettings } from '#modules/settings/services/setting.service.js'
import { getHomeGallery, updateHomeGallery } from '#modules/settings/services/homeGallery.service.js'
import { homeGallerySchema } from '#modules/settings/validators/homeGallery.validator.js'
import { weatherGallerySchema } from '#modules/settings/validators/weatherGallery.validator.js'
import { getWeatherGallery, updateWeatherGallery } from '#modules/settings/services/weatherGallery.service.js'
import { getAdminDashboardContext, getAdminStats } from '#modules/dashboard/services/stats.service.js'
import { getMediaUploadRules } from '#modules/media/services/uploadPolicy.service.js'
import { getMediaFileExtension, isMediaExtensionAllowed } from '#modules/media/constants/mediaUpload.constants.js'
import { batchDeleteTags, batchUpdateTagStatus, createTag, deleteTag, listTags, updateTag } from '#modules/content/services/tag.service.js'
import { MAX_IMPORT_FILES, buildArticleImportTemplate, commitMarkdownArticleImport, previewMarkdownArticleImport } from '#modules/content/services/articleImport.service.js'
import { importDocumentArticle } from '#modules/content/services/documentArticleImport.service.js'
import { saveArticleReview } from '#modules/content/services/articleReview.service.js'
import { buildArticleExportHeaders, exportArticlesAsMarkdownZip } from '#modules/content/services/articleExport.service.js'
import { assertArticlePublishable } from '#modules/content/services/articleContent.service.js'
import { ok, fail } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { clearAuthCookie, decryptCredential } from '#utils/authSecurity.js'
import { buildSafeStoredFilename } from '#utils/uploadFilename.js'
import { articleBatchMetaSchema, articleBatchTitleSchema, articleCategoryBatchMoveSchema, articleCategoryMoveSchema, articleExportSchema, articleReorderSchema, articleSchema, articleStatusBatchSchema, articleTitlePreviewSchema, categoryMoveSchema, categorySchema, categoryUpdateSchema, commentReviewBatchSchema, documentArticleImportSchema, idBatchSchema, parseBody, statusBatchSchema, tagSchema } from '#modules/content/validators/content.validator.js'
import { userCreateSchema, userGenderSchema, userRemarkSchema, userRoleAssignSchema } from '#modules/rbac/validators/rbac.validator.js'
import { settingSchema } from '#modules/settings/validators/setting.validator.js'
import { projectTimelineCreateSchema, projectTimelineExportQuerySchema, projectTimelineImportSchema, projectTimelineUpdateSchema } from '#modules/projectTimeline/validators/projectTimeline.validator.js'
import { mediaCategoryBatchMoveSchema, mediaCategoryMoveSchema, mediaRegisterUntrackedSchema, mediaRenameSchema } from '#modules/media/validators/media.validator.js'
import { archiveCustomFestival, listCustomFestivals, restoreCustomFestival, saveCustomFestival, syncHolidayYear, updateCustomFestival } from '#modules/festival/services/festival.service.js'
import { z } from 'zod'
import { getBusinessDate } from '#utils/businessDate.js'
import { partialObjectSchema } from '#utils/zodUpdateSchema.js'
import { listLoginSessions, revokeLoginSession } from '#modules/auth/services/loginSession.service.js'

export const adminRouter = Router()

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const uploadDir = getResourceStorageAreas().find((area) => area.temporary).path
    fs.mkdirSync(uploadDir, { recursive: true })
    cb(null, uploadDir)
  },
  filename(req, file, cb) {
    const safeName = buildSafeStoredFilename(file.originalname)
    cb(null, `${Date.now()}-${safeName}`)
  }
})

const ABSOLUTE_MAX_MEDIA_FILES = 20
const ABSOLUTE_MAX_MEDIA_FILE_SIZE_MB = 1024

const upload = multer({
  storage,
  limits: {
    fileSize: ABSOLUTE_MAX_MEDIA_FILE_SIZE_MB * 1024 * 1024
  }
})

const articleImportUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024,
    files: MAX_IMPORT_FILES
  }
})

// 项目台账按月批量导入，上传解析和路由允许的文件数必须一致。
const PROJECT_TIMELINE_MAX_IMPORT_FILES = 31

const projectTimelineImportUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 512 * 1024,
    files: PROJECT_TIMELINE_MAX_IMPORT_FILES
  }
})

const uploadProjectTimelineBatch = projectTimelineImportUpload.array('files', PROJECT_TIMELINE_MAX_IMPORT_FILES)

function handleProjectTimelineBatchUpload(req, res, next) {
  uploadProjectTimelineBatch(req, res, (error) => {
    if (error instanceof MulterError && error.code === 'LIMIT_FILE_COUNT') {
      error.statusCode = 400
      error.message = `单次最多导入 ${PROJECT_TIMELINE_MAX_IMPORT_FILES} 个 JSON 文件`
    }
    next(error)
  })
}

function getUploadedFiles(req) {
  if (Array.isArray(req.files)) {
    return req.files
  }

  return [
    ...(req.files?.files || []),
    ...(req.files?.file || [])
  ]
}

async function cleanupUploadedFiles(files = []) {
  await Promise.all(files.map(async (file) => {
    if (!file?.path) return

    try {
      await fs.promises.unlink(file.path)
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error
      }
    }
  }))
}

function createUploadValidationError(message, code) {
  const error = new Error(message)
  error.statusCode = 400
  error.code = code
  return error
}

adminRouter.use(requireAuth, requireAdmin)

const canAccessArticles = requireMenuAccess('/console/manage/articles')
const canAccessArticleImport = requireMenuAccess('/console/manage/articles/import')
const canAccessCategories = requireMenuAccess('/console/manage/categories')
const canAccessCategoryMigration = requireAnyMenuAccess(['/console/manage/categories', '/console/manage/migration'])
const canAccessComments = requireMenuAccess('/console/manage/comments')
const canAccessMedia = requireMenuAccess('/console/manage/media')
const canAccessArticleCategoryMigration = requireAnyMenuAccess(['/console/manage/articles', '/console/manage/migration'])
const canAccessMonitor = requireMenuAccess('/console/manage/monitor')
const canAccessNotifications = requireMenuAccess('/console/manage/notifications')
const canAccessProjectTimeline = requireMenuAccess('/console/manage/project-timeline')
const canAccessSettings = requireMenuAccess('/console/manage/settings')
const canAccessTags = requireMenuAccess('/console/manage/tags')
const canAccessTrash = requireMenuAccess('/console/manage/trash')
const canAccessUsers = requireMenuAccess('/console/manage/users')
const canAccessOnlineUsers = requireMenuAccess('/console/manage/online-users')

adminRouter.use('/articles/import', canAccessArticleImport)
adminRouter.use('/articles', (req, res, next) => {
  // 回收站的列表和操作属于同一授权，不要求另开文章编辑菜单。
  if (/^\/(?:trash(?:\/|$)|[a-f\d]{24}\/(?:restore|permanent)\/?$)/i.test(req.path)) {
    return canAccessTrash(req, res, next)
  }
  if (req.path.startsWith('/import')) {
    next()
    return
  }

  if (req.path === '/category/batch' || /^\/[^/]+\/category$/.test(req.path)) {
    next()
    return
  }

  canAccessArticles(req, res, next)
})
adminRouter.use('/comments', canAccessComments)
adminRouter.use('/media-maintenance', maintenanceRouter)
adminRouter.use('/media-library', libraryRouter)
const canManageTrash = requireMenuAccess('/console/manage/media-trash')
const canManageFolders = requireMenuAccess('/console/manage/media-categories')
const canCreateFolder = requireAnyMenuAccess(['/console/manage/media', '/console/manage/media-categories'])
adminRouter.use('/media', (req, res, next) => {
  // 回收站列表和所有单条、批量操作共用独立授权，不依赖文章回收站。
  if (/^\/(?:trash(?:\/|$)|[^/]+\/(?:restore|permanent)\/?$)/i.test(req.path)) return canManageTrash(req, res, next)
  if (['GET', 'HEAD'].includes(req.method) && /^\/(statistics\/?)?$/.test(req.path) &&
    (req.query.deleted === 'true' || req.query.scope === 'trash')) return canManageTrash(req, res, next)
  // 资源页保留文件夹读取和快速新建，编辑与删除须单独拥有分类管理权限。
  if (/^\/categories\/?$/i.test(req.path) && ['GET', 'HEAD', 'POST'].includes(req.method)) return canCreateFolder(req, res, next)
  if (/^\/categories\/[^/]+\/?$/i.test(req.path) && ['PATCH', 'DELETE'].includes(req.method)) return canManageFolders(req, res, next)
  return canAccessMedia(req, res, next)
})
adminRouter.use('/media', (req, _res, next) => {
  attachMediaVaultAccess(req).then(() => next()).catch(next)
})
adminRouter.use('/monitor', canAccessMonitor)
adminRouter.get('/monitor/operations', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await recentOperations(req.query)))
}))
adminRouter.use('/announcements', canAccessNotifications)
adminRouter.use('/project-timeline', canAccessProjectTimeline)
adminRouter.use('/settings', requireSuperAdmin)
adminRouter.use('/stats', requireMenuAccess('/console'))
adminRouter.use('/dashboard', requireMenuAccess('/console'))
adminRouter.get('/article-options/categories', canAccessArticles, asyncHandler(async (req, res) => {
  const result = await listCategories(req.query)
  res.json(ok({ ...result, items: result.items.map(({ id, name, parent, slug, status, isSystem, sortOrder }) =>
    ({ id, name, parent, slug, status, isSystem, sortOrder })) }))
}))

adminRouter.get('/article-options/tags', canAccessArticles, asyncHandler(async (req, res) => {
  const result = await listTags(req.query)
  res.json(ok({ ...result, items: result.items.map(({ id, name, slug, color }) => ({ id, name, slug, color })) }))
}))

adminRouter.use('/tags', canAccessTags)
adminRouter.use('/users', canAccessUsers)
adminRouter.use('/online-users', canAccessOnlineUsers)

adminRouter.get('/categories', canAccessCategories, asyncHandler(async (req, res) => {
  res.json(ok(await listCategories(req.query)))
}))

adminRouter.get('/categories/tree', canAccessCategoryMigration, asyncHandler(async (req, res) => {
  res.json(ok(await listCategoryTree(req.query)))
}))

adminRouter.post('/categories', canAccessCategoryMigration, asyncHandler(async (req, res) => {
  const input = parseBody(categorySchema, req.body)
  const category = await createCategory(input)
  res.status(201).json(ok(category, '分类已创建'))
}))

adminRouter.post('/categories/batch/status', canAccessCategories, asyncHandler(async (req, res) => {
  const input = parseBody(statusBatchSchema, req.body)
  const result = await batchUpdateCategoryStatus(input.ids, input.status)
  res.json(ok(result, `已更新 ${result.updatedCount} 个分类`))
}))

adminRouter.post('/categories/batch/delete', canAccessCategories, asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchDeleteCategories(input.ids)
  res.json(ok(result, `已删除 ${result.deletedCount} 个分类`))
}))

adminRouter.get('/categories/:id/articles', canAccessCategoryMigration, asyncHandler(async (req, res) => {
  res.json(ok(await listCategoryArticles(req.params.id, req.query)))
}))

adminRouter.patch('/categories/:id', canAccessCategoryMigration, asyncHandler(async (req, res) => {
  const input = parseBody(categoryUpdateSchema, req.body)
  const category = await updateCategory(req.params.id, input)
  res.json(ok(category, '分类已更新'))
}))

adminRouter.delete('/categories/:id', canAccessCategoryMigration, asyncHandler(async (req, res) => {
  const result = await deleteCategory(req.params.id)
  res.json(ok(result, '分类已删除'))
}))

adminRouter.post('/categories/:id/move', canAccessCategoryMigration, asyncHandler(async (req, res) => {
  const input = parseBody(categoryMoveSchema, req.body)
  const category = await moveCategoryBranch(req.params.id, input.targetParentId)
  if (input.sortOrder !== undefined) {
    const updated = await updateCategory(req.params.id, {
      sortOrder: input.sortOrder
    })
    res.json(ok(updated, '分类位置已更新'))
    return
  }
  res.json(ok(category, '分类位置已更新'))
}))

adminRouter.post('/articles/:id/category', canAccessArticleCategoryMigration, asyncHandler(async (req, res) => {
  const input = parseBody(articleCategoryMoveSchema, req.body)
  const article = await moveArticleCategory(req.params.id, input.targetCategoryId)
  res.json(ok(article, '文章分类已更新'))
}))

adminRouter.post('/articles/category/batch', canAccessArticleCategoryMigration, asyncHandler(async (req, res) => {
  const input = parseBody(articleCategoryBatchMoveSchema, req.body)
  const result = await moveArticlesCategory(input.articleIds, input.targetCategoryId)
  res.json(ok(result, `已迁移 ${result.movedCount} 篇文章`))
}))

adminRouter.get('/tags', asyncHandler(async (req, res) => {
  res.json(ok(await listTags(req.query)))
}))

adminRouter.get('/project-timeline', asyncHandler(async (req, res) => {
  res.json(ok(await listProjectTimelineRecords(req.query)))
}))

adminRouter.post('/project-timeline', asyncHandler(async (req, res) => {
  const input = parseBody(projectTimelineCreateSchema, req.body)
  const record = await createProjectTimelineRecord(input, req.user)
  res.status(201).json(ok(record, '项目记录已新增'))
}))

adminRouter.patch('/project-timeline/:id', asyncHandler(async (req, res) => {
  const input = parseBody(projectTimelineUpdateSchema, req.body)
  const record = await updateProjectTimelineRecord(req.params.id, input)
  res.json(ok(record, '项目记录已更新'))
}))

adminRouter.get('/project-timeline/export', asyncHandler(async (req, res) => {
  const input = parseBody(projectTimelineExportQuerySchema, req.query)
  const payload = await exportProjectTimelineRecords(input)
  const filename = `project-timeline-${payload.date}.json`
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(JSON.stringify(payload, null, 2))
}))

adminRouter.post('/project-timeline/import', projectTimelineImportUpload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file?.buffer) {
    const error = new Error('请上传项目记录 JSON 文件')
    error.statusCode = 400
    error.code = 'PROJECT_TIMELINE_IMPORT_FILE_REQUIRED'
    throw error
  }

  let payload
  try {
    payload = JSON.parse(req.file.buffer.toString('utf8'))
  } catch {
    const error = new Error('项目记录文件不是有效 JSON')
    error.statusCode = 400
    error.code = 'PROJECT_TIMELINE_IMPORT_JSON_INVALID'
    throw error
  }

  const input = parseBody(projectTimelineImportSchema, payload)
  const result = await importProjectTimelineRecords(input, req.user)
  res.json(ok(result, `导入完成：新增 ${result.inserted} 条，已存在 ${result.duplicated} 条`))
}))

adminRouter.post('/project-timeline/import-batch', handleProjectTimelineBatchUpload, asyncHandler(async (req, res) => {
  if (!req.files?.length) {
    const error = new Error('请上传项目记录 JSON 文件')
    error.statusCode = 400
    error.code = 'PROJECT_TIMELINE_IMPORT_FILE_REQUIRED'
    throw error
  }

  const imports = req.files.map((file) => {
    let payload
    try {
      payload = JSON.parse(file.buffer.toString('utf8'))
    } catch {
      const error = new Error(`${file.originalname} 不是有效 JSON`)
      error.statusCode = 400
      error.code = 'PROJECT_TIMELINE_IMPORT_JSON_INVALID'
      throw error
    }

    return {
      filename: file.originalname,
      input: parseBody(projectTimelineImportSchema, payload)
    }
  })

  const result = await importProjectTimelinePayloads(imports, req.user)
  res.json(ok(result, `批量导入完成：新增 ${result.inserted} 条，已存在 ${result.duplicated} 条`))
}))

adminRouter.post('/tags', asyncHandler(async (req, res) => {
  const input = parseBody(tagSchema, req.body)
  const tag = await createTag(input)
  res.status(201).json(ok(tag, '标签已创建'))
}))

adminRouter.post('/tags/batch/status', asyncHandler(async (req, res) => {
  const input = parseBody(statusBatchSchema, req.body)
  const result = await batchUpdateTagStatus(input.ids, input.status)
  res.json(ok(result, `已更新 ${result.updatedCount} 个标签`))
}))

adminRouter.post('/tags/batch/delete', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchDeleteTags(input.ids)
  res.json(ok(result, `已删除 ${result.deletedCount} 个标签`))
}))

adminRouter.patch('/tags/:id', asyncHandler(async (req, res) => {
  const tag = await updateTag(req.params.id, req.body)
  res.json(ok(tag, '标签已更新'))
}))

adminRouter.delete('/tags/:id', asyncHandler(async (req, res) => {
  const result = await deleteTag(req.params.id)
  res.json(ok(result, '标签已删除'))
}))

adminRouter.get('/articles', asyncHandler(async (req, res) => {
  res.json(ok(await listArticles(req.query)))
}))

adminRouter.patch('/articles/:id/review-settings', asyncHandler(async (req, res) => {
  res.json(ok(await saveArticleReview(req.params.id, req.body, req.user._id), '阅读范围和复核设置已保存'))
}))

adminRouter.get('/articles/import/template', asyncHandler(async (req, res) => {
  const template = buildArticleImportTemplate()
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="knowledge-article-ai-template.md"')
  res.send(template)
}))

adminRouter.post('/articles/import/preview', (req, res, next) => {
  articleImportUpload.fields([
    { name: 'files', maxCount: MAX_IMPORT_FILES },
    { name: 'file', maxCount: 1 }
  ])(req, res, async (error) => {
    if (error) {
      if (error instanceof MulterError) {
        error.statusCode = 400
        error.code = error.code || 'IMPORT_UPLOAD_ERROR'
        if (error.code === 'LIMIT_FILE_SIZE') {
          error.message = '单个 Markdown 文件不能超过 1MB'
        } else if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
          error.message = `单次最多导入 ${MAX_IMPORT_FILES} 个 Markdown 文件`
        }
      }
      next(error)
      return
    }

    try {
      const result = await previewMarkdownArticleImport(getUploadedFiles(req))
      res.json(ok(result, 'Markdown 解析完成'))
    } catch (handlerError) {
      next(handlerError)
    }
  })
})

adminRouter.post('/articles/import/commit', asyncHandler(async (req, res) => {
  const result = await commitMarkdownArticleImport(req.body, req.user)
  res.status(201).json(ok(result, `已导入 ${result.successCount} 篇文章`))
}))

adminRouter.get('/articles/export/markdown', asyncHandler(async (req, res) => {
  const input = parseBody(articleExportSchema, req.query)
  const result = await exportArticlesAsMarkdownZip(input)
  const headers = buildArticleExportHeaders(result.filename)
  Object.entries(headers).forEach(([key, value]) => res.setHeader(key, value))
  res.setHeader('X-Article-Export-Total', String(result.total))
  await result.writeTo(res)
}))

adminRouter.post('/articles/import/document', (req, res, next) => {
  upload.single('file')(req, res, async (error) => {
    if (error) {
      if (error instanceof MulterError && error.code === 'LIMIT_FILE_SIZE') {
        error.statusCode = 400
        error.message = `Word 文档不能超过 ${ABSOLUTE_MAX_MEDIA_FILE_SIZE_MB}MB`
      }
      next(error)
      return
    }

    try {
      if (!req.file) {
        throw createUploadValidationError('请选择要导入的 Word 文档', 'DOCUMENT_FILE_REQUIRED')
      }

      const rules = await getMediaUploadRules()
      if (req.file.size > rules.maxFileSizeMB * 1024 * 1024) {
        throw createUploadValidationError(`Word 文档不能超过 ${rules.maxFileSizeMB}MB`, 'DOCUMENT_FILE_SIZE_LIMIT')
      }
      if (!isMediaExtensionAllowed(req.file.originalname, rules.allowedExtensions)) {
        throw createUploadValidationError('当前上传设置不允许 .docx 文件', 'DOCUMENT_EXTENSION_NOT_ALLOWED')
      }

      let tags = []
      try {
        tags = req.body.tags ? JSON.parse(req.body.tags) : []
      } catch {
        throw createUploadValidationError('标签参数格式不正确', 'DOCUMENT_TAGS_INVALID')
      }

      const input = parseBody(documentArticleImportSchema, {
        title: req.body.title,
        summary: req.body.summary,
        category: req.body.category || null,
        tags
      })
      const result = await importDocumentArticle(req.file, input, req.user)
      res.status(201).json(ok(result, 'Word 文档已导入为文章草稿'))
    } catch (handlerError) {
      await cleanupUploadedFiles(req.file ? [req.file] : [])
      next(handlerError)
    }
  })
})

adminRouter.post('/articles', asyncHandler(async (req, res) => {
  const input = parseBody(articleSchema, req.body)
  if (input.status === 'published') {
    // 新建接口也可能直接携带 published，必须与显式发布接口执行同一套完整性校验。
    assertArticlePublishable(input)
  }
  const article = await createArticle(input, req.user)
  res.status(201).json(ok(article, '文章已创建'))
}))

adminRouter.post('/articles/reorder', canAccessArticleCategoryMigration, asyncHandler(async (req, res) => {
  const input = parseBody(articleReorderSchema, req.body)
  const result = await reorderCategoryArticles(input.categoryId, input.items)
  res.json(ok(result, `已更新 ${result.updatedCount} 篇文章的目录顺序`))
}))

adminRouter.use('/articles', articleRevisionRouter)

adminRouter.get('/articles/:id', asyncHandler(async (req, res) => {
  res.json(ok(await getArticleById(req.params.id)))
}))

adminRouter.patch('/articles/:id', asyncHandler(async (req, res) => {
  const input = parseBody(articleSchema, req.body)
  const article = await updateArticle(req.params.id, input, req.user, {
    draftOnly: req.body.status === 'draft', token: req.body.token
  })
  res.json(ok(article, '文章已保存'))
}))

adminRouter.patch('/articles/:id/status', asyncHandler(async (req, res) => {
  const article = await updateArticleStatus(req.params.id, req.body.status, req.user)
  res.json(ok(article, '文章状态已更新'))
}))

adminRouter.post('/articles/batch/status', asyncHandler(async (req, res) => {
  const input = parseBody(articleStatusBatchSchema, req.body)
  const result = await batchUpdateArticleStatus(input.ids, input.status, req.user)
  res.json(ok(result, `已更新 ${result.updatedCount} 篇文章`))
}))

adminRouter.post('/articles/batch/meta', asyncHandler(async (req, res) => {
  const input = parseBody(articleBatchMetaSchema, req.body)
  const result = await batchUpdateArticleMeta(input.ids, input, req.user)
  res.json(ok(result, `已处理 ${result.updatedCount} 篇文章`))
}))

adminRouter.post('/articles/batch/title-preview', asyncHandler(async (req, res) => {
  const input = parseBody(articleTitlePreviewSchema, req.body)
  const result = await listArticleTitlePreview(input.ids)
  res.json(ok(result, `已加载 ${result.items.length} 篇文章标题`))
}))

adminRouter.post('/articles/batch/titles', asyncHandler(async (req, res) => {
  const input = parseBody(articleBatchTitleSchema, req.body)
  const result = await batchUpdateArticleTitles(input.items, req.user)
  res.json(ok(result, `已更新 ${result.updatedCount} 篇文章标题`))
}))

adminRouter.post('/articles/batch/delete', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchDeleteArticles(input.ids, req.user)
  res.json(ok(result, `已移入回收站 ${result.deletedCount} 篇文章`))
}))

adminRouter.post('/articles/:id/publish', asyncHandler(async (req, res) => {
  const article = await publishArticle(req.params.id, req.user)
  res.json(ok(article, '文章已发布'))
}))

// 回收站相关路由（必须在通用 /articles/:id 前面，避免 :id 抢占 trash/permanent 路径）
adminRouter.get('/articles/trash/list', asyncHandler(async (req, res) => {
  res.json(ok(await listDeletedArticles(req.query)))
}))

adminRouter.post('/articles/:id/restore', asyncHandler(async (req, res) => {
  const article = await restoreArticle(req.params.id, req.user)
  res.json(ok(article, '文章已恢复'))
}))

adminRouter.delete('/articles/:id/permanent', asyncHandler(async (req, res) => {
  const result = await permanentDeleteArticle(req.params.id)
  res.json(ok(result, '文章已彻底删除'))
}))

adminRouter.delete('/articles/trash/empty', asyncHandler(async (req, res) => {
  const result = await emptyTrash()
  res.json(ok(result, `已清空 ${result.deletedCount} 条记录`))
}))

adminRouter.post('/articles/trash/batch/restore', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchRestoreArticles(input.ids, req.user)
  res.json(ok(result, `已恢复 ${result.restoredCount} 篇文章`))
}))

adminRouter.post('/articles/trash/batch/permanent', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchPermanentDeleteArticles(input.ids)
  res.json(ok(result, `已彻底删除 ${result.deletedCount} 篇文章`))
}))

adminRouter.delete('/articles/:id', asyncHandler(async (req, res) => {
  const result = await deleteArticle(req.params.id, req.user)
  res.json(ok(result, '文章已移至回收站'))
}))

adminRouter.get('/comments', asyncHandler(async (req, res) => {
  res.json(ok(await listAdminComments(req.query)))
}))

adminRouter.post('/comments/:id/:action', asyncHandler(async (req, res) => {
  const comment = await reviewComment(req.params.id, req.params.action, req.user)
  res.json(ok(comment, '评论审核已更新'))
}))

adminRouter.post('/comments/batch/review', asyncHandler(async (req, res) => {
  const input = parseBody(commentReviewBatchSchema, req.body)
  const result = await batchReviewComments(input.ids, input.action, req.user)
  res.json(ok(result, `已处理 ${result.updatedCount} 条评论`))
}))

adminRouter.get('/users', asyncHandler(async (req, res) => {
  res.json(ok(await listUsers(req.query)))
}))

adminRouter.get('/online-users', asyncHandler(async (req, res) => {
  res.json(ok(await listLoginSessions({ ...req.query, currentSessionId: req.authSessionId })))
}))

adminRouter.post('/online-users/:id/revoke', asyncHandler(async (req, res) => {
  res.json(ok(await revokeLoginSession(req.params.id, req.authSessionId), '登录会话已结束'))
}))

adminRouter.post('/users', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { credential: encryptedCredential, ...body } = req.body
  const { password } = decryptCredential(encryptedCredential, 'admin-create-user')
  const input = parseBody(userCreateSchema, {
    ...body,
    password
  })
  const user = await createAdminUser(input)
  res.status(201).json(ok(user, '用户已创建'))
}))

adminRouter.post('/users/batch/status', asyncHandler(async (req, res) => {
  const input = parseBody(statusBatchSchema, req.body)
  const result = await batchUpdateUserStatus(input.ids, input.status)
  res.json(ok(result, `已更新 ${result.updatedCount} 个用户`))
}))

adminRouter.post('/users/batch/roles', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema.extend(userRoleAssignSchema.shape), req.body)
  const result = await batchUpdateUserRoles(input.ids, input.roleIds)
  res.json(ok(result, `已更新 ${result.updatedCount} 个用户角色`))
}))

adminRouter.post('/users/:id/password-reset-links', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(passwordResetLinkCreateSchema, req.body)
  res.status(201).json(ok(await createPasswordResetLink(req.params.id, req.user, input, req.ip), '重置链接已生成'))
}))

adminRouter.get('/users/:id/password-reset-records', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await listPasswordResetRecords(req.params.id)))
}))

adminRouter.post('/password-reset-links/:id/revoke', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await revokePasswordResetLink(req.params.id, req.user), '重置链接已撤销'))
}))

adminRouter.delete('/password-reset-records/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await deletePasswordResetRecord(req.params.id), '密码重置记录已永久删除'))
}))

adminRouter.post('/users/:id/reset-password', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(directPasswordResetSchema, req.body)
  const credential = parseBody(passwordResetCredentialSchema, decryptCredential(input.credential, 'admin-reset-password'))
  const result = await resetPasswordDirectly(req.params.id, credential.newPassword, req.user, req.ip, input.note)
  if (result.selfReset) clearAuthCookie(res)
  res.json(ok(result, '用户密码已重置'))
}))

adminRouter.post('/users/batch/delete', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchDeleteAdminUsers(input.ids, req.user._id)
  res.json(ok(result, `已删除 ${result.deletedCount} 个用户`))
}))

adminRouter.patch('/users/:id/status', asyncHandler(async (req, res) => {
  const user = await updateUserStatus(req.params.id, req.body.status)
  res.json(ok(user, '用户状态已更新'))
}))

adminRouter.patch('/users/:id/remark', asyncHandler(async (req, res) => {
  const input = parseBody(userRemarkSchema, req.body)
  const user = await updateUserRemark(req.params.id, input.remarkName)
  res.json(ok(user, '用户备注已更新'))
}))

adminRouter.patch('/users/:id/gender', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(userGenderSchema, req.body)
  const user = await updateUserGender(req.params.id, input.gender)
  res.json(ok(user, '用户性别已更新'))
}))

adminRouter.patch('/users/:id/roles', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(userRoleAssignSchema, req.body)
  const user = await updateUserRoles(req.params.id, input.roleIds)
  res.json(ok(user, '用户角色已更新'))
}))

adminRouter.delete('/users/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  const result = await deleteAdminUser(req.params.id, req.user._id)
  res.json(ok(result, '用户已删除'))
}))

adminRouter.get('/stats', asyncHandler(async (req, res) => {
  res.json(ok(await getAdminStats()))
}))

adminRouter.get('/dashboard/context', asyncHandler(async (req, res) => {
  res.json(ok(await getAdminDashboardContext()))
}))

// 策略写入同时要求监控菜单权限和超级管理员身份，旧版本返回冲突供调用方重新读取。
adminRouter.put('/monitor/policy', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(monitorPolicySchema, req.body)
  res.json(ok(await saveMonitorPolicy(input, req.user), '告警阈值已保存'))
}))

adminRouter.get('/monitor/overview', asyncHandler(async (req, res) => {
  res.json(ok(await getMonitorOverview()))
}))

// 内置编号不进入 MongoDB，前端也不能借用上传、移动和批量操作写入内置目录。
adminRouter.use('/media', (req, res, next) => {
  if (['GET', 'HEAD'].includes(req.method)) return next()
  const ids = [req.body?.categoryId, req.body?.parentId, ...(Array.isArray(req.body?.ids) ? req.body.ids : [])]
  if (/^\/(?:categories\/)?builtins?(?::|%3a|\/|$)/i.test(req.path) || ids.some(id => /^builtin(?::|$)/.test(String(id)))) {
    return res.status(403).json({ success: false, code: 'BUILTIN_READONLY', message: '内置资源由项目发布维护，仅供查看' })
  }
  next()
})

adminRouter.get('/media/builtins/:id', asyncHandler(async (req, res) => {
  const download = req.query.download === '1'
  const { bytes, filename, mimeType } = await readBuiltin(req.params.id, download, req.query.v)
  res.set({
    'Content-Type': mimeType, 'Content-Disposition': (download ? 'attachment' : 'inline') + '; filename="' + filename + '"',
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
  })
  res.send(bytes)
}))

adminRouter.get('/media', asyncHandler(async (req, res) => {
  res.json(ok(await queryMediaCatalog({ ...req.query, actor: req.user })))
}))

adminRouter.get('/media/statistics', asyncHandler(async (req, res) => {
  res.json(ok(await queryMediaCatalog({ ...req.query, actor: req.user }, true)))
}))

// 媒体管理员只需读取上传约束，不应为初始化页面请求超级管理员的完整系统设置。
adminRouter.get('/media/upload-rules', asyncHandler(async (_req, res) => {
  res.json(ok(await getMediaUploadRules()))
}))

adminRouter.get('/media/storage', asyncHandler(async (req, res) => {
  res.json(ok(await getMediaStorageUsage({ refresh: req.query.refresh === 'true' })))
}))

adminRouter.get('/media/thumbnail-cache', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await getMediaThumbnailCacheOverview(req.query)))
}))

adminRouter.delete('/media/thumbnail-cache/orphans', requireSuperAdmin, asyncHandler(async (_req, res) => {
  const result = await clearMediaThumbnailCache('orphans')
  invalidateMediaStorageUsageCache()
  res.json(ok(result, '孤儿缩略图缓存已清理'))
}))

adminRouter.delete('/media/thumbnail-cache/all', requireSuperAdmin, asyncHandler(async (_req, res) => {
  const result = await clearMediaThumbnailCache('all')
  invalidateMediaStorageUsageCache()
  res.json(ok(result, '图片预览缩略图缓存已清空'))
}))

adminRouter.get('/media/trash', trashListHandler)

adminRouter.get('/media/categories', asyncHandler(async (req, res) => {
  const categories = await listMediaCategories(req.user, { scope: req.query.scope, workspace: req.query.workspace })
  res.json(ok(req.query.includeBuiltins === 'true' ? await appendBuiltinFolders(categories) : categories))
}))

adminRouter.get('/media-vault/status', asyncHandler(async (req, res) => {
  res.json(ok(await getMediaVaultStatus(req.user, req)))
}))

adminRouter.post('/media-vault/setup', asyncHandler(async (req, res) => {
  const password = String(req.body?.password || '')
  if (password.length < 8 || password.length > 72) {
    const error = new Error('密码箱密码长度应为 8-72 位')
    error.statusCode = 400
    throw error
  }
  res.status(201).json(ok(await setupMediaVault(req.user, password, res), '密码箱已设置并解锁'))
}))

adminRouter.post('/media-vault/unlock', asyncHandler(async (req, res) => {
  const password = String(req.body?.password || '')
  if (!password) {
    const error = new Error('请输入密码箱密码')
    error.statusCode = 400
    throw error
  }
  res.json(ok(await unlockMediaVault(req.user, password, req, res), '密码箱已解锁'))
}))

adminRouter.post('/media-vault/lock', asyncHandler(async (req, res) => {
  res.json(ok(await lockMediaVault(req.user, req, res), '已结束本次密码箱验证'))
}))

adminRouter.get('/media/delete-risk', asyncHandler(async (req, res) => {
  const ids = String(req.query.ids || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  res.json(ok(await getMediaDeleteRisk(ids, req.user)))
}))

adminRouter.get('/media/unregistered', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await listUnregisteredMediaFiles(req.query)))
}))

adminRouter.get('/media/unregistered/detail', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await getUnregisteredMediaFileDetail(req.query.relativePath)))
}))

adminRouter.post('/media/register-untracked', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(mediaRegisterUntrackedSchema, req.body)
  const result = await registerUntrackedMedia(input, req.user)
  res.status(201).json(ok(result, `已登记 ${result.createdCount} 个未纳管资源`))
}))

adminRouter.delete('/media/unregistered/suspected-tests', requireSuperAdmin, asyncHandler(async (req, res) => {
  const result = await clearSuspectedUntrackedMedia(req.query)
  res.json(ok(result, `已清理 ${result.deletedCount} 个疑似测试资源`))
}))

adminRouter.delete('/media/unregistered/old-avatars', requireSuperAdmin, asyncHandler(async (req, res) => {
  const result = await clearUnreferencedAvatarFiles(req.query)
  res.json(ok(result, `已清理 ${result.deletedCount} 个未被引用的旧头像`))
}))

adminRouter.get('/media/:id/references', asyncHandler(async (req, res) => {
  res.json(ok(await getMediaReferences(req.params.id, req.user)))
}))

adminRouter.post('/media/categories', asyncHandler(async (req, res) => {
  res.status(201).json(ok(await createMediaCategory(req.body, req.user), '资源分类已创建'))
}))

adminRouter.patch('/media/categories/:id', asyncHandler(async (req, res) => {
  res.json(ok(await updateMediaCategory(req.params.id, req.body, req.user), '资源分类已更新'))
}))

adminRouter.delete('/media/categories/:id', asyncHandler(async (req, res) => {
  res.json(ok(await deleteMediaCategory(req.params.id, req.user), '资源分类已删除'))
}))

adminRouter.post('/media', handleMediaUpload)

adminRouter.post('/media/batch/delete', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchDeleteMedia(input.ids, req.user)
  res.json(ok(result, `已移入回收站 ${result.deletedCount} 个媒体文件`))
}))

adminRouter.patch('/media/category/batch', asyncHandler(async (req, res) => {
  const input = parseBody(mediaCategoryBatchMoveSchema, req.body)
  const result = await moveMediaCategories(input.ids, input.category, req.user, input.categoryId, input.confirmedVaultIds)
  res.json(ok(result, `已将 ${result.movedCount} 个媒体文件迁移至「${result.category}」`))
}))

adminRouter.post('/media/trash/batch/restore', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchRestoreMedia(input.ids, req.user)
  res.json(ok(result, `已恢复 ${result.restoredCount} 个媒体文件`))
}))

adminRouter.post('/media/trash/batch/permanent', asyncHandler(async (req, res) => {
  const input = parseBody(idBatchSchema, req.body)
  const result = await batchPermanentDeleteMedia(input.ids, req.user)
  res.json(ok(result, `已彻底删除 ${result.deletedCount} 个媒体文件`))
}))

adminRouter.post('/media/:id/restore', asyncHandler(async (req, res) => {
  res.json(ok(await restoreMedia(req.params.id, req.user), '媒体文件已恢复'))
}))

adminRouter.delete('/media/:id/permanent', asyncHandler(async (req, res) => {
  res.json(ok(await permanentDeleteMedia(req.params.id, req.user), '媒体文件已彻底删除'))
}))

adminRouter.patch('/media/:id/name', asyncHandler(async (req, res) => {
  const input = parseBody(mediaRenameSchema, req.body)
  const media = await renameMedia(req.params.id, input.originalName, req.user)
  res.json(ok(media, '资源名称已更新'))
}))

adminRouter.patch('/media/:id/category', asyncHandler(async (req, res) => {
  const input = parseBody(mediaCategoryMoveSchema, req.body)
  const media = await moveMediaCategory(req.params.id, input.category, req.user, input.categoryId, input.confirmedVaultIds)
  res.json(ok(media, '资源分类已更新'))
}))

adminRouter.delete('/media/trash/empty', asyncHandler(async (req, res) => {
  const result = await emptyMediaTrash(req.user, true)
  res.json(ok(result, `已清空 ${result.deletedCount} 个回收站文件`))
}))

adminRouter.delete('/media/:id', asyncHandler(async (req, res) => {
  const result = await deleteMedia(req.params.id, req.user, parseBody(z.string().trim().max(120), req.body?.reason || ''))
  res.json(ok(result, '媒体文件已移入回收站'))
}))

adminRouter.get('/announcements', asyncHandler(async (req, res) => {
  const result = await listAnnouncements(true, req.query)
  res.json(ok(result))
}))

adminRouter.post('/announcements', asyncHandler(async (req, res) => {
  const announcement = await createAnnouncement(req.body, req.user?._id)
  res.status(201).json(ok(announcement, '公告已创建'))
}))

adminRouter.patch('/announcements/:id', asyncHandler(async (req, res) => {
  const announcement = await updateAnnouncement(req.params.id, req.body)
  res.json(ok(announcement, '公告已更新'))
}))

adminRouter.get('/announcements/detail/:id', asyncHandler(async (req, res) => {
  res.json(ok(await getAnnouncementById(req.params.id)))
}))

adminRouter.post('/announcements/batch-toggle', asyncHandler(async (req, res) => {
  const { ids, isActive } = req.body
  if (!Array.isArray(ids) || ids.length === 0) {
    const error = new Error('请选择要操作的公告')
    error.statusCode = 400
    throw error
  }
  const result = await batchToggleAnnouncement(ids, isActive)
  res.json(ok(result, `已${isActive ? '上架' : '下架'} ${result.modifiedCount} 条公告`))
}))

adminRouter.post('/announcements/batch-delete', asyncHandler(async (req, res) => {
  const { ids } = req.body
  if (!Array.isArray(ids) || ids.length === 0) {
    const error = new Error('请选择要删除的公告')
    error.statusCode = 400
    throw error
  }
  const result = await batchDeleteAnnouncements(ids)
  res.json(ok(result, `已删除 ${result.deletedCount} 条公告`))
}))

adminRouter.delete('/announcements/:id', asyncHandler(async (req, res) => {
  const result = await deleteAnnouncement(req.params.id)
  res.json(ok(result, '公告已删除'))
}))

adminRouter.get('/settings', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(siteSettingsOnly(await getSettings())))
}))

/** 读取全站天气风景，无参数，返回完整管理配置，非超级管理员返回 403。 */
adminRouter.get('/settings/weather-gallery', requireSuperAdmin, asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(ok(await getWeatherGallery(true)))
}))

/** 保存天气展示参数、图库和分组，返回最新配置，引用或参数不合法时拒绝保存。 */
adminRouter.put('/settings/weather-gallery', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(weatherGallerySchema, req.body)
  res.json(ok(await updateWeatherGallery(input, req.user), '天气背景配置已保存'))
}))

adminRouter.get('/settings/home-gallery', requireSuperAdmin, asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(ok(await getHomeGallery()))
}))

adminRouter.put('/settings/home-gallery', requireSuperAdmin, asyncHandler(async (req, res) => {
  const input = parseBody(homeGallerySchema, req.body)
  res.json(ok(await updateHomeGallery(input, req.user), '首页作品设置已保存'))
}))

const festivalSchema = z.object({
  name: z.string().trim().min(1).max(50), month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31),
  category: z.enum(['system-broadcast', 'project']).optional(), source: z.string().trim().max(100).optional(),
  greeting: z.string().trim().max(120).optional(), effect: z.string().trim().max(40).optional(), isMajor: z.boolean().optional(), enabled: z.boolean().optional()
}).superRefine((value, context) => {
  if (value.month === undefined || value.day === undefined) return
  const date = new Date(Date.UTC(2000, value.month - 1, value.day))
  if (date.getUTCMonth() !== value.month - 1 || date.getUTCDate() !== value.day) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['day'], message: '日期不是有效的月日组合' })
  }
})

adminRouter.get('/festivals', canAccessSettings, asyncHandler(async (req, res) => res.json(ok(await listCustomFestivals()))))
adminRouter.post('/festivals', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.status(201).json(ok(await saveCustomFestival(parseBody(festivalSchema, req.body), req.user), '纪念日已创建'))
}))
adminRouter.patch('/festivals/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await updateCustomFestival(req.params.id, parseBody(partialObjectSchema(festivalSchema), req.body)), '纪念日已更新'))
}))
adminRouter.delete('/festivals/:id', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await archiveCustomFestival(req.params.id), '纪念日已移入停用列表'))
}))
adminRouter.post('/festivals/:id/restore', requireSuperAdmin, asyncHandler(async (req, res) => {
  res.json(ok(await restoreCustomFestival(req.params.id), '纪念日已恢复'))
}))
adminRouter.post('/festivals/sync', requireSuperAdmin, asyncHandler(async (req, res) => {
  const year = Number(req.body?.year) || Number(getBusinessDate().slice(0, 4))
  res.json(ok(await syncHolidayYear(year), '法定节假日已同步'))
}))

adminRouter.patch('/settings', requireSuperAdmin, asyncHandler(async (req, res) => {
  const { settingVersions, ...body } = req.body || {}
  const input = parseBody(settingSchema, body)
  // 兼容旧表单仅提交复合配置的一部分，省略的渠道和欢迎参数继续保留。
  if (input.accountRecovery || input.siteEntranceEffect) {
    const current = await getSettings()
    if (input.accountRecovery) {
      const previous = current.accountRecovery
      const incoming = input.accountRecovery
      input.accountRecovery = { ...previous, ...incoming }
      for (const channel of ['qq', 'wechat', 'email']) {
        input.accountRecovery[channel] = { ...previous[channel], ...incoming[channel] }
      }
    }
    if (input.siteEntranceEffect) input.siteEntranceEffect = { ...current.siteEntranceEffect, ...input.siteEntranceEffect }
  }
  const recovery = input.accountRecovery
  if (recovery && recovery.enabled !== false && (
    (recovery.qq?.enabled && !recovery.qq.account) ||
    (recovery.wechat?.enabled && !recovery.wechat.account) ||
    (recovery.email?.enabled && !recovery.email.address)
  )) {
    return res.status(400).json(fail('请填写已开启渠道的账号或邮箱，二维码仅作补充', 'RECOVERY_CONTACT_REQUIRED'))
  }
  if (input.siteEntranceEffect?.enabled && input.siteEntranceEffect.triggerPages?.length === 0) {
    return res.status(400).json(fail('启用入场欢迎时请至少选择一个触发页面', 'ENTRANCE_PAGE_REQUIRED'))
  }
  // 旧版资源管理仍可单独提交上传限制，混合提交会把历史媒体限制写回新规则。
  const keys = Object.keys(input)
  const mediaOnly = keys.length > 0 && keys.every(key => key.startsWith('media'))
  if (!mediaOnly && keys.some(key => key.startsWith('media'))) {
    return res.status(400).json(fail('站点与上传设置请分别保存，请刷新页面后重试', 'MIXED_SETTING_GROUPS'))
  }
  const saved = await updateSettings(input, req.user, settingVersions)
  res.json(ok(mediaOnly ? Object.fromEntries(keys.map(key => [key, saved[key]])) : siteSettingsOnly(saved), '设置已保存'))
}))
