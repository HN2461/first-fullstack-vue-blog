import { Article } from '../models/Article.js'
import { Media } from '#modules/media/models/Media.js'
import { extractArticleContentMediaUrls } from '#modules/media/services/articleContentMedia.service.js'
import { getResourceAliases, getResourceId, getResourcePath } from '#modules/media/services/resourceIdentity.service.js'

/**
 * 只在管理员选择专项检查时扫描所需字段，分页、导出和普通访客查询不承担巡检开销。
 * @param {string} key 质量筛选项
 * @returns {Promise<object>} MongoDB 查询条件，无筛选返回空对象，失效链接只作提示。
 */
export async function qualityFilter(key) {
  const old = new Date(Date.now() - 365 * 86400000)
  const simple = {
    stale: { updatedAt: { $lt: old } },
    summary: { summary: { $in: ['', null] } },
    category: { category: null },
    revision: { workingDraft: { $exists: true, $ne: null } },
    draft: { status: 'draft', updatedAt: { $lt: new Date(Date.now() - 30 * 86400000) } }
  }
  if (Object.hasOwn(simple, key)) return simple[key]
  const live = { deletedAt: null }
  if (key === 'duplicate') {
    const rows = await Article.aggregate([
      { $match: live },
      { $group: { _id: { $toLower: { $trim: { input: '$title' } } }, ids: { $push: '$_id' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ])
    return { _id: { $in: rows.flatMap(row => row.ids) } }
  }
  if (!['links', 'resources'].includes(key)) return {}
  const missing = []
  const slugs = key === 'links' ? new Set(await Article.distinct('slug', { ...live, status: 'published' })) : null
  // 不访问外部网站，不暴露私有文件；旧路径不在登记表时仅提示人工核对。
  const cursor = Article.find(live).select('contentMarkdown cover resources document.originalUrl document.previewUrl').lean().cursor()
  await cursor.eachAsync(async rows => {
    const checks = rows.map(row => {
      if (slugs) {
        const links = [...String(row.contentMarkdown).matchAll(/\]\(\s*\/(?:console\/(?:article-directory\/)?)?articles\/([^?#)\s]+)/g)]
        if (links.some(match => {
          try { return !slugs.has(decodeURIComponent(match[1])) } catch { return true }
        })) missing.push(row._id)
        return []
      }
      const urls = [row.cover, ...extractArticleContentMediaUrls(row.contentMarkdown),
        ...(row.resources || []).map(item => item.url), row.document?.originalUrl, row.document?.previewUrl]
      return urls.map(getResourcePath).filter(Boolean)
    })
    const paths = [...new Set(checks.flat())]
    if (!paths.length) return
    const found = await Media.find({ deletedAt: null, accessScope: 'public', $or: [
      { _id: { $in: paths.map(getResourceId).filter(Boolean) } }, { url: { $in: paths } },
      { storageKey: { $in: paths.filter(p => p.startsWith('/uploads/')).map(p => 'public/' + p.slice(9)) } }
    ] }).select('url storageKey').lean()
    const available = new Set(found.flatMap(row => [...getResourceAliases(row), String(row._id)]))
    checks.forEach((urls, i) => {
      if (urls.some(url => !available.has(url) && !available.has(getResourceId(url)))) missing.push(rows[i]._id)
    })
  }, { batchSize: 50 })
  return { _id: { $in: missing } }
}
