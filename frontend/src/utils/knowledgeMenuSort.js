function toTimestamp(value) {
  const timestamp = new Date(value || 0).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

export function compareKnowledgeMenuArticles(left, right) {
  const sortDiff = Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0)
  if (sortDiff) return sortDiff

  const timeDiff = toTimestamp(right?.publishedAt || right?.createdAt) -
    toTimestamp(left?.publishedAt || left?.createdAt)
  if (timeDiff) return timeDiff

  return String(left?.title || '').localeCompare(String(right?.title || ''), 'zh-Hans-CN', {
    numeric: true
  })
}

/**
 * 用一次遍历建立目录索引，避免每个分类都重复扫描全部文章。
 * @param {Array} articles 接口可见文章
 * @returns {Map} 分类编号到独立数组的映射，不改动原列表。缺失分类仍由未分类入口处理
 */
export function groupKnowledgeArticles(articles = []) {
  const grouped = new Map()
  for (const article of articles) {
    const id = article.category?.id
    if (!id) continue
    if (!grouped.has(id)) grouped.set(id, [])
    grouped.get(id).push(article)
  }
  return grouped
}

export function isUncategorizedKnowledgeArticle(article, categoryIds = new Set()) {
  const category = article?.category
  if (!category?.id || category.isSystem || category.slug === 'uncategorized') return true

  // 已停用或已删除分类不会出现在目录分类列表中，文章必须回收到“未分类”以免静默丢失。
  return !categoryIds.has(String(category.id))
}
