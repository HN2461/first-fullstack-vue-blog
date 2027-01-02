import { Setting } from '#modules/settings/models/Setting.js'
import { DEFAULT_PORTAL_DISPLAY } from '#modules/settings/constants/portalDisplay.js'
import { portalDisplaySchema } from '#modules/settings/validators/portalDisplay.validator.js'
import { ARTICLE_STATUS } from '#constants/domain'
import { readableArticleFilter } from '#modules/content/services/articleAudience.service.js'
import { Article } from '#modules/content/models/Article.js'
import { Category } from '#modules/content/models/Category.js'
import { Reaction } from '#modules/interaction/models/Reaction.js'
import { Tag } from '#modules/content/models/Tag.js'
import { getDirectoryArticleSort } from '#modules/content/services/articleOrder.service.js'

function createHttpError(statusCode, code, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  error.code = code
  return error
}

function getPagination(query) {
  const page = Math.max(1, Number.parseInt(query.page || '1', 10))
  const pageSize = Math.min(500, Math.max(1, Number.parseInt(query.pageSize || '10', 10)))
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize
  }
}

function escapeRegExp(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function createPublishedQuery(filters, currentUserId) {
  const query = {
    ...readableArticleFilter(currentUserId)
  }

  if (filters.search) {
    const safeKeyword = escapeRegExp(filters.search)
    query.$or = [
      { title: new RegExp(safeKeyword, 'i') },
      { summary: new RegExp(safeKeyword, 'i') },
      { contentMarkdown: new RegExp(safeKeyword, 'i') },
      { 'document.extractedText': new RegExp(safeKeyword, 'i') }
    ]
  }

  return query
}

async function resolveCategoryId(slug) {
  if (!slug) return null
  const category = await Category.findOne({ slug, isSystem: { $ne: true } })
  return category?._id || '__missing__'
}

async function resolveCategoryAndDescendantIds(slug) {
  const rootId = await resolveCategoryId(slug)

  if (!rootId || rootId === '__missing__') {
    return rootId
  }

  const categories = await Category.find({ status: 'active', isSystem: { $ne: true } }).select('_id parent')
  const pending = [rootId.toString()]
  const resolved = new Set(pending)

  while (pending.length > 0) {
    const current = pending.shift()
    categories.forEach((category) => {
      const parentId = category.parent?.toString()
      const categoryId = category._id.toString()

      if (parentId === current && !resolved.has(categoryId)) {
        resolved.add(categoryId)
        pending.push(categoryId)
      }
    })
  }

  return [...resolved]
}

async function resolveTagId(slug) {
  if (!slug) return null
  const tag = await Tag.findOne({ slug })
  return tag?._id || '__missing__'
}

export async function listPublicArticles(rawQuery = {}, currentUserId = null) {
  const pagination = getPagination(rawQuery)
  const query = createPublishedQuery({ search: rawQuery.q || rawQuery.search || '' }, currentUserId)
  const categoryIds = await resolveCategoryAndDescendantIds(rawQuery.category)
  const tagId = await resolveTagId(rawQuery.tag)
  const includeContent = rawQuery.includeContent === 'true'
  const sort = rawQuery.sort === 'views'
    ? { viewCount: -1, publishedAt: -1, createdAt: -1 }
    : rawQuery.sort === 'recommended'
      ? { isRecommended: -1, publishedAt: -1, createdAt: -1 }
      : rawQuery.sort === 'directory' || rawQuery.category
        ? getDirectoryArticleSort()
        : { publishedAt: -1, createdAt: -1 }

  if (categoryIds === '__missing__' || tagId === '__missing__') {
    return {
      items: [],
      total: 0,
      page: pagination.page,
      pageSize: pagination.pageSize
    }
  }

  if (categoryIds) {
    query.category = Array.isArray(categoryIds) ? { $in: categoryIds } : categoryIds
  }

  if (tagId) {
    query.tags = tagId
  }

  // 先按当前身份筛选再分页，避免收藏了已下架文章时出现空页或错误总数。
  if (rawQuery.favorites === '1') {
    if (!currentUserId) throw createHttpError(401, 'AUTH_REQUIRED', '登录后可查看我的收藏')
    query._id = { $in: await Reaction.distinct('targetId', { user: currentUserId, targetType: 'article', type: 'favorite' }) }
  }

  const [items, total] = await Promise.all([
    Article.find(query)
      .select(includeContent ? {} : '-contentMarkdown -resources -document')
      .populate('category')
      .populate('tags')
      .populate('createdBy', 'username avatar gender role')
      .sort({ ...sort, _id: sort._id || -1 })
      .skip(pagination.skip)
      .limit(pagination.pageSize),
    Article.countDocuments(query)
  ])

  return {
    items: items.map((article) => article.toSafeJSON({
      includeContent,
      includeResources: includeContent
    })),
    total,
    page: pagination.page,
    pageSize: pagination.pageSize
  }
}

async function getArticleReadingNeighbors(article, currentUserId, limit = 3) {
  const categoryId = article.category?._id || article.category || null
  const siblings = await Article.find({
    ...readableArticleFilter(currentUserId),
    category: categoryId
  })
    .select('_id title slug category')
    .sort(getDirectoryArticleSort())
    .lean()
  const currentIndex = siblings.findIndex((item) => String(item._id) === String(article._id))

  if (currentIndex < 0) {
    return { previous: [], next: [], position: 0, total: siblings.length }
  }

  const toItem = (item) => ({
    id: item._id.toString(),
    title: item.title,
    slug: item.slug,
    scope: String(item.category || '') === String(categoryId || '') ? 'category' : 'directory'
  })

  const previous = siblings.slice(Math.max(0, currentIndex - limit), currentIndex).reverse().map(toItem)
  const next = siblings.slice(currentIndex + 1, currentIndex + 1 + limit).map(toItem)
  const selectedIds = [article._id, ...previous.map((item) => item.id), ...next.map((item) => item.id)]
  const missingCount = Math.max(0, limit * 2 - previous.length - next.length)
  const related = missingCount > 0
    ? await Article.find({
        _id: { $nin: selectedIds },
        ...readableArticleFilter(currentUserId)
      })
        .select('_id title slug category')
        .sort(getDirectoryArticleSort())
        .limit(missingCount)
        .lean()
        .then((items) => items.map(toItem))
    : []

  return {
    // 前序文章按离当前文章由近到远返回，方便阅读器直接突出“上一篇”。
    previous,
    next,
    // 分类边界不足 6 篇时，用全站文章目录补足，避免连续阅读列表出现无内容可滚动的空缺。
    related,
    position: currentIndex + 1,
    total: siblings.length,
    displayedCount: previous.length + next.length + related.length
  }
}

export async function getPublicArticleBySlug(slug, currentUserId = null) {
  const article = await Article.findOne({
    slug,
    ...readableArticleFilter(currentUserId)
  })
    .populate('category')
    .populate('tags')
      .populate('createdBy', 'username avatar gender role')

  if (!article) {
    throw createHttpError(404, 'ARTICLE_NOT_FOUND', '文章不存在')
  }

  // 阅读只属于浏览统计，不能刷新文章 updatedAt，否则后台“最近发布/最近修改”会被阅读行为误导。
  await Article.updateOne(
    { _id: article._id },
    { $inc: { viewCount: 1 } },
    { timestamps: false }
  )
  article.viewCount += 1

  const [payload, readingNeighbors] = await Promise.all([
    Promise.resolve(article.toSafeJSON()),
    getArticleReadingNeighbors(article, currentUserId)
  ])

  if (!currentUserId) {
    return {
      ...payload,
      readingNeighbors,
      likedByCurrentUser: false,
      favoritedByCurrentUser: false
    }
  }

  const reactions = await Reaction.find({
    user: currentUserId,
    targetType: 'article',
    targetId: article._id,
    type: { $in: ['like', 'favorite'] }
  }).select('type')

  const reactionTypes = new Set(reactions.map((item) => item.type))

  return {
    ...payload,
    readingNeighbors,
    likedByCurrentUser: reactionTypes.has('like'),
    favoritedByCurrentUser: reactionTypes.has('favorite')
  }
}

let statsCache
/** 清除展示统计的短缓存。无参数与返回值，重复调用安全。 */
export function invalidateSiteStats() {
  statsCache = undefined
}

/**
 * 认证页仅读取三个数字，无需文章和分类明细。
 * @param {object|null} userId 当前认证账号，无账号按访客范围处理
 * @returns {Promise<object>} 与首页相同口径的统计，失败不缓存。
 */
export async function getPublicStats(userId = null) {
  const display = await Setting.findOne({ key: 'portalDisplay' }).select('value').lean()
  const parsed = portalDisplaySchema.safeParse(display?.value)
  const readable = !userId && (parsed.success ? parsed.data : DEFAULT_PORTAL_DISPLAY).statsScope === 'readable'
  if (statsCache?.readable === readable && statsCache.until > Date.now()) return statsCache.stats
  const scope = readableArticleFilter(readable ? null : true)
  const [categories, tags] = readable ? await Promise.all([
    Article.distinct('category', scope), Article.distinct('tags', scope)
  ]) : []
  const [articleCount, categoryCount, tagCount] = await Promise.all([
    Article.countDocuments(scope),
    Category.countDocuments({ status: 'active', isSystem: { $ne: true }, ...(readable ? { _id: { $in: categories } } : {}) }),
    Tag.countDocuments(readable ? { _id: { $in: tags } } : {})
  ])
  const stats = { articleCount, categoryCount, tagCount }
  if (process.env.NODE_ENV !== 'test') statsCache = { readable, until: Date.now() + 30000, stats }
  return stats
}

export async function getPublicHomeData(currentUserId = null, compact = false) {
  const display = await Setting.findOne({ key: 'portalDisplay' }).select('value').lean()
  const parsed = portalDisplaySchema.safeParse(display?.value)
  const { recentLimit, recommendedLimit, statsScope } = parsed.success ? parsed.data : DEFAULT_PORTAL_DISPLAY
  const scope = readableArticleFilter(currentUserId)
  const [articleCount, categories, tags, recentArticles, recommendedArticles, publicCounts, overviewArticleCount] = await Promise.all([
    Article.countDocuments(scope),
    Category.find({ status: 'active', isSystem: { $ne: true } }).select(compact ? '_id' : {}).sort({ sortOrder: 1, createdAt: -1 }),
    Tag.find().select(compact ? '_id' : {}).sort({ articleCount: -1, createdAt: -1 }),
    // MongoDB 的 limit(0) 会解除数量限制，隐藏栏目时直接跳过查询。
    recentLimit === 0 ? [] : Article.find(scope)
      .select('-contentMarkdown -resources -document')
      .populate('category')
      .populate('tags')
      .populate('createdBy', 'username avatar gender role')
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(recentLimit),
    recommendedLimit === 0 ? [] : Article.find({
      ...readableArticleFilter(currentUserId),
      isRecommended: true
    })
      .select('-contentMarkdown -resources -document')
      .populate('category')
      .populate('tags')
      .populate('createdBy', 'username avatar gender role')
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(recommendedLimit),
    currentUserId ? [] : Article.aggregate([
      { $match: scope },
      { $facet: {
        categories: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
        tags: [{ $unwind: '$tags' }, { $group: { _id: '$tags', count: { $sum: 1 } } }]
      } }
    ]),
    currentUserId || statsScope === 'readable' ? null : Article.countDocuments({ status: ARTICLE_STATUS.PUBLISHED, deletedAt: null })
  ])
  function visibleTaxonomy(items, counts) {
    if (currentUserId) return compact ? items : items.map((item) => item.toSafeJSON())
    const byId = new Map((counts || []).map((row) => [String(row._id), row.count]))
    const visible = items.filter((item) => byId.has(String(item._id)))
    return compact ? visible : visible.map((item) => ({
      ...item.toSafeJSON(), articleCount: byId.get(String(item._id))
    }))
  }
  const visibleCategories = visibleTaxonomy(categories, publicCounts[0]?.categories)
  const visibleTags = visibleTaxonomy(tags, publicCounts[0]?.tags)
  return {
    stats: {
      articleCount,
      categoryCount: visibleCategories.length,
      tagCount: visibleTags.length
    },
    // 经典首页沿用全站规模统计。文章和分类、标签明细仍按当前阅读权限返回。
    overviewStats: {
      articleCount: overviewArticleCount ?? articleCount,
      categoryCount: statsScope === 'readable' ? visibleCategories.length : categories.length,
      tagCount: statsScope === 'readable' ? visibleTags.length : tags.length
    },
    ...(compact ? {} : { categories: visibleCategories, tags: visibleTags }),
    recentArticles: recentArticles.map((article) => article.toSafeJSON({
      includeContent: false,
      includeResources: false
    })),
    recommendedArticles: recommendedArticles.map((article) => article.toSafeJSON({
      includeContent: false,
      includeResources: false
    }))
  }
}

export async function getKnowledgeMenuData(currentUserId = null) {
  const [categories, articles] = await Promise.all([
    Category.find({ status: 'active', isSystem: { $ne: true } })
      .select('_id name slug parent sortOrder articleCount isSystem')
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean(),
    Article.find({
      ...readableArticleFilter(currentUserId)
    })
      .select('_id title slug category sortOrder publishedAt createdAt')
      .populate('category', '_id name slug isSystem')
      .sort(getDirectoryArticleSort())
      .lean()
  ])

  const counts = new Map()
  for (const article of articles) {
    const key = String(article.category?._id || '')
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const visible = currentUserId ? categories : categories.filter((category) => counts.has(String(category._id)))
  return {
    total: articles.length,
    categories: visible.map((category) => ({
      id: category._id.toString(),
      name: category.name,
      slug: category.slug,
      parent: category.parent?.toString() || null,
      sortOrder: category.sortOrder || 0,
      articleCount: counts.get(String(category._id)) || 0,
      isSystem: !!category.isSystem
    })),
    articles: articles.map((article) => ({
      id: article._id.toString(),
      title: article.title,
      slug: article.slug,
      sortOrder: article.sortOrder || 0,
      publishedAt: article.publishedAt || null,
      createdAt: article.createdAt || null,
      category: article.category
        ? {
            id: article.category._id.toString(),
            name: article.category.name,
            slug: article.category.slug,
            isSystem: !!article.category.isSystem
          }
        : null
    }))
  }
}
