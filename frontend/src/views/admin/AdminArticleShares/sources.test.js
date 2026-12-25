import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, reactive } from 'vue'
import { message } from 'ant-design-vue'
import { createAdminArticleShare, listArticleShareSources } from '@/services/articleShare'
import ShareSourceSelect from '@/components/article-share/ShareSourceSelect.vue'
import ArticleShares from './index.vue'

const state = vi.hoisted(() => ({ route: null }))
vi.mock('vue', async original => ({
  ...await original(),
  useSSRContext: () => ({ modules: new Set() }),
  onMounted: vi.fn(),
  onBeforeUnmount: vi.fn(),
  onDeactivated: vi.fn()
}))
vi.mock('vue-router', () => ({ useRoute: () => state.route }))
vi.mock('@/components/BlogTable.vue', () => ({ default: {} }))
vi.mock('@/services/articleShare', () => ({
  listArticleShareSources: vi.fn(),
  createAdminArticleShare: vi.fn(),
  listAdminArticleShares: vi.fn()
}))

const first = 'a'.repeat(24)
const second = 'b'.repeat(24)
let scope
const setup = (component, props = {}, emit = vi.fn()) =>
  scope.run(() => component.setup(props, { expose: vi.fn(), emit }))

beforeEach(() => {
  scope = effectScope()
  state.route = reactive({ name: 'AdminArticleShares', query: { articleId: first } })
  vi.clearAllMocks()
  vi.spyOn(message, 'success').mockImplementation(() => {})
  vi.spyOn(message, 'warning').mockImplementation(() => {})
  createAdminArticleShare.mockResolvedValue({ id: 'ok' })
})
afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
})

describe('共享阅读管理页与选择器', () => {
  it('路由带入旧文章并在切换时更新 ID，单篇、目录、跨页多选各自只提交当前范围', async () => {
    const view = setup(ArticleShares)
    expect(view.createVisible.value).toBe(true)
    expect(view.form.value.articleId).toBe(first)
    const key = view.sourceKey.value
    state.route.query.articleId = second
    await nextTick()
    expect(view.sourceKey.value).toBeGreaterThan(key)
    expect(view.form.value.articleId).toBe(second)
    await view.createShare()
    expect(createAdminArticleShare.mock.calls[0][0]).toMatchObject({ articleId: second, scopeType: 'article' })
    expect(createAdminArticleShare.mock.calls[0][0]).not.toHaveProperty('articleIds')
    Object.assign(view.form.value, { scopeType: 'category', categoryId: first, articleIds: [second, first] })
    await view.createShare()
    expect(createAdminArticleShare.mock.calls[1][0]).toMatchObject({ categoryId: first, scopeType: 'category' })
    expect(createAdminArticleShare.mock.calls[1][0]).not.toHaveProperty('articleId')
    view.form.value.scopeType = 'articles'
    await view.createShare()
    expect(createAdminArticleShare.mock.calls[2][0]).toMatchObject({ articleIds: [second, first] })
    expect(createAdminArticleShare.mock.calls[2][0]).not.toHaveProperty('categoryId')
  })

  it('跨搜索保留标签，父表单只接收按选中顺序排列的文章编号', async () => {
    const emit = vi.fn()
    listArticleShareSources.mockResolvedValueOnce({
      articles: [{ id: second, title: '当前搜索' }],
      selectedArticles: [{ id: first, title: '上次搜索' }]
    })
    const picker = setup(ShareSourceSelect, { multiple: true, value: [first] }, emit)
    await picker.load()
    expect(picker.selection.value).toEqual([{ value: first, label: '上次搜索' }])
    picker.change([...picker.selection.value, ...picker.options.value])
    expect(emit).toHaveBeenCalledWith('update:value', [first, second])
  })

  it('路由指向的文章已下架时清除预选项并提示', async () => {
    const emit = vi.fn()
    listArticleShareSources.mockResolvedValueOnce({ articles: [], selectedArticles: [] })
    const picker = setup(ShareSourceSelect, { value: first }, emit)
    await picker.load()
    await nextTick()
    expect(emit).toHaveBeenCalledWith('update:value', undefined)
    expect(message.warning).toHaveBeenCalledOnce()
  })
})
