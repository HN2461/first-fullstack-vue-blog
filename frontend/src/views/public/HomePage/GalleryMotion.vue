<template>
  <canvas :key="canvasKey" ref="surface" class="gallery-motion-canvas" :style="{ opacity: ready ? 1 : 0 }"
          aria-hidden="true"></canvas>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  scene: { type: String, required: true },
  playing: { type: Boolean, default: true }
})

const surface = ref(null)
const canvasKey = ref(0)
const ready = ref(false)
let revision = 0
let worker
let painter
let fallback = false
let mounted = false
let observer
let preference
let inView
let intersects = false
let bounds = { width: 0, height: 0 }

function playbackState() {
  const { width, height } = bounds
  const visible = intersects && !document.hidden && width > 0 && height > 0
  // 作品封面仍按 CSS 尺寸显示；仅压缩需要逐帧填色的像素数量。
  const ratio = Math.min(window.devicePixelRatio || 1, 1.35,
    (fallback ? 800 : 1080) / (width || 1), (fallback ? 640 : 820) / (height || 1))
  return {
    scene: props.scene, revision, visible, running: visible && props.playing && !preference?.matches,
    width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)),
    // 管理员可在宽屏内打开窄画框，主体取景应与实际展示面积一致。
    narrow: width <= 760
  }
}

function markReady(version) {
  if (mounted && version === revision) ready.value = true
}

function terminateWorker() {
  worker?.terminate()
  worker = undefined
}

async function startFallback(replace = false) {
  if (fallback || !mounted) return
  fallback = true
  terminateWorker()
  ready.value = false
  if (replace) {
    // 已 transfer 的 DOM 元素永久失去 getContext 能力；由 Vue 更换节点并保留父层封面。
    canvasKey.value++
    await nextTick()
    if (!mounted) return
  }
  try {
    const { createGalleryPainter } = await import('./galleryPainter')
    if (!mounted) return
    painter = createGalleryPainter(surface.value, {
      mainThread: true,
      onReady: markReady,
      onError: () => { ready.value = false }
    })
    sync()
  } catch {
    // 普通画布也不可用时，封面仍跟随作品切换，导航按钮独立可用。
  }
}

function startWorker(state) {
  const canvas = surface.value
  if (typeof Worker === 'undefined' || typeof canvas.transferControlToOffscreen !== 'function') {
    startFallback()
    return
  }
  let transferred = false
  try {
    const current = new Worker(new URL('./galleryMotion.worker.js', import.meta.url), { type: 'module' })
    worker = current
    const buffer = canvas.transferControlToOffscreen()
    transferred = true
    current.onerror = event => {
      if (worker !== current) return
      event.preventDefault()
      startFallback(true)
    }
    current.onmessageerror = () => { if (worker === current) startFallback(true) }
    current.onmessage = ({ data }) => {
      if (worker !== current) return
      if (data.type === 'unavailable' || (data.type === 'error' && data.revision === revision)) startFallback(true)
      if (data.type === 'ready') markReady(data.revision)
    }
    current.postMessage({ canvas: buffer, state }, [buffer])
  } catch {
    startFallback(transferred)
  }
}

function sync() {
  if (!mounted) return
  const state = playbackState()
  if (worker) {
    try {
      worker.postMessage({ state })
    } catch {
      startFallback(true)
    }
  } else if (painter) {
    painter.update(state)
  } else if (!fallback && state.visible) {
    startWorker(state)
  }
}

function resize() {
  if (!mounted) return
  bounds = surface.value.getBoundingClientRect()
  sync()
}

watch(() => props.playing, sync)
watch(() => props.scene, () => {
  revision++
  ready.value = false
  sync()
})

onMounted(() => {
  mounted = true
  // 观察尺寸稳定的父层，线程回退换画布无需重建观察器。
  const layer = surface.value.parentElement
  preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  preference?.addEventListener?.('change', sync)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize)
    observer.observe(layer)
  }
  if (typeof IntersectionObserver !== 'undefined') {
    inView = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting
      sync()
    })
    inView.observe(layer)
  } else {
    intersects = true
  }
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', sync)
  resize()
})

onBeforeUnmount(() => {
  mounted = false
  terminateWorker()
  painter?.dispose()
  observer?.disconnect()
  inView?.disconnect()
  window.removeEventListener('resize', resize)
  document.removeEventListener('visibilitychange', sync)
  preference?.removeEventListener?.('change', sync)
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
