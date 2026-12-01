// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import Antd, { message } from 'ant-design-vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeGallerySettings from './HomeGallerySettings.vue'
import { useSiteStore } from '@/stores/site'
import http from '@/services/http'
import { HOME_GALLERY_SOURCES } from '@/utils/homeGalleryCatalog'

vi.mock('@/services/http', () => ({ default: { get: vi.fn(), put: vi.fn() } }))
const endpoint = '/api/admin/settings/home-gallery'
const coverId = 'a'.repeat(24)
let app
let pinia

function button(label) {
  return [...document.querySelectorAll('button')].find((item) => item.textContent.replace(/\s+/g, '') === label)
}

function mount() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  pinia = createPinia()
  app = createApp(HomeGallerySettings)
  app.use(pinia).use(Antd).mount(host)
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const getStyle = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => getStyle(element))
  vi.spyOn(message, 'success').mockImplementation(() => {})
})

afterEach(async () => {
  app?.unmount()
  await nextTick()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('超级管理员首页设置', { timeout: 30000 }, () => {
  it('仅打开时加载；独立保存轮播间隔、跨午夜时段与图片身份，更新同一会话的首页标记', async () => {
    const work = { id: 'work-demo', title: '夜晚', category: '摄影', kind: 'link', linkUrl: 'https://example.com/', imageMediaId: coverId, imageUrl: '/api/resources/' + coverId + '/content' }
    const config = { mode: 'shuffle', fixedId: '', intervalMinutes: 0, selectedIds: [], works: [work], schedules: [{ start: '23:00', end: '06:00', selectedIds: [work.id] }] }
    http.get.mockResolvedValue(config)
    http.put.mockImplementation(async (_, input) => input)
    mount()
    expect(http.get).not.toHaveBeenCalled()
    button('管理作品与播放').click()
    await vi.waitFor(() => expect(button('30分钟')).toBeTruthy())
    expect(http.get).toHaveBeenCalledWith(endpoint)
    button('30分钟').click()
    await nextTick()
    button('保存首页配置').click()
    await vi.waitFor(() => expect(http.put).toHaveBeenCalledOnce())
    const [path, payload] = http.put.mock.calls[0]
    expect(path).toBe(endpoint)
    expect(payload.intervalMinutes).toBe(30)
    expect(payload.schedules).toEqual(config.schedules)
    expect(payload.works[0].imageMediaId).toBe(coverId)
    expect(payload.works[0]).not.toHaveProperty('imageUrl')
    expect(useSiteStore(pinia).profile.homeGalleryEnabled).toBe(true)
  })

  it('作品筛选批量只改匹配项，保存失败保留选择并允许重试', async () => {
    http.get.mockResolvedValue({ mode: 'shuffle', fixedId: '', intervalMinutes: 15, selectedIds: ['builtin-wave'], works: [], schedules: [] })
    http.put.mockRejectedValueOnce(new Error('暂时无法保存')).mockImplementation(async (_, input) => input)
    mount()
    button('管理作品与播放').click()
    const libraryTab = () => [...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent.includes('作品库'))
    await vi.waitFor(() => expect(libraryTab()).toBeTruthy())
    libraryTab().click()
    const search = () => document.querySelector('input[aria-label="搜索作品"]')
    await vi.waitFor(() => expect(search()).toBeTruthy())
    search().value = '像素'
    search().dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    button('加入筛选结果').click()
    await nextTick()
    button('保存首页配置').click()
    await vi.waitFor(() => expect(document.body.textContent).toContain('暂时无法保存'))
    expect(http.put.mock.calls[0][1].selectedIds).toEqual(['builtin-wave', 'builtin-pixel'])
    button('保存首页配置').click()
    await vi.waitFor(() => expect(message.success).toHaveBeenCalledOnce())
    expect(http.put.mock.calls[1][1].selectedIds).toEqual(['builtin-wave', 'builtin-pixel'])
  })

  it('外站检索编码作品关键词，同时保留本地来源列表', async () => {
    http.get.mockResolvedValue({ mode: 'classic', intervalMinutes: 0, fixedId: '', selectedIds: [], works: [], schedules: [] })
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    mount()
    button('管理作品与播放').click()
    const sourceTab = () => [...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent.includes('作品来源'))
    await vi.waitFor(() => expect(sourceTab()).toBeTruthy())
    sourceTab().click()
    const search = () => document.querySelector('input[aria-label="站外作品关键词"]')
    await vi.waitFor(() => expect(search()).toBeTruthy())
    const keyword = '海浪 & 星光'
    search().value = keyword
    search().dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    const provider = HOME_GALLERY_SOURCES.find((source) => source.searchUrl)
    expect(document.querySelectorAll('.gallery-sources li')).toHaveLength(HOME_GALLERY_SOURCES.length)
    document.querySelector('.gallery-source-search').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    expect(open).toHaveBeenCalledWith(provider.searchUrl.replace('{query}', encodeURIComponent(keyword)), '_blank', 'noopener,noreferrer')
  })
})
