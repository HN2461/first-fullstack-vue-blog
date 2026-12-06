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
let workers

function supportWorkers() {
  workers = []
  vi.stubGlobal('Worker', class {
    postMessage = vi.fn()
    terminate = vi.fn()
    constructor() { workers.push(this) }
  })
  HTMLCanvasElement.prototype.transferControlToOffscreen = vi.fn(() => ({ width: 300, height: 150 }))
}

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
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ clearRect: vi.fn() })
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 4800, height: 2500 })
  drawGalleryFrame.mockClear()
  loadGalleryFrames.mockReset().mockResolvedValue(drawGalleryFrame)
})
afterEach(() => {
  app?.unmount()
  app = null
  document.body.replaceChildren()
  delete HTMLCanvasElement.prototype.transferControlToOffscreen
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('首页风景动效与静态降级', () => {
  it('桌面窗口内的窄幅预览按画框尺寸取景，放大后恢复宽幅', async () => {
    supportWorkers()
    const bounds = vi.mocked(HTMLCanvasElement.prototype.getBoundingClientRect)
    bounds.mockReturnValue({ width: 390, height: 650 })
    mount()
    expect(workers[0].postMessage.mock.lastCall[0].state.narrow).toBe(true)
    bounds.mockReturnValue({ width: 1056, height: 400 })
    window.dispatchEvent(new Event('resize'))
    expect(workers[0].postMessage.mock.lastCall[0].state.narrow).toBe(false)
  })

  it('旧场景分块晚到，继续显示当前绘制器', async () => {
    let finishOld
    const old = vi.fn()
    loadGalleryFrames.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
    reduced.matches = true
    mount()
    await vi.dynamicImportSettled()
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
    await vi.dynamicImportSettled()
    expect(canvas.width).toBe(800)
    expect(canvas.height).toBeLessThanOrEqual(640)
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

  it('作品进入视口时才转移画布，快速换景过滤旧首帧，离开视口及卸载停播', async () => {
    supportWorkers()
    let intersect
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) { intersect = isIntersecting => callback([{ isIntersecting }]) }
      observe() {}
      disconnect() {}
    })
    const canvas = mount()
    expect(workers).toHaveLength(0)
    intersect(true)
    const [worker] = workers
    const [{ canvas: buffer, state }, transfer] = worker.postMessage.mock.calls[0]
    expect(transfer).toEqual([buffer])
    expect(state).toMatchObject({ width: 1080, running: true })
    expect(canvas.getContext).not.toHaveBeenCalled()
    expect(loadGalleryFrames).not.toHaveBeenCalled()

    selected.value = 'jelly'
    await nextTick()
    worker.onmessage({ data: { type: 'ready', revision: state.revision } })
    await nextTick()
    expect(canvas.style.opacity).toBe('0')
    worker.onmessage({ data: { type: 'ready', revision: state.revision + 1 } })
    await nextTick()
    expect(canvas.style.opacity).toBe('1')

    playing.value = false
    await nextTick()
    expect(worker.postMessage.mock.lastCall[0].state).toMatchObject({ visible: true, running: false })
    expect(canvas.style.opacity).toBe('1')
    intersect(false)
    expect(worker.postMessage.mock.lastCall[0].state).toMatchObject({ visible: false, running: false })
    app.unmount()
    app = null
    expect(worker.terminate).toHaveBeenCalledTimes(1)
  })

  it('异步线程故障后替换已转移的 DOM 画布，以当前作品重新开始，忽略旧线程的通知', async () => {
    supportWorkers()
    const transferred = mount()
    const [worker] = workers
    worker.onerror({ preventDefault: vi.fn() })
    selected.value = 'snow'
    await nextTick()
    await vi.dynamicImportSettled()
    const replacement = document.querySelector('canvas')
    expect(replacement).not.toBe(transferred)
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    expect(drawGalleryFrame.mock.lastCall[4]).toBe('snow')
    worker.onmessage({ data: { type: 'unavailable' } })
    await nextTick()
    expect(document.querySelector('canvas')).toBe(replacement)
    expect(replacement.style.opacity).toBe('1')
  })

  it('作品本身绘制失败后保留封面，下次切换可以正常播放', async () => {
    loadGalleryFrames.mockResolvedValueOnce(() => { throw new Error('绘制失败') })
    const canvas = mount()
    await vi.dynamicImportSettled()
    await nextTick()
    expect(canvas.style.opacity).toBe('0')
    selected.value = 'jelly'
    await nextTick()
    await Promise.resolve()
    await nextTick()
    expect(canvas.style.opacity).toBe('1')
  })
})
