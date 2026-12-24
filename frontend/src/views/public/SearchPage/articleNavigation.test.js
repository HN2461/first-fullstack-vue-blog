// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { Input, Button, Checkbox, Empty, Pagination } from 'ant-design-vue'
import SearchPage from './index.vue'
import ArticleListPage from '../ArticleListPage/index.vue'
import { getSearchSuggestions, searchPublicArticles, listPublicArticles } from '@/services/public'

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { id: 'reader' } }) }))
vi.mock('@/services/public', () => ({
  getSearchSuggestions: vi.fn(),
  searchPublicArticles: vi.fn(),
  listPublicArticles: vi.fn()
}))

const item = { id: 'a1', slug: 'example', title: 'Vue 组件设计' }
const response = { total: 1, items: [item], page: 1, pageSize: 10 }
let app
let router
let root
let scrollTo

beforeEach(() => {
  vi.resetAllMocks()
  // jsdom 没有媒体查询，分页控件需要它订阅断点变化。
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn() }))
  localStorage.clear()
  scrollTo = vi.fn()
  root = document.createElement('main')
  root.className = 'enterprise-content'
  root.scrollTo = scrollTo
  document.body.appendChild(root)
  getSearchSuggestions.mockResolvedValue({ items: [item] })
  searchPublicArticles.mockResolvedValue(response)
  listPublicArticles.mockResolvedValue(response)
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/console/search', name: 'ConsoleSearch', component: SearchPage },
      { path: '/articles', name: 'PublicArticles', component: ArticleListPage },
      { path: '/categories/:category', component: ArticleListPage },
      { path: '/tags/:tag', component: ArticleListPage },
      { path: '/console/article-directory/articles/:slug', component: { render: () => h('article', '正文') } }
    ]
  })
})

afterEach(() => {
  app?.unmount()
  root.remove()
  vi.unstubAllGlobals()
})

async function mountPage(path) {
  await router.push(path)
  app = createApp({ render: () => h(RouterView) })
  app.use(router)
  for (const component of [Input, Button, Checkbox, Empty, Pagination]) app.use(component)
  app.mount(root)
  await nextTick()
  await nextTick()
}

async function typeKeyword(value) {
  const input = root.querySelector('input')
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  return input
}

it('公开文章与无名称的分类、标签之间复用组件时，每次只拉取当前列表一次', async () => {
  await mountPage('/articles?page=abc&pageSize=-1')
  expect(listPublicArticles).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ page: 1, pageSize: 10 }))
  await router.push('/categories/100%25')
  await nextTick()
  expect(root.querySelector('h2').textContent).toContain('100%')
  expect(listPublicArticles).toHaveBeenLastCalledWith(expect.objectContaining({ category: '100%' }))
  await router.push('/tags/vue')
  await nextTick()
  expect(listPublicArticles).toHaveBeenCalledTimes(3)
  expect(listPublicArticles).toHaveBeenLastCalledWith(expect.objectContaining({ tag: 'vue', category: undefined }))
})

it('旧链接超出末页时保留分类，改用有效页码并回到可见首行', async () => {
  listPublicArticles.mockResolvedValue({ ...response, total: 12 })
  await mountPage('/categories/vue?page=99')
  await vi.waitFor(() => expect(router.currentRoute.value.query.page).toBe('2'))
  expect(listPublicArticles).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'vue', page: 2 }))
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
})

it('中文输入法确认不提交，直接回车保留用户原词，按方向键才采用建议', async () => {
  await mountPage('/console/search')
  const input = await typeKeyword('Vue')
  await vi.waitFor(() => expect(root.querySelector('[role=option]')).toBeTruthy())
  const key = (key, isComposing = false) => input.dispatchEvent(new KeyboardEvent('keydown', {
    bubbles: true, key, isComposing
  }))
  key('Enter', true)
  expect(searchPublicArticles).not.toHaveBeenCalled()
  key('Enter')
  await vi.waitFor(() => expect(router.currentRoute.value.query.q).toBe('Vue'))
  expect(searchPublicArticles).toHaveBeenCalledTimes(1)
  await typeKeyword('组件')
  await vi.waitFor(() => expect(root.querySelector('[role=option]')).toBeTruthy())
  key('ArrowDown')
  key('Enter')
  await vi.waitFor(() => expect(router.currentRoute.value.query.q).toBe(item.title))
})

it('从详情返回恢复页码和筛选，清除关键词后不允许旧结果重新显示', async () => {
  searchPublicArticles.mockResolvedValue({ ...response, total: 31 })
  const path = '/console/search?q=Vue&category=front&tag=js&page=2&pageSize=20'
  await mountPage(path)
  expect(searchPublicArticles).toHaveBeenCalledWith(expect.objectContaining({
    q: 'Vue', category: 'front', tag: 'js', page: 2, pageSize: 20
  }))
  await router.push('/console/article-directory/articles/example')
  router.back()
  await vi.waitFor(() => expect(root.querySelector('.csdn-search__item')).toBeTruthy())
  expect(router.currentRoute.value.fullPath).toBe(path)
  const pending = deferredResult()
  searchPublicArticles.mockReturnValueOnce(pending.promise)
  root.querySelector('.csdn-search__resultbar button').click()
  await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({ q: 'Vue', tag: 'js', pageSize: '20' }))
  await typeKeyword('')
  await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({ pageSize: '20' }))
  pending.resolve(response)
  await nextTick()
  await nextTick()
  expect(root.querySelector('.csdn-search__item')).toBeNull()
  expect(root.textContent).toContain('输入关键词后开始检索')
})

it('按 Esc 后已经在途的建议不会重新展开', async () => {
  const pending = deferredResult()
  getSearchSuggestions.mockReturnValueOnce(pending.promise)
  await mountPage('/console/search')
  const input = await typeKeyword('Vue')
  await vi.waitFor(() => expect(getSearchSuggestions).toHaveBeenCalledOnce())
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  pending.resolve({ items: [item] })
  await nextTick()
  await nextTick()
  expect(root.querySelector('[role=option]')).toBeNull()
})

// 项目支持 Node 20，使用可手动完成的请求来模拟迟到响应。
function deferredResult() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}
