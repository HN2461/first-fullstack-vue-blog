import { recordManagement } from '#modules/operations/services/operationHistory.service.js'
import { auditMedia } from '#modules/media/services/mediaAudit.service.js'
import path from 'node:path'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import morgan from 'morgan'
import { API_PREFIX } from '#config/routes'
import { env } from './config/env.js'
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js'
import { personalRouter } from '#modules/dashboard/routes/personal.routes.js'
import { requestMetricsMiddleware, metricPath } from './middlewares/requestMetrics.js'
import { resolveUploadRoot } from '#utils/uploadPath.js'
import { adminRouter } from '#modules/admin/routes/admin.routes.js'
import { authRouter } from '#modules/auth/routes/auth.routes.js'
import { bookmarkRouter } from '#modules/bookmark/routes/bookmark.routes.js'
import captchaRouter from '#modules/auth/routes/captcha.routes.js'
import { healthRouter } from '#modules/health/routes/health.routes.js'
import { interactionRouter } from '#modules/interaction/routes/interaction.routes.js'
import { ledgerRouter } from '#modules/ledger/routes/ledger.routes.js'
import { memoRouter } from '#modules/memo/routes/memo.routes.js'
import { feedbackRouter, feedbackAdminRouter } from '#modules/feedback/routes/feedback.routes.js'
import { locationRouter } from '#modules/location/routes/location.routes.js'
import { todoRouter } from '#modules/todo/routes/todo.routes.js'
import { workJournalRouter } from '#modules/workJournal/routes/workJournal.routes.js'
import { logRelayRouter } from '#modules/logRelay/routes/logRelay.routes.js'
import { discussionRouter } from '#modules/discussion/routes/discussion.routes.js'
import profileRouter from '#modules/user/routes/profile.routes.js'
import { publicRouter } from '#modules/public/routes/public.routes.js'
import { readingProgressRouter } from '#modules/readingProgress/routes/readingProgress.routes.js'
import { rbacRouter } from '#modules/rbac/routes/rbac.routes.js'
import { questionBankRouter } from '#modules/questionBank/routes/questionBank.routes.js'
import { mediaShareAdminRouter } from '#modules/mediaShare/routes/mediaShareAdmin.routes.js'
import { mediaSharePublicRouter } from '#modules/mediaShare/routes/mediaSharePublic.routes.js'
import { articleShareAdminRouter } from '#modules/articleShare/routes/articleShareAdmin.routes.js'
import { articleSharePublicRouter } from '#modules/articleShare/routes/articleSharePublic.routes.js'
import { mediaDownloadAdminRouter } from '#modules/media/routes/mediaDownloadAdmin.routes.js'
import { mediaUploadAdminRouter } from '#modules/media/routes/mediaUploadAdmin.routes.js'
import { resourceRouter } from '#modules/media/routes/resource.routes.js'
import { siteIconsRouter } from '#modules/settings/routes/siteIcons.routes.js'
import {
  resumeExportRouter,
  resumeInterviewRouter,
  resumeMaterialRouter,
  resumeRouter,
  resumeTemplateRouter
} from '#modules/resume/routes/resume.routes.js'

import { promoAdmin, promoPublic } from '#modules/promoVideo/routes/promo.routes.js'

