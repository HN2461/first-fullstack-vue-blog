<template>
  <main class="cinema">
    <header>
      <router-link to="/" class="identity"><SiteLogo width="34" height="34" />{{ site.siteTitle }}</router-link>
      <nav>
        <button type="button" @click="copyPromoLink"><Link2 :size="18" />复制链接</button>
        <router-link to="/">进入主站<ArrowUpRight :size="18" /></router-link>
      </nav>
    </header>
    <section v-if="film" class="reel" :class="{ vertical: source.vertical }">
      <div class="stage">
        <video ref="video" :src="source.video.url" :poster="source.poster?.url"
               :controls="started" :controlslist="film.allowDownload ? '' : 'nodownload'"
               playsinline preload="metadata" :aria-label="film.title"
               @loadedmetadata="restore" @play="started = true" @ended="started = false"
               @error="playbackError">
          <track v-if="captions" label="中文" srclang="zh" kind="captions" :src="captions" default />
        </video>
        <button v-if="!started && !failed" class="start" type="button" aria-label="播放宣传片" @click="play">
          <span><Play :size="32" fill="currentColor" /></span>
        </button>
        <div v-if="failed" class="problem" role="alert">
          <span>视频暂时无法播放</span><button type="button" @click="load">重新加载</button>
        </div>
      </div>
      <footer>
        <div><h1>{{ film.title }}</h1><p v-if="film.description">{{ film.description }}</p></div>
        <a v-if="film.allowDownload" :href="source.video.url + '?download=1'" download><Download :size="16" />下载</a>
      </footer>
    </section>
    <section v-else class="problem" role="status">
      <span>{{ status }}</span><button v-if="!loading" type="button" @click="load">重新加载</button>
    </section>
  </main>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowUpRight, Download, Link2, Play } from '@lucide/vue'
import { useSiteStore } from '@/stores/site'
import SiteLogo from '@/components/SiteLogo.vue'
import { copyPromoLink, getPromo, selectFilm } from '@/services/promo'

const site = useSiteStore()
const orientation = window.matchMedia('(orientation: portrait)')
const portrait = ref(orientation.matches)
const video = ref(null)
const film = ref(null)
const captions = ref('')
const status = ref('正在读取宣传片…')
const started = ref(false)
const failed = ref(false)
const loading = ref(false)
const source = computed(() => selectFilm(film.value || {}, portrait.value))
let controller
let resume
let retryDirection = false

function reset() {
  controller?.abort()
  video.value?.pause()
  if (captions.value) URL.revokeObjectURL(captions.value)
  captions.value = ''
  resume = null
}

async function load() {
  reset()
  film.value = null
  started.value = failed.value = retryDirection = false
  loading.value = true
  portrait.value = orientation.matches
  status.value = '正在读取宣传片…'
  controller = new AbortController()
  const { signal } = controller
  try {
    const item = await getPromo(signal)
    if (signal.aborted) return
    if (item.captions) captions.value = URL.createObjectURL(new Blob([item.captions], { type: 'text/vtt' }))
    film.value = item
  } catch (error) {
    if (!signal.aborted) status.value = error.status === 404 ? '宣传片暂未开放' : '暂时无法读取宣传片'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

async function play() {
  const player = video.value
  if (!player) return
  try {
    if (player.ended) player.currentTime = 0
    await player.play()
  } catch (error) {
    if (error.name !== 'AbortError') started.value = false
  }
}

function rotate() {
  const player = video.value
  if (player && film.value?.landscape && film.value?.portrait && portrait.value !== orientation.matches) {
    // 旋转设备时只取另一路文件，保留原进度及暂停状态，不能同时预载两部视频。
    resume ||= { time: player.currentTime, play: !player.paused && !player.ended }
    failed.value = false
    retryDirection = false
  }
  portrait.value = orientation.matches
}

function restore() {
  if (!resume || !video.value) return
  const snapshot = resume
  resume = null
  video.value.currentTime = Math.min(snapshot.time, video.value.duration || 0)
  if (snapshot.play) play()
}

async function playbackError() {
  if (!film.value || !video.value?.error) return
  if (!retryDirection && film.value.portrait && film.value.landscape) {
    retryDirection = true
    portrait.value = !portrait.value
    await nextTick()
    return
  }
  failed.value = true
}

onMounted(() => {
  orientation.addEventListener('change', rotate)
  load()
})
onBeforeUnmount(() => {
  orientation.removeEventListener('change', rotate)
  reset()
})
</script>

<style scoped>
.cinema {
  --inset: clamp(16px, 4vw, 78px);
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  flex-direction: column;
  background: #0a1423;
  color: #f3f7ff;
  padding: max(14px, env(safe-area-inset-top)) var(--inset) max(18px, env(safe-area-inset-bottom));
}
header, footer, nav, a, button, .start span {
  display: flex;
  align-items: center;
  gap: 8px;
}
header, footer { width: 100%; justify-content: space-between; }
header { padding-bottom: 14px; }
nav { gap: clamp(14px, 2.2vw, 38px); }
a, button {
  color: inherit;
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  min-height: 42px;
  cursor: pointer;
  white-space: nowrap;
}
a:hover, button:hover { color: #ffda9f; }
:focus-visible { outline: 2px solid #ffda9f; outline-offset: 3px; }
.identity { font-size: 19px; font-weight: 600; }
.reel { width: min(100%, 1600px, calc((100dvh - 197px) * 16 / 9)); margin-block: auto; }
.reel.vertical { width: min(100%, max(275px, calc((100dvh - 190px) * 9 / 16))); }
.stage { position: relative; aspect-ratio: 16 / 9; background: #020912; border-radius: 6px; overflow: hidden; }
.vertical .stage { aspect-ratio: 9 / 16; }
video, .start { display: block; width: 100%; height: 100%; object-fit: contain; }
.start { position: absolute; inset: 0; background: rgb(0 12 29 / 13%); }
.start span {
  background: rgb(8 24 45 / 74%);
  color: #fff;
  border: 1px solid #ffffffa1;
  width: 78px;
  height: 78px;
  border-radius: 50%;
  justify-content: center;
  margin: auto;
  padding-left: 4px;
}
.start:hover span { background: #165bcc; }
footer { padding-top: 16px; gap: 16px; }
footer > div { min-width: 0; overflow-wrap: anywhere; }
h1, p { margin: 0; color: inherit; font-size: clamp(18px, 1.6vw, 25px); line-height: 1.45; }
p { margin-top: 4px; color: #bdccdf; font-size: 14px; }
.problem { display: grid; justify-items: center; gap: 12px; margin: auto; }
.stage .problem { position: absolute; inset: 0; background: #0e1d32; align-content: center; }
.problem button { color: #ffda9f; }
@media (max-width: 640px) {
  header { font-size: 13px; }
  .identity { font-size: 16px; }
  .reel:not(.vertical) { width: 100%; }
  .start span { width: 62px; height: 62px; }
}
@media (max-width: 360px) {
  nav :deep(svg) { display: none; }
}
@media (max-height: 510px) and (orientation: landscape) {
  .cinema { padding: 0; }
  header, footer { padding: 4px 16px; }
  .reel:not(.vertical) { width: min(100%, calc((100dvh - 55px) * 16 / 9)); }
}
</style>
