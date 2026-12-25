import { Resume } from '#modules/resume/models/Resume.js'
import { getResourcePath, getResourceAliases } from './resourceIdentity.service.js'
import { Article } from '#modules/content/models/Article.js'
import { ArticleRevision } from '#modules/content/models/ArticleRevision.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { HOME_GALLERY_KEY } from '#modules/settings/constants/homeGallery.js'
import { WEATHER_GALLERY_KEY } from '#modules/settings/constants/weatherGallery.js'
import { SITE_ICON_KEY, siteIconMediaIds } from '#modules/settings/constants/siteIcons.js'
import { User } from '#modules/user/models/User.js'
import {
  countMediaShareReferencesByMediaIds,
  findMediaShareReferences
} from '#modules/mediaShare/services/mediaShareReference.service.js'
import { WorkLog } from '#modules/workJournal/models/WorkLog.js'
import { getIndexedResourceReferences, getIndexedResourceReferenceMap, mergeResourceReferences, filterIndexedResourceReferences } from './resourceReferenceIndex.service.js'

function normalizeUrl(value) {
  const text = String(value || '').trim()
  if (!text) return ''

  try {
    const decoded = decodeURI(getResourcePath(text) || text)
    return decoded
  } catch {
    return text
  }
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getUrlVariants(url) {
  const normalized = normalizeUrl(url)
  const variants = new Set([normalized])

  try {
    variants.add(encodeURI(normalized))
  } catch {
    // ignore malformed urls; the normalized value is still useful for exact checks.
  }

  return [...variants].filter(Boolean)
}

function getMediaUrlVariants(media) {
  return [...new Set(getResourceAliases(media).flatMap(getUrlVariants))]
}

function getAddressRegex(variants) {
  // 历史字段既可能保存相对路径，也可能保存带域名及查询参数的完整网址。
  return new RegExp(`^(?:https?:\\/\\/[^/]+)?(?:${variants.map(escapeRegex).join('|')})(?:[?#].*)?$`)
}

function includesMediaUrl(value, media) {
  return getMediaUrlVariants(media).some((url) => includesUrl(value, url))
}

function includesUrl(value, url) {
  const text = String(value || '')
  if (!text || !url) return false
  return getUrlVariants(url).some((variant) => text.includes(variant))
}

function getReferenceLabel(type) {
  const labels = {
    discussionAttachment: '讨论附件',
    articleContent: '文章正文',
    articleCover: '文章封面',
    articleResource: '文章关联资源',
    articleDocument: '文章原始文档',
    articleDocumentPreview: '文章阅读版',
    userAvatar: '用户头像',
    resumePhoto: '简历照片',
    setting: '系统设置',
    resourceShare: '资源分享',
    mediaVersion: '文件版本',
    workJournalEvidence: '工作日记图片凭证',
    feedbackAttachment: '意见反馈图片'
  }
  return labels[type] || '其他引用'
}

const referenceTypeOrder = [
  'articleContent',
  'articleCover',
  'articleResource',
  'articleDocument',
  'articleDocumentPreview',
  'userAvatar',
  'resumePhoto',
  'setting',
  'resourceShare',
  'workJournalEvidence',
  'feedbackAttachment'
]

function createReferenceCountMap(mediaItems = []) {
  return new Map(mediaItems.map((media) => [media._id.toString(), {
    countByType: Object.fromEntries(referenceTypeOrder.map((type) => [type, 0])),
    keys: new Set()
  }]))
}

function getMatchedMediaIds(value, urlToMediaIds) {
  const normalized = normalizeUrl(value)
  if (!normalized) return []
  return urlToMediaIds.get(normalized) || []
}

function addReferenceCount(counts, mediaId, type, ownerId) {
  const entry = counts.get(mediaId)
  if (!entry) return
  const key = `${type}:${ownerId}`
  if (entry.keys.has(key)) return
  entry.keys.add(key)
  entry.countByType[type] = (entry.countByType[type] || 0) + 1
}

function summarizeReferenceCounts(countByType, refs) {
  const referenceCount = Object.values(countByType).reduce((sum, count) => sum + count, 0)
  const usageStatus = referenceCount > 0 ? 'referenced' : 'unreferenced'
  return {
    usageStatus,
    usageStatusLabel: usageStatus === 'referenced' ? '已引用' : '疑似未引用',
    referenceCount,
    sources: Object.entries(countByType).filter(([, count]) => count).map(([type, count]) => `${getReferenceLabel(type)} ${count} 处`),
    pendingCount: refs.filter((item) => item.status === 'pending').length,
    countByType
  }
}

async function getMediaReferenceCounts(mediaItems = []) {
  const counts = createReferenceCountMap(mediaItems)
  if (mediaItems.length === 0) return counts

  const mediaIds = mediaItems.map((media) => media._id)
  const urlToMediaIds = new Map()
  const urlVariants = new Set()
  for (const media of mediaItems) {
    for (const variant of getMediaUrlVariants(media)) {
      urlVariants.add(variant)
      const matches = urlToMediaIds.get(variant) || []
      matches.push(media._id.toString())
      urlToMediaIds.set(variant, matches)
    }
  }

  const allUrlVariants = [...urlVariants]
  const addressRegex = allUrlVariants.length ? getAddressRegex(allUrlVariants) : null
  const contentRegex = allUrlVariants.length > 0
    ? new RegExp(allUrlVariants.map(escapeRegex).join('|'))
    : null
  const articleConditions = []
  if (contentRegex) {
    articleConditions.push(
      { contentMarkdown: contentRegex },
      { cover: addressRegex },
      { 'resources.url': addressRegex },
      { 'document.originalUrl': addressRegex },
      { 'document.previewUrl': addressRegex }
    )
  }
  articleConditions.push(
    { 'resources.mediaId': { $in: mediaIds } },
    { 'document.originalMediaId': { $in: mediaIds } },
    { 'document.previewMediaId': { $in: mediaIds } }
  )

  const [articles, users, settings, shareCounts, workJournalLogs, resumes] = await Promise.all([
    Article.find({ $or: articleConditions })
      .select('title slug status contentMarkdown cover resources document deletedAt updatedAt')
      .lean(),
    allUrlVariants.length > 0
      ? User.find({ $or: [{ avatar: addressRegex }, { avatarMediaId: { $in: mediaIds } }] }).select('avatar avatarMediaId').lean()
      : [],
    allUrlVariants.length > 0
      ? Setting.find({}).select('key value').lean()
      : [],
    countMediaShareReferencesByMediaIds(mediaIds),
    WorkLog.find({ 'evidence.mediaId': { $in: mediaIds } })
      .select('evidence.mediaId')
      .lean(),
    Resume.find({ $or: [
      ...(addressRegex ? [{ 'sections.profile.photoUrl': addressRegex }] : []),
      { 'sections.profile.photoMediaId': { $in: [...mediaIds, ...mediaIds.map(String)] } }
    ] }).select('sections.profile.photoUrl sections.profile.photoMediaId').lean()
  ])

  for (const article of articles) {
    for (const media of mediaItems) {
      const mediaId = media._id.toString()
      if (includesMediaUrl(article.contentMarkdown, media)) {
        addReferenceCount(counts, mediaId, 'articleContent', article._id)
      }
      if (getMatchedMediaIds(article.cover, urlToMediaIds).includes(mediaId)) {
        addReferenceCount(counts, mediaId, 'articleCover', article._id)
      }
      if ((article.resources || []).some((resource) => (
        getMatchedMediaIds(resource?.url, urlToMediaIds).includes(mediaId) ||
        String(resource?.mediaId || '') === mediaId
      ))) {
        addReferenceCount(counts, mediaId, 'articleResource', article._id)
      }
      if (
        getMatchedMediaIds(article.document?.originalUrl, urlToMediaIds).includes(mediaId) ||
        String(article.document?.originalMediaId || '') === mediaId
      ) {
        addReferenceCount(counts, mediaId, 'articleDocument', article._id)
      }
      if (
        getMatchedMediaIds(article.document?.previewUrl, urlToMediaIds).includes(mediaId) ||
        String(article.document?.previewMediaId || '') === mediaId
      ) {
        addReferenceCount(counts, mediaId, 'articleDocumentPreview', article._id)
      }
    }
  }

  for (const user of users) {
    for (const mediaId of new Set([...getMatchedMediaIds(user.avatar, urlToMediaIds), String(user.avatarMediaId || '')].filter(Boolean))) {
      addReferenceCount(counts, mediaId, 'userAvatar', user._id)
    }
  }

  for (const resume of resumes) {
    const profile = resume.sections?.profile || {}
    for (const mediaId of new Set([...getMatchedMediaIds(profile.photoUrl, urlToMediaIds), String(profile.photoMediaId || '')].filter(Boolean))) {
      addReferenceCount(counts, mediaId, 'resumePhoto', resume._id)
    }
  }

  for (const setting of settings) {
    if (setting.key === SITE_ICON_KEY) {
      for (const id of siteIconMediaIds(setting.value)) addReferenceCount(counts, id, 'setting', setting.key)
      continue
    }
    if ([HOME_GALLERY_KEY, WEATHER_GALLERY_KEY].includes(setting.key)) {
      for (const item of setting.value?.works || []) {
        if (item.imageMediaId) addReferenceCount(counts, item.imageMediaId, 'setting', setting.key)
      }
      continue
    }
    const valueText = JSON.stringify(setting.value ?? '')
    for (const media of mediaItems) {
      if (includesMediaUrl(valueText, media)) {
        addReferenceCount(counts, media._id.toString(), 'setting', setting._id)
      }
    }
  }

  for (const [mediaId, count] of shareCounts) {
    const mediaCounts = counts.get(mediaId)
    if (mediaCounts) mediaCounts.countByType.resourceShare = count
  }

  for (const log of workJournalLogs) {
    const referencedIds = new Set((log.evidence || []).map((item) => item.mediaId?.toString?.()).filter(Boolean))
    for (const mediaId of referencedIds) {
      addReferenceCount(counts, mediaId, 'workJournalEvidence', log._id)
    }
  }

  for (const media of mediaItems) {
    if (media.feedback) addReferenceCount(counts, media._id.toString(), 'feedbackAttachment', media.feedback)
  }

  return counts
}

function buildArticleReference(article, type) {
  return {
    type,
    typeLabel: getReferenceLabel(type),
    ownerId: article._id.toString(),
    ownerTitle: article.title,
    ownerSubtitle: article.slug,
    routePath: article.deletedAt ? '/console/manage/trash' : `/console/manage/articles/${article._id.toString()}/read`,
    status: article.deletedAt ? 'trash' : article.status || '',
    updatedAt: article.updatedAt
  }
}

function buildResumeReference(resume) {
  return {
    type: 'resumePhoto', typeLabel: '简历照片', ownerId: String(resume._id),
    ownerTitle: resume.title, ownerSubtitle: '', ownerUserId: String(resume.ownerId),
    routePath: '/console/resumes/editor', routeQuery: { id: String(resume._id) },
    status: '', updatedAt: resume.updatedAt
  }
}

function buildUserReference(user) {
  return {
    type: 'userAvatar',
    typeLabel: getReferenceLabel('userAvatar'),
    ownerId: user._id.toString(),
    ownerTitle: user.username,
    ownerSubtitle: user.email,
    routePath: '/console/manage/users',
    routeQuery: {
      userId: user._id.toString(),
      keyword: user.username
    },
    status: user.status || '',
    updatedAt: user.updatedAt
  }
}

function buildSettingReference(setting, url) {
  const valueText = JSON.stringify(setting.value ?? '')
  if (!includesUrl(valueText, url)) return null

  const key = String(setting.key || '')
  const sectionByKey = {
    accountRecovery: 'recovery',
    commentEnabled: 'recovery',
    defaultTheme: 'experience',
    siteEntranceEffect: 'experience',
    siteTitle: 'site',
    siteDescription: 'site',
    authorName: 'site',
    systemVersion: 'site'
  }
  const section = sectionByKey[key] || ''
  const routeQuery = section ? { section, settingKey: key } : {}

  return {
    type: 'setting',
    typeLabel: getReferenceLabel('setting'),
    ownerId: setting._id.toString(),
    ownerTitle: key,
    ownerSubtitle: setting.group || 'system',
    routePath: section ? '/console/manage/settings' : '',
    routeQuery,
    status: '',
    updatedAt: setting.updatedAt
  }
}

function collectSettingReferences(setting, url) {
  const reference = buildSettingReference(setting, url)
  return reference ? [reference] : []
}

export function summarizeMediaReferences(references = []) {
  const countByType = Object.fromEntries(referenceTypeOrder.map((type) => [type, 0]))

  references.forEach((item) => {
    countByType[item.type] = (countByType[item.type] || 0) + 1
  })

  return summarizeReferenceCounts(countByType, references)
}

/**
 * 合并业务记录、旧地址和待核对索引，失效分享仅供详情追溯。
 * @param {object} media 已授权的文件记录或待核对地址。
 * @param {Array|null} inactiveShares 可选的历史分享输出列表。
 * @returns {Promise<Array>} 需要保护的引用。
 * @throws {Error} 任意来源核对失败均向上传递，禁止按无引用继续操作。
 */
export async function findMediaReferences(media, inactiveShares = null) {
  const [legacy, indexed] = await Promise.all([findLegacyMediaReferences(media), getIndexedResourceReferences(media?._id)])
  // 先剔除失效分享，再检查工作稿和版本。历史分享不能让兜底扫描提前返回。
  if (inactiveShares) inactiveShares.push(...legacy.filter((item) => item.blocking === false))
  const refs = mergeResourceReferences(legacy.filter((item) => item.blocking !== false), indexed)
  if (refs.length || !media?._id) return refs
  // 删除判断的最后一道检查：新引用索引缺失时，直接向工作稿、历史正文核实。
  const variants = getMediaUrlVariants(media)
  function conditions(prefix) {
    return [
      { [prefix + '.resources.mediaId']: { $in: [String(media._id), media._id] } },
      ...(variants.length ? [
        { [prefix + '.cover']: getAddressRegex(variants) },
        { [prefix + '.resources.url']: getAddressRegex(variants) },
        { [prefix + '.contentMarkdown']: new RegExp(variants.map(escapeRegex).join('|')) }
      ] : [])
    ]
  }
  const [draft, history] = await Promise.all([
    Article.findOne({ $or: conditions('workingDraft') }).select('title slug status deletedAt updatedAt').lean(),
    ArticleRevision.findOne({ $or: conditions('content') }).select('articleId number').lean()
  ])
  if (draft) refs.push({ ...buildArticleReference(draft, 'articleResource'), typeLabel: '文章工作草稿' })
  if (history) refs.push({
    type: 'articleResource', typeLabel: '文章历史版本', ownerId: String(history.articleId), ownerTitle: '第 ' + history.number + ' 版',
    routePath: '/console/manage/articles/' + history.articleId, routeQuery: {}
  })
  return refs
}

async function findLegacyMediaReferences(media) {
  // 反馈关闭后仍保留沟通凭证；资源管理不能将其当成未引用图片删除。
  if (media?.feedback) {
    return [...await findMediaShareReferences(media._id), {
      type: 'feedbackAttachment', typeLabel: '意见反馈图片',
      ownerId: String(media.feedback), ownerTitle: '意见反馈', ownerSubtitle: '',
      routePath: '/console/manage/feedback', routeQuery: { id: String(media.feedback) },
      status: '', updatedAt: media.updatedAt
    }]
  }
  const url = normalizeUrl(media?.url)
  const shareReferencesPromise = findMediaShareReferences(media?._id)
  if (!url) {
    const [shares, workJournalLogs] = await Promise.all([
      shareReferencesPromise,
      media?._id
        ? WorkLog.find({ 'evidence.mediaId': media._id }).select('title workDate deletedAt createdBy updatedAt').lean()
        : []
    ])
    return [
      ...shares,
      ...workJournalLogs.map((log) => ({
        type: 'workJournalEvidence',
        typeLabel: getReferenceLabel('workJournalEvidence'),
        ownerId: log._id.toString(),
        ownerTitle: log.title,
        ownerSubtitle: log.workDate,
        ownerUserId: log.createdBy?.toString?.() || '',
        routePath: log.deletedAt ? '/console/work-journal/trash' : '/console/work-journal/daily',
        routeQuery: { logId: log._id.toString() },
        status: log.deletedAt ? 'trash' : '',
        updatedAt: log.updatedAt
      }))
    ]
  }

  const urlVariants = getMediaUrlVariants(media)
  const escapedVariants = urlVariants.map(escapeRegex)
  if (escapedVariants.length === 0) {
    return []
  }
  const urlRegex = new RegExp(escapedVariants.join('|'))
  const addressRegex = getAddressRegex(urlVariants)

  const [articles, users, settings, shares, workJournalLogs, resumes] = await Promise.all([
    Article.find({
      $or: [
        { contentMarkdown: urlRegex },
        { cover: addressRegex },
        { 'resources.url': addressRegex },
        media?._id ? { 'resources.mediaId': media._id } : null,
        { 'document.originalUrl': addressRegex },
        { 'document.previewUrl': addressRegex },
        media?._id ? { 'document.originalMediaId': media._id } : null,
        media?._id ? { 'document.previewMediaId': media._id } : null
      ].filter(Boolean)
    }).select('title slug status contentMarkdown cover resources document deletedAt updatedAt').lean(),
    User.find({ $or: [{ avatar: addressRegex }, ...(media?._id ? [{ avatarMediaId: media._id }] : [])] }).select('username email avatar status updatedAt').lean(),
    Setting.find({}).select('key value group updatedAt').lean(),
    shareReferencesPromise,
    media?._id
      ? WorkLog.find({ 'evidence.mediaId': media._id }).select('title workDate deletedAt createdBy updatedAt').lean()
      : [],
    Resume.find({ $or: [
      { 'sections.profile.photoUrl': addressRegex },
      ...(media?._id ? [{ 'sections.profile.photoMediaId': { $in: [media._id, String(media._id)] } }] : [])
    ] }).select('title ownerId updatedAt').lean()
  ])

  const references = []

  articles.forEach((article) => {
    if (includesMediaUrl(article.contentMarkdown, media)) {
      references.push(buildArticleReference(article, 'articleContent'))
    }

    if (urlVariants.includes(normalizeUrl(article.cover))) {
      references.push(buildArticleReference(article, 'articleCover'))
    }

    const hasResourceUrl = (article.resources || []).some((resource) =>
      urlVariants.includes(normalizeUrl(resource?.url)) ||
      (media?._id && String(resource?.mediaId || '') === media._id.toString())
    )
    if (hasResourceUrl) {
      references.push(buildArticleReference(article, 'articleResource'))
    }

    if (
      urlVariants.includes(normalizeUrl(article.document?.originalUrl)) ||
      (media?._id && String(article.document?.originalMediaId || '') === media._id.toString())
    ) {
      references.push(buildArticleReference(article, 'articleDocument'))
    }

    if (
      urlVariants.includes(normalizeUrl(article.document?.previewUrl)) ||
      (media?._id && String(article.document?.previewMediaId || '') === media._id.toString())
    ) {
      references.push(buildArticleReference(article, 'articleDocumentPreview'))
    }
  })

  users.forEach((user) => references.push(buildUserReference(user)))
  resumes.forEach((resume) => references.push(buildResumeReference(resume)))
  settings.forEach((setting) => {
    if (setting.key === SITE_ICON_KEY) {
      if (siteIconMediaIds(setting.value).includes(String(media._id))) references.push({
        type: 'setting', typeLabel: '站点图标', ownerId: setting.key, ownerTitle: '站点图标',
        routePath: '/console/manage/settings', routeQuery: { section: 'site', settingKey: setting.key }, updatedAt: setting.updatedAt
      })
      return
    }
    if ([HOME_GALLERY_KEY, WEATHER_GALLERY_KEY].includes(setting.key)) {
      const label = setting.key === WEATHER_GALLERY_KEY ? '天气背景' : '首页作品'
      if (setting.value?.works?.some((item) => item.imageMediaId === String(media._id))) references.push({
        type: 'setting', typeLabel: label, ownerId: setting.key, ownerTitle: label,
        routePath: '/console/manage/settings', routeQuery: { section: 'experience', settingKey: setting.key }, updatedAt: setting.updatedAt
      })
      return
    }
    const reference = urlVariants.map((variant) => buildSettingReference(setting, variant)).find(Boolean)
    if (reference) references.push(reference)
  })
  references.push(...shares)
  workJournalLogs.forEach((log) => references.push({
    type: 'workJournalEvidence',
    typeLabel: getReferenceLabel('workJournalEvidence'),
    ownerId: log._id.toString(),
    ownerTitle: log.title,
    ownerSubtitle: log.workDate,
    ownerUserId: log.createdBy?.toString?.() || '',
    routePath: log.deletedAt ? '/console/work-journal/trash' : '/console/work-journal/daily',
    routeQuery: { logId: log._id.toString() },
    status: log.deletedAt ? 'trash' : '',
    updatedAt: log.updatedAt
  }))

  return references
}

/**
 * 在同一批中合并旧地址扫描与结构化引用，限制编码、转义后的模式字节数。
 * @param {Array<object>} mediaItems 按展示次序传入的文件记录。
 * @returns {Promise<Array<object>>} 与输入顺序一致的文件描述及引用摘要。
 * @throws {Error} 核对失败时透传异常，不能将未核实的文件归为未引用。
 */
export async function attachMediaReferenceSummaries(mediaItems = []) {
  // MongoDB 限制单个正则的长度，中文地址还可能产生较长的百分号编码别名。
  const result = []
  let batch = []
  let bytes = 0
  for (const media of mediaItems) {
    const cost = getMediaUrlVariants(media).reduce((sum, url) => sum + Buffer.byteLength(escapeRegex(url)) + 1, 0)
    if (batch.length && (batch.length >= 80 || bytes + cost > 12 * 1024)) {
      result.push(...await summarizeBatch(batch))
      batch = []
      bytes = 0
    }
    batch.push(media)
    bytes += cost
  }
  if (batch.length) result.push(...await summarizeBatch(batch))
  return result
}

async function summarizeBatch(mediaItems) {
  const counts = await getMediaReferenceCounts(mediaItems)
  const indexed = await getIndexedResourceReferenceMap(mediaItems.map((media) => media._id))
  return mediaItems.map((media) => {
    const scanned = counts.get(String(media._id))
    const countByType = { ...scanned.countByType }
    const remaining = filterIndexedResourceReferences(indexed.get(String(media._id)) || [], scanned.keys)
    for (const reference of remaining) countByType[reference.type] = (countByType[reference.type] || 0) + 1
    const usage = summarizeReferenceCounts(countByType, remaining)
    return { ...media.toSafeJSON(), usage }
  })
}

export async function getMediaReferenceDetail(media) {
  const history = []
  const references = await findMediaReferences(media, history)
  return {
    history,
    media: media.toSafeJSON(),
    references,
    summary: summarizeMediaReferences(references)
  }
}
