// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import GalleryMotion from './GalleryMotion.vue'
import { loadGalleryFrames } from './galleryMotionFrames'

vi.mock('./galleryMotionFrames', () => ({ loadGalleryFrames: vi.fn() }))
const drawGalleryFrame = vi.fn()

let app
let reduced
let hidden
let playing
let selected

function mount() {
  const host = document.createElement('div')
  document.body.append(host)
  playing = ref(true)
  selected = ref('orbit')
  app = createApp({ render: () => h(GalleryMotion, { scene: selected.value, playing: playing.value }) })
  app.mount(host)
  return host.querySelector('canvas')
}

beforeEach(() => {
  vi.useFakeTimers()
  reduced = new EventTarget()
  reduced.matches = false
  hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.stubGlobal('matchMedia', () => reduced)
  vi.stubGlobal('requestAnimationFrame', (cb) => setTimeout(() => cb(performance.now()), 16))
  vi.stubGlobal('cancelAnimationFrame', (id) => clearTimeout(id))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ clearRect: vi.fn() })
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 4800, height: 2500 })
  drawGalleryFrame.mockClear()
  loadGalleryFrames.mockResolvedValue(drawGalleryFrame)
})
afterEach(() => {
  app?.unmount()
  app = null
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('首页风景动效与静态降级', () => {
  it('旧场景分块晚到，继续显示当前绘制器', async () => {
    let finishOld
    const old = vi.fn()
    loadGalleryFrames.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
    reduced.matches = true
    mount()
    selected.value = 'jelly'
    await nextTick()
    await Promise.resolve()
    expect(drawGalleryFrame).toHaveBeenCalled()
    finishOld(old)
    await Promise.resolve()
    expect(old).not.toHaveBeenCalled()
  })

  it('高分辨率封顶；减少动态、暂停、隐藏及卸载均停止调度', async () => {
    reduced.matches = true
    const canvas = mount()
    expect(canvas.width).toBe(1080)
    expect(canvas.height).toBeLessThanOrEqual(820)
    await vi.advanceTimersByTimeAsync(300)
    expect(drawGalleryFrame).toHaveBeenCalledTimes(1)

    reduced.matches = false
    reduced.dispatchEvent(new Event('change'))
    await vi.advanceTimersByTimeAsync(300)
    expect(drawGalleryFrame.mock.calls.length).toBeGreaterThan(2)
    expect(drawGalleryFrame.mock.calls.length).toBeLessThan(12)
    playing.value = false
    await nextTick()
    drawGalleryFrame.mockClear()
    await vi.advanceTimersByTimeAsync(300)
    expect(drawGalleryFrame).not.toHaveBeenCalled()

    hidden = true
    playing.value = true
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()
    await vi.advanceTimersByTimeAsync(300)
    expect(drawGalleryFrame).not.toHaveBeenCalled()
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(100)
    expect(drawGalleryFrame).toHaveBeenCalled()
    app.unmount()
    app = null
    drawGalleryFrame.mockClear()
    await vi.advanceTimersByTimeAsync(300)
    expect(drawGalleryFrame).not.toHaveBeenCalled()
  })
})