export function createApp() {
  const app = express()
  morgan.token('url-path', metricPath)

  if (env.trustProxy) {
    app.set('trust proxy', env.trustProxy)
  }

  app.use(helmet())
  app.use(cors({
    origin: env.clientOrigin,
    credentials: true
  }))
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true }))
  app.use('/uploads/work-journal', (_req, res) => res.sendStatus(404))
  app.use('/uploads/feedback', (_req, res) => res.sendStatus(404))
  // 私人业务附件禁止从静态目录绕过业务授权；历史文件通过兼容鉴权入口读取。
  app.use(['/uploads/discussions', '/uploads/resumes', '/uploads/resources'], (_req, res) => res.sendStatus(404))
  // 历史上可能误放在公开 uploads 目录中的密码箱文件也必须拒绝静态访问。
  // 当前密码箱文件存放在 uploads-private，但保留这层拦截可以避免旧路径重新暴露。
  app.use(['/uploads/vault', '/uploads/uploads-private'], (_req, res) => res.sendStatus(404))
  app.use('/uploads/.generated-thumbnails', (_req, res) => res.sendStatus(404))
  app.use('/uploads', express.static(resolveUploadRoot()))
  app.use('/legacy-notes', express.static(env.legacyNotesDir))
  app.use(requestMetricsMiddleware)
  app.use([API_PREFIX + '/admin', API_PREFIX + '/rbac'], recordManagement)

  if (env.nodeEnv !== 'test') {
    app.use(morgan(':method :url-path :status :response-time ms'))
  }

  app.use(API_PREFIX + '/personal', personalRouter)
  app.use(`${API_PREFIX}/admin`, (req, res, next) => {
    if (/^\/media(?:-shares|-maintenance|-library)?(?:\/|$)/.test(req.path)) return auditMedia(req, res, next)
    next()
  })
  app.use(`${API_PREFIX}/admin/promo-video`, promoAdmin)
  app.use(`${API_PREFIX}/public/promo`, promoPublic)
  app.use(`${API_PREFIX}/admin/media-shares`, mediaShareAdminRouter)
  app.use(`${API_PREFIX}/resources`, resourceRouter)
  app.use(`${API_PREFIX}/admin/article-shares`, articleShareAdminRouter)
  app.use(`${API_PREFIX}/admin/media-downloads`, mediaDownloadAdminRouter)
  app.use(`${API_PREFIX}/admin/media-uploads`, mediaUploadAdminRouter)
  app.use(`${API_PREFIX}/admin/feedback`, feedbackAdminRouter)
  app.use(`${API_PREFIX}/admin/settings/site-icons`, siteIconsRouter)
  app.use(`${API_PREFIX}/admin`, adminRouter)
  app.use(`${API_PREFIX}/auth`, authRouter)
  app.use(`${API_PREFIX}/bookmarks`, bookmarkRouter)
  app.use(`${API_PREFIX}/captcha`, captchaRouter)
  app.use(`${API_PREFIX}/ledger`, ledgerRouter)
  app.use(`${API_PREFIX}/memos`, memoRouter)
  app.use(`${API_PREFIX}/feedback`, feedbackRouter)
  app.use(`${API_PREFIX}/location`, locationRouter)
  app.use(`${API_PREFIX}/todos`, todoRouter)
  app.use(`${API_PREFIX}/work-journal`, workJournalRouter)
  app.use(`${API_PREFIX}/log-relay`, logRelayRouter)
  app.use(`${API_PREFIX}/resumes`, resumeRouter)
  app.use(`${API_PREFIX}/resume-interviews`, resumeInterviewRouter)
  app.use(`${API_PREFIX}/resume-materials`, resumeMaterialRouter)
  app.use(`${API_PREFIX}/resume-templates`, resumeTemplateRouter)
  app.use(`${API_PREFIX}/resume-exports`, resumeExportRouter)
  app.use(`${API_PREFIX}/discussions`, discussionRouter)
  app.use(`${API_PREFIX}/profile`, profileRouter)
  app.use(`${API_PREFIX}/public/media-shares`, mediaSharePublicRouter)
  app.use(`${API_PREFIX}/public/article-shares`, articleSharePublicRouter)
  app.use(`${API_PREFIX}/public`, publicRouter)
  app.use(`${API_PREFIX}/articles`, readingProgressRouter)
  app.use(`${API_PREFIX}/rbac`, rbacRouter)
  app.use(`${API_PREFIX}/question-bank`, questionBankRouter)
  app.use(API_PREFIX, healthRouter)
  app.use(API_PREFIX, interactionRouter)
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
