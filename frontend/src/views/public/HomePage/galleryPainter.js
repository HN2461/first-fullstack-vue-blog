import { loadGalleryFrames } from './galleryMotionFrames'

/**
 * 在离屏画布或普通画布上播放当前作品，两个环境共用时间轴、暂停和分块竞态处理。
 * @param {OffscreenCanvas|HTMLCanvasElement} canvas 当前画布，同一时间只交给一个播放器。
 * @param {object} options 主线程回退标识、首帧完成回调及失败回调，回调携带作品版本。
 * @returns {{update: Function, dispose: Function}} update 接收尺寸、作品与可见状态，dispose 停止并作废待加载作品。
 * @throws {Error} 浏览器无法创建 2D 上下文时交给上层回退；后续加载或绘制失败通过回调报告。
 */
export function createGalleryPainter(canvas, { mainThread = false, onReady, onError }) {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建作品画布')
  let state
  let draw
  let requested = false
  let dirty = true
  let firstFrame = true
  let elapsed = 0
  let previousTime
  let timer

  function stop() {
    clearTimeout(timer)
    timer = undefined
    previousTime = undefined
  }

  function fail() {
    stop()
    draw = null
    // 失败可能发生在 save 与 restore 之间，重置绘制状态，避免污染下一幅作品。
    canvas.width = state.width
    onError(state.revision)
  }

  function schedule(cost = 0) {
    if (!state.running || timer !== undefined) return
    // 普通画布与点击共用主线程，较重的一帧绘完后额外留出两倍绘制时间处理输入。
    const fps = state.scene === 'pixel' ? 15 : mainThread ? 18 : 24
    const delay = Math.max(1000 / fps - cost, mainThread ? 2 * cost : 4)
    timer = setTimeout(paint, delay)
  }

  function paint() {
    timer = undefined
    const now = performance.now()
    if (previousTime !== undefined) elapsed += Math.min(125, now - previousTime) / 1000
    previousTime = state.running ? now : undefined
    try {
      draw(context, state.width, state.height, elapsed, state.scene, state.narrow)
    } catch {
      fail()
      return
    }
    dirty = false
    if (firstFrame) {
      firstFrame = false
      onReady(state.revision)
    }
    schedule(performance.now() - now)
  }

  function sync() {
    if (!state.visible || !draw) return
    if (dirty) {
      clearTimeout(timer)
      paint()
    } else {
      schedule()
    }
  }

  async function load(revision) {
    try {
      const loaded = await loadGalleryFrames(state.scene)
      // 快速轮换、离开首页时，旧分块和旧错误不能覆盖当前作品。
      if (state?.revision !== revision) return
      draw = loaded
      sync()
    } catch {
      if (state?.revision === revision) fail()
    }
  }

  function update(next) {
    if (next.revision !== state?.revision) {
      stop()
      requested = false
      draw = null
      dirty = true
      firstFrame = true
      elapsed = 0
    }
    if (next.narrow !== state?.narrow) dirty = true
    state = next
    if (!state.running) stop()
    if (!state.visible) return
    if (canvas.width !== state.width || canvas.height !== state.height) {
      canvas.width = state.width
      canvas.height = state.height
      dirty = true
    }
    if (!requested) {
      requested = true
      load(state.revision)
    } else {
      sync()
    }
  }

  return {
    update,
    dispose() {
      stop()
      state = undefined
      draw = null
    }
  }
}
