import request from 'supertest'
import { ARTICLE_STATUS, USER_ROLES } from '#constants/domain'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Reaction } from '#modules/interaction/models/Reaction.js'
import { signAccessToken } from '#utils/jwt.js'
import { createApp } from '../src/app.js'
import { Article } from '#modules/content/models/Article.js'
import { User } from '#modules/user/models/User.js'
import { createArticle } from '#modules/content/services/article.service.js'
import { createCategory } from '#modules/content/services/category.service.js'
import { createTag } from '#modules/content/services/tag.service.js'
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase
} from './helpers/testDatabase.js'

async function createAdmin() {
  return User.create({
    username: 'admin-' + Math.random().toString(36).slice(2, 9),
    email: `admin-${Date.now()}-${Math.random()}@example.com`,
    passwordHash: 'hashed-password',
    role: USER_ROLES.ADMIN
  })
}

describe('search routes', () => {
  let admin
  let category
  let tag
  let authorization

  beforeAll(async () => {
    await connectTestDatabase()
  })

  beforeEach(async () => {
    await clearTestDatabase()
    admin = await createAdmin()
    authorization = { Authorization: 'Bearer ' + signAccessToken(admin) }
    category = await createCategory({
      name: 'Node.js',
      slug: 'node-js'
    })
    tag = await createTag({
      name: 'Express',
      slug: 'express'
    })

    // 创建多篇已发布文章用于搜索测试
    await createArticle({
      title: 'MongoDB 索引优化指南',
      slug: 'mongodb-index-guide',
      summary: '深入讲解 MongoDB 复合索引与查询优化策略',
      contentMarkdown: '# MongoDB 索引优化\n\n复合索引是提升查询性能的关键手段。ESR 原则帮助你正确排列索引字段顺序。',
      category: category.id,
      tags: [tag.id],
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)

    await createArticle({
      title: 'Express 中间件原理',
      slug: 'express-middleware',
      summary: '从源码角度解读 Express 洋葱模型与中间件执行机制',
      contentMarkdown: '# Express 中间件\n\n中间件是 Express 的核心概念，理解洋葱模型对编写高效 Node.js 应用至关重要。',
      category: category.id,
      tags: [tag.id],
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)

    await createArticle({
      title: 'Node.js 与 MongoDB 构建 Express API',
      slug: 'node-mongodb-express-api',
      summary: '一篇同时覆盖 Node.js、MongoDB、Express 的综合实践文章',
      contentMarkdown: '# 全栈 API 实战\n\n本文通过 Node.js、Express 与 MongoDB 组合构建企业知识库接口，包含索引、检索与性能调优。',
      category: category.id,
      tags: [tag.id],
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED,
      isRecommended: true
    }, admin)

    await createArticle({
      title: 'Vue3 组合式 API 实战',
      slug: 'vue3-composition-api',
      summary: '深入理解 Vue3 Composition API 的设计理念与最佳实践',
      contentMarkdown: '# Vue3 组合式 API\n\nComposition API 让逻辑复用更加灵活，是 Vue3 最重要的特性之一。',
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)

    // 草稿不应出现在搜索结果中
    await createArticle({
      title: 'MongoDB 草稿文章',
      slug: 'mongodb-draft',
      summary: '这篇关于 MongoDB 的草稿不应被搜索到',
      contentMarkdown: 'MongoDB 草稿内容',
      status: ARTICLE_STATUS.DRAFT
    }, admin)

    await Article.updateOne({ slug: 'express-middleware' }, { $set: { viewCount: 120 } })
    await Article.updateOne({ slug: 'mongodb-index-guide' }, { $set: { viewCount: 40 } })
    await Article.updateOne({ slug: 'node-mongodb-express-api' }, { $set: { viewCount: 260 } })
  })

  afterAll(async () => {
    await disconnectTestDatabase()
  })

  it('全文搜索、搜索建议与列表关键词均要求登录，普通成员可以搜索', async () => {
    const app = createApp()
    const member = await User.create({
      username: 'search-member',
      email: 'search-member@example.com',
      passwordHash: 'hashed-password',
      role: USER_ROLES.USER
    })
    const auth = { Authorization: 'Bearer ' + signAccessToken(member) }

    for (const [path, query] of [
      ['/api/public/search', { q: 'Mongo' }],
      ['/api/public/search/suggest', { q: 'Mongo' }],
      ['/api/public/articles', { q: 'Mongo' }],
      ['/api/public/articles', { search: 'Mongo' }]
    ]) {
      const guest = await request(app).get(path).query(query).expect(401)
      expect(guest.body.code).toBe('UNAUTHORIZED')
      const loggedIn = await request(app).get(path).query(query).set(auth).expect(200)
      expect(loggedIn.body.data.items.map((item) => item.slug)).toContain('mongodb-index-guide')
    }
  })

  it('返回真实代码片段和同一原文行，在已有摘要时也能定位含符号的查询', async () => {
    const article = await Article.findOne({ slug: 'express-middleware' })
    article.contentMarkdown = ['# 示例', '', '## 配置', '```js', 'const cache_key = "<mark>"', '```'].join('\n')
    await article.save()
    const { body } = await request(createApp())
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'cache_key <mark>' })
      .expect(200)
    expect(body.data.items[0]).toMatchObject({ slug: article.slug, matchLine: 5, matchSection: '配置' })
    expect(body.data.items[0].highlightedSnippet).toContain('<mark>&lt;mark&gt;</mark>')
    expect(body.data.items[0].snippet).toContain('const cache_key')
  })

  it('只返回当前账号仍可阅读的收藏，分页总数排除草稿和其他人的收藏', async () => {
    const app = createApp()
    const other = await createAdmin()
    const [published, draft, otherArticle] = await Promise.all([
      Article.findOne({ slug: 'express-middleware' }), Article.findOne({ slug: 'mongodb-draft' }),
      Article.findOne({ slug: 'mongodb-index-guide' })
    ])
    await Reaction.insertMany([[admin, published], [admin, draft], [other, otherArticle]].map(([user, article]) => ({
      user: user._id, targetType: 'article', targetId: article._id, type: 'favorite'
    })))
    const query = { favorites: '1', pageSize: 1, user: other.id }
    await request(app).get('/api/public/articles').query(query).expect(401)
    const auth = { Authorization: 'Bearer ' + signAccessToken(admin) }
    const { body } = await request(app).get('/api/public/articles').query(query).set(auth).expect(200)
    expect(body.data.total).toBe(1)
    expect(body.data.items[0].id).toBe(published.id)
    await Reaction.deleteOne({ user: admin._id, targetId: published._id, type: 'favorite' })
    const cleared = await request(app).get('/api/public/articles').query(query).set(auth).expect(200)
    expect(cleared.body.data.total).toBe(0)
  })

  it('returns search results with relevance scoring', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB' })
      .expect(200)

    expect(response.body.success).toBe(true)
    const data = response.body.data
    expect(data.items.length).toBeGreaterThanOrEqual(1)
    expect(data.items[0].title).toContain('MongoDB')
    expect(data.items[0].relevanceScore).toBeDefined()
    expect(data.items[0].matchedFields).toBeInstanceOf(Array)
    expect(data.items[0].matchedTerms).toContain('MongoDB')
    expect(data.items[0].highlightedTitle).toBeDefined()
    expect(data.items[0].snippet).toBeDefined()
    expect(data.total).toBeGreaterThanOrEqual(1)
    expect(data.tookMs).toBeDefined()
    expect(data.terms).toContain('MongoDB')
    expect(data.meta).toBeDefined()
  })

  it('excludes draft articles from search results', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: '草稿' })
      .expect(200)

    expect(response.body.data.items).toHaveLength(0)
  })

  it('returns facets with categories and tags', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'Express' })
      .expect(200)

    const facets = response.body.data.facets
    expect(facets).toBeDefined()
    expect(facets.categories).toBeInstanceOf(Array)
    expect(facets.tags).toBeInstanceOf(Array)
    // Express 中间件文章属于 Node.js 分类和 Express 标签
    if (facets.categories.length > 0) {
      expect(facets.categories[0]).toHaveProperty('name')
      expect(facets.categories[0]).toHaveProperty('slug')
      expect(facets.categories[0]).toHaveProperty('count')
    }
  })

  it('filters by category slug', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB', category: 'node-js' })
      .expect(200)

    expect(response.body.data.items.length).toBeGreaterThanOrEqual(1)
    response.body.data.items.forEach((item) => {
      expect(item.category.slug).toBe('node-js')
    })
  })

  it('filters by tag slug', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'Express', tag: 'express' })
      .expect(200)

    expect(response.body.data.items.length).toBeGreaterThanOrEqual(1)
  })

  it('supports date sort', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB', sort: 'date' })
      .expect(200)

    expect(response.body.data.items).toBeInstanceOf(Array)
  })

  it('supports views sort', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB', sort: 'views' })
      .expect(200)

    expect(response.body.data.items).toBeInstanceOf(Array)
    expect(response.body.data.items[0].slug).toBe('node-mongodb-express-api')
  })

  it('returns empty results for missing category', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB', category: 'nonexistent' })
      .expect(200)

    expect(response.body.data.items).toHaveLength(0)
    expect(response.body.data.total).toBe(0)
  })

  it('returns empty results when no query provided', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .expect(200)

    expect(response.body.data.items).toHaveLength(0)
    expect(response.body.data.total).toBe(0)
  })

  it('returns search suggestions', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search/suggest')
      .set(authorization)
      .query({ q: 'Mongo' })
      .expect(200)

    expect(response.body.success).toBe(true)
    expect(response.body.data.items).toBeInstanceOf(Array)
    if (response.body.data.items.length > 0) {
      expect(response.body.data.items[0]).toHaveProperty('title')
      expect(response.body.data.items[0]).toHaveProperty('slug')
    }
  })

  it('returns empty suggestions when no query provided', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search/suggest')
      .set(authorization)
      .expect(200)

    expect(response.body.data.items).toHaveLength(0)
  })

  it('highlights matched terms in title and summary', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB' })
      .expect(200)

    const item = response.body.data.items.find((i) => i.title.includes('MongoDB'))
    expect(item).toBeDefined()
    expect(item.highlightedTitle).toContain('<mark>')
    expect(item.highlightedSummary || item.summary).toBeDefined()
    expect(item.highlightedSnippet || item.snippet).toBeDefined()
  })

  it('returns multi-word search results', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB 索引' })
      .expect(200)

    expect(response.body.data.terms).toContain('MongoDB')
    expect(response.body.data.terms).toContain('索引')
  })

  it('supports strict AND mode across multiple terms', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB Express', mode: 'AND' })
      .expect(200)

    expect(response.body.data.items.length).toBeGreaterThanOrEqual(1)
    response.body.data.items.forEach((item) => {
      expect(item.matchedTerms).toContain('MongoDB')
      expect(item.matchedTerms).toContain('Express')
    })
    expect(response.body.data.items[0].slug).toBe('node-mongodb-express-api')
  })

  it('supports OR mode for broader recall', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB Vue3', mode: 'OR' })
      .expect(200)

    const slugs = response.body.data.items.map((item) => item.slug)
    expect(slugs).toContain('mongodb-index-guide')
    expect(slugs).toContain('vue3-composition-api')
  })

  it('supports pagination', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/search')
      .set(authorization)
      .query({ q: 'MongoDB', page: 1, pageSize: 1 })
      .expect(200)

    expect(response.body.data.page).toBe(1)
    expect(response.body.data.pageSize).toBe(1)
    expect(response.body.data.items.length).toBeLessThanOrEqual(1)
  })
})
