<template>
  <video ref="film" class="gallery-film" muted playsinline loop preload="none"
         disablepictureinpicture aria-hidden="true"></video>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({ url: { type: String, required: true }, paused: Boolean })
const film = ref(null)
let observer
let preference
let inView = false
let active = false

function sync() {
  const media = film.value
  if (!active || !media) return
  if (props.paused || !inView || document.hidden || preference?.matches) {
    media.pause()
    return
  }
  // 首次真正开始播放才下载片段；不支持解码或自动播放时沿用同一镜头的封面。
  if (!media.hasAttribute('src')) media.src = props.url
  media.play().catch(() => {})
}

watch(() => props.paused, sync)
onMounted(() => {
  active = true
  preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  preference?.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
  if (window.IntersectionObserver) {
    observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync() })
    observer.observe(film.value)
  } else {
    inView = true
    sync()
  }
})
onBeforeUnmount(() => {
  active = false
  observer?.disconnect()
  preference?.removeEventListener('change', sync)
  document.removeEventListener('visibilitychange', sync)
  const media = film.value
  media.pause()
  media.removeAttribute('src')
  media.load()
})
</script>

<style scoped>
.gallery-film { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
</style>
