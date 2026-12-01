// @vitest-environment jsdom
import { createApp, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeGalleryPlayer from './HomeGalleryPlayer.vue'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
const ids = ['builtin-orbit', 'builtin-tide', 'builtin-pixel']
let app
let images
let hidden

function visibility(value) {
  hidden = value
  document.dispatchEvent(new Event('visibilitychange'))
}

function mount(config = {}, handlers = {}) {
  const host = document.createElement('div')
  app = createApp({
    render: () => h(HomeGalleryPlayer, {
      config: { mode: 'shuffle', selectedIds: ids, intervalMinutes: 15, ...config },
      ...handlers
    })
  })
  app.component('AInput', {
    inheritAttrs: false,
    render() { return h('input', this.$attrs) }
  })
  app.component('AButton', { render() { return h('button', {}, this.$slots.default?.()) } })
  app.component('ATooltip', { render() { return this.$slots.default?.() } })
  app.mount(host)
  return host
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  images = []
  hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.stubGlobal('Image', class {
    constructor() { images.push(this) }
    removeAttribute() {}
  })
})
afterEach(() => {
  app?.unmount()
  app = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('访客首页作品播放', () => {
  it('只预取选中图片，就绪后换画面，页面隐藏、搜索及手动暂停均保留剩余时间', async () => {
    const host = mount()
    expect(images).toHaveLength(1)
    images[0].onload()
    await nextTick()
    const first = host.querySelector('img').getAttribute('src')
    await vi.advanceTimersByTimeAsync(5 * 60000)
    visibility(true)
    await vi.advanceTimersByTimeAsync(16 * 60000)
    visibility(false)
    const input = host.querySelector('input')
    input.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(16 * 60000)
    input.dispatchEvent(new Event('blur'))
    host.querySelector('[aria-label="暂停轮播"]').click()
    await vi.advanceTimersByTimeAsync(16 * 60000)
    expect(images).toHaveLength(1)
    host.querySelector('[aria-label="继续轮播"]').click()
    await vi.advanceTimersByTimeAsync(10 * 60000 - 1)
    expect(images).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(images).toHaveLength(2)
    expect(host.querySelector('img').getAttribute('src')).toBe(first)
    images[1].onload()
    await nextTick()
    expect(host.querySelector('img').getAttribute('src')).not.toBe(first)
  })

  it('仅打开时随机仍可手动切换，刷新继续剩余作品', async () => {
    const host = mount({ intervalMinutes: 0 })
    images[0].onload()
    await nextTick()
    await vi.advanceTimersByTimeAsync(24 * 60 * 60000)
    expect(images).toHaveLength(1)
    host.querySelector('.gallery-portal__buttons button').click()
    images[1].onload()
    app.unmount()
    mount({ intervalMinutes: 0 })
    expect(new Set(images.map(image => image.src)).size).toBe(3)
  })

  it('自动切换图片加载期间切到后台或开始搜索，等恢复后才更新画面与洗牌记录', async () => {
    const host = mount()
    images[0].onload()
    await nextTick()
    const first = host.querySelector('img').getAttribute('src')
    const state = localStorage.getItem('blog-home-gallery-shuffle')
    await vi.advanceTimersByTimeAsync(15 * 60000)
    expect(images).toHaveLength(2)
    host.querySelector('input').dispatchEvent(new Event('focus'))
    visibility(true)
    images[1].onload()
    visibility(false)
    await nextTick()
    expect(host.querySelector('img').getAttribute('src')).toBe(first)
    expect(localStorage.getItem('blog-home-gallery-shuffle')).toBe(state)
    host.querySelector('input').dispatchEvent(new Event('blur'))
    await nextTick()
    expect(host.querySelector('img').getAttribute('src')).toBe(images[1].src)
    expect(localStorage.getItem('blog-home-gallery-shuffle')).not.toBe(state)
  })

  it('加载期间暂停会保留原作，暂停时仍可手动展示已经就绪的下一件', async () => {
    const host = mount()
    images[0].onload()
    await nextTick()
    await vi.advanceTimersByTimeAsync(15 * 60000)
    host.querySelector('[aria-label="暂停轮播"]').click()
    images[1].onload()
    await nextTick()
    expect(host.querySelector('img').getAttribute('src')).toBe(images[0].src)
    host.querySelector('.gallery-portal__buttons button:last-of-type').click()
    await nextTick()
    expect(host.querySelector('img').getAttribute('src')).toBe(images[1].src)
    await vi.advanceTimersByTimeAsync(16 * 60000)
    expect(images).toHaveLength(2)
  })

  it('外链的可选封面失效仍保留原作入口，不加载外站内容', async () => {
    const work = { id: 'work-sound', kind: 'link', category: '声音', title: '作品', imageUrl: '/uploads/cover', linkUrl: 'https://example.org/art' }
    const host = mount({ mode: 'fixed', fixedId: work.id, works: [work] })
    images[0].onerror()
    await nextTick()
    expect(host.querySelector('img')).toBeNull()
    expect(host.querySelector('a').getAttribute('href')).toBe(work.linkUrl)
    expect(host.querySelector('a').getAttribute('rel')).toContain('noopener')
    expect(images.map(image => image.src)).toEqual([work.imageUrl])
  })

  it('固定作品封面失败时回退经典，卸载后不再请求作品', async () => {
    const unavailable = vi.fn()
    mount({ mode: 'fixed', fixedId: ids[0] }, { onUnavailable: unavailable })
    images[0].onerror()
    expect(unavailable).toHaveBeenCalledOnce()
    app.unmount()
    app = null
    visibility(false)
    await vi.advanceTimersByTimeAsync(60 * 60000)
    expect(images).toHaveLength(1)
  })
})
