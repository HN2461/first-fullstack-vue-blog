import request from 'supertest'
import { ARTICLE_STATUS, USER_ROLES } from '#constants/domain'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { signAccessToken } from '../src/utils/jwt.js'
import { saveArticleReview } from '#modules/content/services/articleReview.service.js'
import { listArticles } from '#modules/content/services/article.service.js'
import { User } from '#modules/user/models/User.js'
import { Article } from '#modules/content/models/Article.js'
import { Category } from '#modules/content/models/Category.js'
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
    username: 'admin',
    email: `admin-${Date.now()}-${Math.random()}@example.com`,
    passwordHash: 'hashed-password',
    role: USER_ROLES.ADMIN
  })
}

describe('public reader routes', () => {
  let admin
  let category
  let tag

  beforeAll(async () => {
    await connectTestDatabase()
  })

  beforeEach(async () => {
    await clearTestDatabase()
    admin = await createAdmin()
    category = await createCategory({
      name: 'Node.js',
      slug: 'node-js'
    })
    tag = await createTag({
      name: 'Express',
      slug: 'express'
    })
    await createArticle({
      title: '已发布文章',
      slug: 'published-post',
      summary: '这篇文章应该出现在前台',
      contentMarkdown: '# 已发布文章\n\nExpress reader content',
      category: category.id,
      tags: [tag.id],
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)
    await createArticle({
      title: '草稿文章',
      slug: 'draft-post',
      summary: '这篇文章不应该出现在前台',
      contentMarkdown: '# 草稿文章',
      status: ARTICLE_STATUS.DRAFT
    }, admin)
  })

  afterAll(async () => {
    await disconnectTestDatabase()
  })

  it('returns public homepage summary', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/home')
      .expect(200)

    expect(response.body.data.stats.articleCount).toBe(1)
    expect(response.body.data.recentArticles).toHaveLength(1)
    expect(response.body.data.recentArticles[0].slug).toBe('published-post')
    expect(response.body.data.recentArticles[0]).not.toHaveProperty('contentMarkdown')
    expect(response.body.data.recentArticles[0]).not.toHaveProperty('resources')
  })

  it('returns classic homepage totals without exposing member articles and their taxonomy', async () => {
    const app = createApp()
    const memberCategory = await createCategory({ name: '成员分类', slug: 'member-category' })
    const memberTag = await createTag({ name: '成员标签', slug: 'member-tag' })
    await Promise.all([
      createCategory({ name: '空分类', slug: 'empty-category' }),
      createCategory({ name: '隐藏分类', slug: 'hidden-category', status: 'hidden' }),
      Category.create({ name: '系统分类', slug: 'system-category', isSystem: true }),
      createTag({ name: '隐藏标签', slug: 'hidden-tag', status: 'hidden' })
    ])
    const legacyArticle = await createArticle({
      title: '成员文章',
      slug: 'member-overview-post',
      contentMarkdown: '# 成员文章',
      category: memberCategory.id,
      tags: [memberTag.id],
      status: ARTICLE_STATUS.PUBLISHED,
      isRecommended: true
    }, admin)
    const deletedArticle = await createArticle({
      title: '已删除的文章',
      slug: 'deleted-overview-post',
      contentMarkdown: '# 已删除的文章',
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)
    await Promise.all([
      Article.collection.updateOne({ slug: legacyArticle.slug }, { $unset: { audience: '' } }),
      Article.updateOne({ _id: deletedArticle.id }, { deletedAt: new Date() })
    ])

    const guest = await request(app).get('/api/public/home').expect(200)
    expect(guest.body.data.stats).toEqual({ articleCount: 1, categoryCount: 1, tagCount: 1 })
    expect(guest.body.data.overviewStats).toEqual({ articleCount: 2, categoryCount: 3, tagCount: 3 })
    expect(guest.body.data.categories.map((item) => item.slug)).toEqual([category.slug])
    expect(guest.body.data.tags.map((item) => item.slug)).toEqual([tag.slug])
    expect(guest.body.data.recentArticles.map((item) => item.slug)).toEqual(['published-post'])
    expect(guest.body.data.recommendedArticles).toEqual([])

    const member = await request(app)
      .get('/api/public/home')
      .set('Authorization', 'Bearer ' + signAccessToken(admin))
      .expect(200)
    expect(member.body.data.overviewStats).toEqual(guest.body.data.overviewStats)
    expect(member.body.data.recommendedArticles.map((item) => item.slug)).toEqual([legacyArticle.slug])
  })

  it('keeps legacy articles member-only throughout discovery until explicitly opened', async () => {
    const app = createApp()
    const old = await createArticle({
      title: 'membermanual', slug: 'membermanual', contentMarkdown: 'membermanual', status: 'published'
    }, admin)
    await Article.collection.updateOne({ slug: old.slug }, { $unset: { audience: '' } })
    const path = '/api/public/articles/' + old.slug
    const token = signAccessToken(admin)
    await request(app).get(path).expect(404)
    await request(app).get(path).set('Authorization', 'Bearer ' + token).expect(200)
    for (const path of ['/api/public/home', '/api/public/articles', '/api/public/knowledge-menu',
      '/api/public/articles/published-post']) {
      const response = await request(app).get(path).expect(200)
      expect(JSON.stringify(response.body.data)).not.toContain('"slug":"membermanual"')
    }
    await request(app).get('/api/public/articles/' + old.id + '/comments').expect(404)
    const settings = { audience: 'public', applicableVersion: '1.x', verifiedOn: '2026-01-01', nextReviewOn: '2026-01-02', expectedUpdatedAt: old.updatedAt.toISOString() }
    const verified = await saveArticleReview(old.id, settings, admin._id)
    expect(verified.verifiedOn).toBe('2026-01-01')
    await request(app).get(path).expect(200)
    expect((await listArticles({ reviewDue: 'true' })).items.map((row) => row.slug)).toEqual([old.slug])
    await expect(saveArticleReview(old.id, settings, admin._id)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('lists only published articles', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/articles')
      .expect(200)

    expect(response.body.data.items).toHaveLength(1)
    expect(response.body.data.items[0].slug).toBe('published-post')
  })

  it('returns article detail by slug', async () => {
    const app = createApp()

    const response = await request(app)
      .get('/api/public/articles/published-post')
      .expect(200)

    expect(response.body.data.title).toBe('已发布文章')
    expect(response.body.data.contentMarkdown).toContain('Express reader content')
    expect(response.body.data.readingNeighbors).toMatchObject({
      previous: [],
      next: [],
      related: [],
      position: 1,
      total: 1,
      displayedCount: 0
    })
  })

  it('returns same-category neighbors in directory order', async () => {
    const app = createApp()

    for (let index = 1; index <= 7; index += 1) {
      await createArticle({
        title: `顺序文章${index}`,
        slug: `ordered-post-${index}`,
        contentMarkdown: `# 顺序文章${index}`,
        category: category.id,
        sortOrder: (index + 1) * 10,
        audience: 'public',
        status: ARTICLE_STATUS.PUBLISHED
      }, admin)
    }

    const response = await request(app)
      .get('/api/public/articles/ordered-post-4')
      .expect(200)

    expect(response.body.data.readingNeighbors.previous.map((item) => item.slug)).toEqual([
      'ordered-post-3',
      'ordered-post-2',
      'ordered-post-1'
    ])
    expect(response.body.data.readingNeighbors.next.map((item) => item.slug)).toEqual([
      'ordered-post-5',
      'ordered-post-6',
      'ordered-post-7'
    ])
    expect(response.body.data.readingNeighbors.related).toEqual([])
    expect(response.body.data.readingNeighbors.displayedCount).toBe(6)
  })

  it('fills the immersive reading list to six articles at category boundaries', async () => {
    const app = createApp()

    for (let index = 1; index <= 5; index += 1) {
      await createArticle({
        title: `边界文章${index}`,
        slug: `boundary-post-${index}`,
        contentMarkdown: `# 边界文章${index}`,
        category: category.id,
        sortOrder: (index + 1) * 10,
        audience: 'public',
        status: ARTICLE_STATUS.PUBLISHED
      }, admin)
    }

    const otherCategory = await createCategory({
      name: '补充分类',
      slug: 'reading-fallback',
      description: '用于验证连续阅读补足逻辑'
    })
    await createArticle({
      title: '目录补充文章',
      slug: 'directory-fallback-post',
      contentMarkdown: '# 目录补充文章',
      category: otherCategory.id,
      sortOrder: 5,
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)

    const response = await request(app)
      .get('/api/public/articles/boundary-post-1')
      .expect(200)

    expect(response.body.data.readingNeighbors.previous).toHaveLength(1)
    expect(response.body.data.readingNeighbors.next).toHaveLength(3)
    expect(response.body.data.readingNeighbors.related).toHaveLength(2)
    expect(response.body.data.readingNeighbors.related.map((item) => item.slug)).toContain('directory-fallback-post')
    expect(response.body.data.readingNeighbors.displayedCount).toBe(6)
  })

  it('increments views without changing article update time', async () => {
    const app = createApp()
    const beforeRead = await Article.findOne({ slug: 'published-post' }).lean()

    await request(app)
      .get('/api/public/articles/published-post')
      .expect(200)

    const afterRead = await Article.findOne({ slug: 'published-post' }).lean()

    expect(afterRead.viewCount).toBe((beforeRead.viewCount || 0) + 1)
    expect(afterRead.updatedAt.toISOString()).toBe(beforeRead.updatedAt.toISOString())
  })

  it('does not expose draft article detail', async () => {
    const app = createApp()

    await request(app)
      .get('/api/public/articles/draft-post')
      .expect(404)
  })

  it('filters by category, tag, and query', async () => {
    const app = createApp()

    const byCategory = await request(app)
      .get('/api/public/articles')
      .query({ category: 'node-js' })
      .expect(200)
    const byTag = await request(app)
      .get('/api/public/articles')
      .query({ tag: 'express' })
      .expect(200)
    const byQuery = await request(app)
      .get('/api/public/search')
      .query({ q: 'reader' })
      .set('Authorization', 'Bearer ' + signAccessToken(admin))
      .expect(200)

    expect(byCategory.body.data.items).toHaveLength(1)
    expect(byTag.body.data.items).toHaveLength(1)
    expect(byQuery.body.data.items).toHaveLength(1)
  })

  it('returns an empty list for unknown category or tag slug instead of failing', async () => {
    const app = createApp()

    const unknownCategory = await request(app)
      .get('/api/public/articles?category=missing-category')
      .expect(200)

    expect(unknownCategory.body.data.items).toEqual([])
    expect(unknownCategory.body.data.total).toBe(0)

    const unknownTag = await request(app)
      .get('/api/public/articles?tag=missing-tag')
      .expect(200)

    expect(unknownTag.body.data.items).toEqual([])
    expect(unknownTag.body.data.total).toBe(0)
  })

  it('includes descendant category articles when filtering by a parent category', async () => {
    const app = createApp()
    const childCategory = await createCategory({
      name: 'Express',
      slug: 'express-child',
      parent: category.id
    })

    await createArticle({
      title: '子分类文章',
      slug: 'child-category-post',
      summary: '这篇文章属于 Node.js 的子分类',
      contentMarkdown: '# 子分类文章',
      category: childCategory.id,
      audience: 'public',
      status: ARTICLE_STATUS.PUBLISHED
    }, admin)

    const response = await request(app)
      .get('/api/public/articles')
      .query({ category: 'node-js', pageSize: 20 })
      .expect(200)

    expect(response.body.data.items.map((item) => item.slug)).toEqual(
      expect.arrayContaining(['published-post', 'child-category-post'])
    )
  })
})
