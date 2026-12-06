// @vitest-environment jsdom
import { createApp, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomeGalleryPlayer from './HomeGalleryPlayer.vue'

vi.mock('@/components/SiteBeianLinks.vue', () => ({ default: { render: () => null } }))
vi.mock('./GalleryMotion.vue', () => ({ default: { render: () => null } }))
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
      siteTitle: '测试站点',
      config: { mode: 'shuffle', selectedIds: ids, intervalMinutes: 15, ...config },
      ...handlers
    })
  })
  app.component('RouterLink', { props: ['to'], render() { return h('a', { href: this.to }, this.$slots.default?.()) } })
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
  it.each([true, false])('进入首页只预取当前画幅的封面，竖屏 %s', async portrait => {
    vi.stubGlobal('matchMedia', () => ({ matches: portrait }))
    const host = mount({ mode: 'fixed', fixedId: 'builtin-fox' })
    expect(images).toHaveLength(1)
    images[0].onload()
    await nextTick()
    const poster = host.querySelector('picture')
    expect(images[0].src).toBe(portrait ? poster.querySelector('source').getAttribute('srcset') : poster.querySelector('img').getAttribute('src'))
  })

  it('手机预取竖版封面，加载失败时同一件作品改用横版封面', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const host = mount({ mode: 'fixed', fixedId: 'builtin-skater' })
    expect(images).toHaveLength(1)
    expect(images[0].src).toBe('/home-gallery/skater-portrait.webp')
    images[0].onerror()
    expect(images[0].src).toBe('/home-gallery/skater.webp?v=2')
    images[0].onload()
    await nextTick()
    expect(host.querySelector('.scene-type h1').textContent).toBe('街角的滑板手')
    expect(host.querySelector('.landscape-stage source')).toBeNull()
  })

  it('只预取选中图片，就绪后换画面，页面隐藏及手动暂停均保留剩余时间', async () => {
    const host = mount()
    expect(images).toHaveLength(1)
    images[0].onload()
    await nextTick()
    const first = host.querySelector('img[src*="home-gallery"]').getAttribute('src')
    await vi.advanceTimersByTimeAsync(5 * 60000)
    visibility(true)
    await vi.advanceTimersByTimeAsync(16 * 60000)
    visibility(false)
    host.querySelector('[aria-label="暂停播放"]').click()
    await vi.advanceTimersByTimeAsync(16 * 60000)
    expect(images).toHaveLength(1)
    host.querySelector('[aria-label="继续播放"]').click()
    await vi.advanceTimersByTimeAsync(10 * 60000 - 1)
    expect(images).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(images).toHaveLength(2)
    expect(host.querySelector('img[src*="home-gallery"]').getAttribute('src')).toBe(first)
    images[1].onload()
    await nextTick()
    expect(host.querySelector('img[src*="home-gallery"]').getAttribute('src')).not.toBe(first)
  })

  it('仅打开时随机仍可手动切换，刷新继续剩余作品', async () => {
    const host = mount({ intervalMinutes: 0 })
    images[0].onload()
    await nextTick()
    await vi.advanceTimersByTimeAsync(24 * 60 * 60000)
    expect(images).toHaveLength(1)
    host.querySelector('[aria-label="换个风景"]').click()
    images[1].onload()
    app.unmount()
    mount({ intervalMinutes: 0 })
    expect(new Set(images.map(image => image.src)).size).toBe(3)
  })

  it('自动切换图片加载期间切到后台，等恢复后才更新画面与洗牌记录', async () => {
    const host = mount()
    images[0].onload()
    await nextTick()
    const first = host.querySelector('img[src*="home-gallery"]').getAttribute('src')
    const state = localStorage.getItem('blog-home-gallery-shuffle')
    await vi.advanceTimersByTimeAsync(15 * 60000)
    expect(images).toHaveLength(2)
    visibility(true)
    images[1].onload()
    await nextTick()
    expect(host.querySelector('img[src*="home-gallery"]').getAttribute('src')).toBe(first)
    expect(localStorage.getItem('blog-home-gallery-shuffle')).toBe(state)
    visibility(false)
    await nextTick()
    expect(host.querySelector('img[src*="home-gallery"]').getAttribute('src')).toBe(images[1].src)
    expect(localStorage.getItem('blog-home-gallery-shuffle')).not.toBe(state)
  })

  it('加载期间暂停会保留原作，暂停时仍可手动展示已经就绪的下一件', async () => {
    const host = mount()
    images[0].onload()
    await nextTick()
    await vi.advanceTimersByTimeAsync(15 * 60000)
    host.querySelector('[aria-label="暂停播放"]').click()
    images[1].onload()
    await nextTick()
    expect(host.querySelector('img[src*="home-gallery"]').getAttribute('src')).toBe(images[0].src)
    host.querySelector('[aria-label="换个风景"]').click()
    await nextTick()
    expect(host.querySelector('img[src*="home-gallery"]').getAttribute('src')).toBe(images[1].src)
    await vi.advanceTimersByTimeAsync(16 * 60000)
    expect(images).toHaveLength(2)
  })

  it('外链的可选封面失效仍保留原作入口，不加载外站内容', async () => {
    const work = { id: 'work-sound', kind: 'link', category: '声音', title: '作品', imageUrl: '/uploads/cover', linkUrl: 'https://example.org/art' }
    const host = mount({ mode: 'fixed', fixedId: work.id, works: [work] })
    images[0].onerror()
    await nextTick()
    expect(host.querySelector('img[src="/uploads/cover"]')).toBeNull()
    expect(host.querySelector('a[target="_blank"]').getAttribute('href')).toBe(work.linkUrl)
    expect(host.querySelector('a[target="_blank"]').getAttribute('rel')).toContain('noopener')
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
