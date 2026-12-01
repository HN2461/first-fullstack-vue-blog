<template>
  <canvas ref="surface" class="gallery-motion-canvas" aria-hidden="true"></canvas>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { loadGalleryFrames } from './galleryMotionFrames'

const props = defineProps({
  scene: { type: String, required: true },
  playing: { type: Boolean, default: true }
})

const surface = ref(null)
let graphics
let draw
let loadVersion = 0
let observer
let preference
let inView
let intersects = true
let previousTime = null
let elapsed = 0
let timeout
let frame

function paint() {
  const canvas = surface.value
  if (draw && graphics && canvas?.width && canvas.height) {
    draw(graphics, canvas.width, canvas.height, elapsed, props.scene, window.innerWidth <= 760)
  }
}

function canRun() {
  return draw && graphics && props.playing && intersects && !document.hidden && !preference?.matches
}

function tick(time) {
  frame = undefined
  if (!canRun()) return
  if (previousTime !== null) elapsed += Math.min(125, Math.max(0, time - previousTime)) / 1000
  previousTime = time
  paint()
  // 风景慢速运动只需要至多 24 帧；低分辨率像素海岸使用 15 帧。
  const interval = 1000 / (props.scene === 'pixel' ? 15 : 24)
  timeout = window.setTimeout(() => {
    timeout = undefined
    if (canRun()) frame = window.requestAnimationFrame(tick)
  }, Math.max(0, interval - (performance.now() - time)))
}

function stop() {
  if (timeout !== undefined) window.clearTimeout(timeout)
  if (frame !== undefined) window.cancelAnimationFrame(frame)
  timeout = undefined
  frame = undefined
  previousTime = null
}

function sync() {
  stop()
  if (canRun()) frame = window.requestAnimationFrame(tick)
}

function resize() {
  const canvas = surface.value
  const { width, height } = canvas.getBoundingClientRect()
  if (!width || !height) return
  // 控制超宽屏和高分屏上的像素填充量，封面仍按原图全分辨率显示。
  const ratio = Math.min(window.devicePixelRatio || 1, 1.35, 1080 / width, 820 / height)
  const nextWidth = Math.max(1, Math.round(width * ratio))
  const nextHeight = Math.max(1, Math.round(height * ratio))
  if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
    canvas.width = nextWidth
    canvas.height = nextHeight
  }
  paint()
}

watch(() => props.playing, sync)
async function prepare() {
  const version = ++loadVersion
  stop()
  elapsed = 0
  draw = null
  const canvas = surface.value
  if (!graphics || !canvas) return
  graphics.clearRect(0, 0, canvas.width, canvas.height)
  try {
    const loaded = await loadGalleryFrames(props.scene)
    // 管理端快速更换预览或访客手动换景时，迟到的分块不能绘到新场景。
    if (version !== loadVersion || !graphics) return
    draw = loaded
    paint()
    sync()
  } catch {
    // 网络或分块加载失败时，由画布下原有的本地封面接续展示。
  }
}
watch(() => props.scene, prepare)
onMounted(() => {
  const canvas = surface.value
  graphics = canvas.getContext('2d')
  if (!graphics) return
  preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  preference?.addEventListener?.('change', sync)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize)
    observer.observe(canvas)
  }
  if (typeof IntersectionObserver !== 'undefined') {
    inView = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting
      sync()
    })
    inView.observe(canvas)
  }
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', sync)
  resize()
  prepare()
})
onBeforeUnmount(() => {
  stop()
  loadVersion++
  observer?.disconnect()
  inView?.disconnect()
  window.removeEventListener('resize', resize)
  document.removeEventListener('visibilitychange', sync)
  preference?.removeEventListener?.('change', sync)
  graphics = null
})
</script>

<style scoped>
.gallery-motion-canvas {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
