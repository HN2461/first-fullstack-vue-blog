// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { routeLocationKey, routerKey } from 'vue-router'
import Antd, { message } from 'ant-design-vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { builtinPhotos, emptyPhoto, galleryFrom, galleryPayload } from '@/components/weather/weatherGallery'
import WeatherGallerySettings from './WeatherGallerySettings.vue'
import http from '@/services/http'

vi.mock('@/services/http', async original => ({ ...await original(), default: { get: vi.fn(), put: vi.fn() } }))
const endpoint = '/api/admin/settings/weather-gallery'
let app
const button = label => [...document.querySelectorAll('button')].find(item => item.textContent.replace(/\s+/g, '') === label)
const tab = label => [...document.querySelectorAll('[role="tab"]')].find(item => item.textContent.includes(label))
function mount(query = {}) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp(WeatherGallerySettings)
  app.provide(routeLocationKey, { query })
  app.provide(routerKey, { replace: vi.fn() })
  app.use(createPinia()).use(Antd).mount(host)
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const getStyle = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => getStyle(element))
  vi.spyOn(message, 'success').mockImplementation(() => {})
  http.get.mockImplementation(async path => path === endpoint ? { configured: false } : [])
  http.put.mockImplementation(async (_, data) => ({ ...data, configured: true }))
})
afterEach(async () => {
  app?.unmount()
  await nextTick()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('管理工作台风景', { timeout: 30000 }, () => {
  it('打开后才读取，切换图库、固定风景，提交纯配置，失败后可以重试', async () => {
    mount()
    expect(http.get).not.toHaveBeenCalled()
    button('管理风景与展示').click()
    await vi.waitFor(() => expect(tab('风景图库')).toBeTruthy())
    tab('风景图库').click()
    await vi.waitFor(() => expect(document.querySelectorAll('.grid article')).toHaveLength(builtinPhotos.size))
    const input = document.querySelector('input[aria-label="搜索风景"]')
    input.value = 'gongga.webp'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(document.querySelectorAll('.grid article')).toHaveLength(1)
    vi.spyOn(message, 'info').mockImplementation(() => {})
    button('固定').click()
    await nextTick()
    http.put.mockRejectedValueOnce(new Error('保存失败请重试'))
    button('保存背景配置').click()
    await vi.waitFor(() => expect(document.body.textContent).toContain('保存失败请重试'))
    const [path, data] = http.put.mock.calls[0]
    expect(path).toBe(endpoint)
    expect(data.playback).toMatchObject({ mode: 'fixed', fixedId: 'gongga' })
    expect(data.works[0]).not.toHaveProperty('imageUrl')
    button('保存背景配置').click()
    await vi.waitFor(() => expect(message.success).toHaveBeenCalledOnce())
  })

  it.each([99, 100])('保留全部内置图及 %i 张自定义风景时按剩余容量开放收录', async count => {
    const gallery = galleryPayload(galleryFrom())
    gallery.works.push(...Array.from({ length: count }, (_, i) => ({
      ...emptyPhoto('photo-' + i), title: '自定义风景' + i, imageMediaId: 'a'.repeat(24)
    })))
    http.get.mockResolvedValueOnce({ ...gallery, configured: true })
    const warning = vi.spyOn(message, 'warning').mockImplementation(() => {})
    mount()
    button('管理风景与展示').click()
    await vi.waitFor(() => expect(tab('图片来源')).toBeTruthy())
    tab('图片来源').click()
    await vi.waitFor(() => expect(button('收录图片')).toBeTruthy())
    button('收录图片').click()
    if (count === 100) {
      expect(warning).toHaveBeenCalledWith('图库已满，请先移除不再使用的风景')
    } else {
      await vi.waitFor(() => expect(document.querySelector('.editor')).toBeTruthy())
    }
  })

  it('工作台直达目标照片，取景编辑保存时保留同图多组匹配', async () => {
    mount({ settingKey: 'weatherGallery', photo: 'west-lake' })
    await vi.waitFor(() => expect(document.querySelector('.editor input[placeholder="请输入名称"]')).toBeTruthy())
    const title = document.querySelector('.editor input[placeholder="请输入名称"]')
    title.value = '西湖亭榭'
    title.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    button('应用到图库').click()
    await nextTick()
    tab('天气匹配').click()
    await vi.waitFor(() => expect(document.querySelectorAll('.matching nav button')).toHaveLength(12))
    button('下移').click()
    await nextTick()
    button('保存背景配置').click()
    await vi.waitFor(() => expect(http.put).toHaveBeenCalledOnce())
    const payload = http.put.mock.calls[0][1]
    expect(payload.groups.sun[0]).toBe('fairy-lake')
    expect(payload.works[0].title).toBe('西湖亭榭')
    expect(payload.groups.rain).toContain('west-lake')
    expect(payload.groups.cloud).toContain('west-lake')
  })
})
