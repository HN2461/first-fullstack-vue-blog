import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { getWeatherGallery } from '@/services/location'
import { galleryFrom, resolveScenery } from './weatherGallery'

export const galleryChanged = 'weather-gallery-updated'

/**
 * 加载已授权的站点配置；工作台重新激活或管理端保存后同步。
 * @returns {object} 图库、加载状态与重试入口。失败保留最近成功的内容，首次失败不展示被停用图片。
 */
export function useWeatherGallery() {
  const gallery = shallowRef({ ...galleryFrom(), works: [] })
  const error = ref('')
  const loading = ref(true)
  let ticket = 0
  let inactive = false
  async function reload() {
    if (inactive) return
    const id = ++ticket
    loading.value = true
    try {
      const data = await getWeatherGallery()
      if (id !== ticket) return
      gallery.value = galleryFrom(data)
      error.value = ''
    } catch (cause) {
      if (id === ticket) error.value = cause.message || '天气风景加载失败'
    } finally {
      if (id === ticket) loading.value = false
    }
  }
  onMounted(() => {
    window.addEventListener(galleryChanged, reload)
    reload()
  })
  onDeactivated(() => { inactive = true })
  onActivated(() => {
    if (inactive) {
      inactive = false
      reload()
    }
  })
  onUnmounted(() => {
    ticket++
    window.removeEventListener(galleryChanged, reload)
  })
  return { gallery, loading, error, reload }
}

/**
 * 为天气横条和详情弹窗共享切换进度。
 * @param {object} scene 昼夜、行政区和天气预报。
 * @param {object} prefs 用户偏好。
 * @param {object} gallery 站点可用风景，省略时预览内置图片。
 * @returns {object} 当前场景计算值，附暂停、继续及下一张控制。卸载时丢弃迟到的图片响应。
 */
export function useWeatherScenery(scene, prefs, gallery = shallowRef(galleryFrom())) {
  const selection = computed(() => resolveScenery(gallery.value, prefs.value, scene.value))
  const unavailable = ref([])
  const list = computed(() => selection.value.items.filter(item => !unavailable.value.includes(item.imageUrl)))
  const rules = computed(() => selection.value.playback)
  const index = ref(0)
  const incoming = ref(null)
  const paused = ref(false)
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const active = ref(true)
  const allowed = ref(false)
  const update = () => { allowed.value = !document.hidden && !reduced?.matches }
  const automatic = computed(() => !!(list.value.length > 1 && rules.value.rotate &&
    prefs.value.sceneryChange && active.value && allowed.value))
  const playing = computed(() => automatic.value && !paused.value)
  const current = computed(() => list.value[index.value] || list.value[0])
  const view = computed(() => scene.value && ({
    ...scene.value, photo: current.value?.imageUrl, item: current.value,
    incoming: incoming.value?.imageUrl || '', nextItem: incoming.value,
    reflection: rules.value.glimmer && current.value?.reflection,
    playback: rules.value, count: list.value.length, paused: paused.value, automatic: automatic.value,
    next: () => advance(true), previewNext: () => advance(), pause: () => { paused.value = !paused.value },
    onError: url => {
      if (url && !unavailable.value.includes(url)) unavailable.value.push(url)
    }
  }))

  let pending
  let timer
  let cursor = 0
  let version = 0
  function cancel() {
    version++
    clearTimeout(timer)
    if (pending) pending.onload = pending.onerror = null
    pending = null
    incoming.value = null
  }
  function schedule() {
    if (playing.value) timer = setTimeout(advance, rules.value.stay * 1000)
  }
  function advance(manual = false) {
    const length = list.value.length
    if (!active.value || length < 2) return
    cancel()
    const id = version
    const settings = rules.value
    if (!manual && settings.order === 'random') {
      cursor = Math.floor(Math.random() * (settings.avoidRepeat ? length - 1 : length))
      if (settings.avoidRepeat && cursor >= index.value) cursor++
    } else cursor = (cursor + 1) % length
    const item = list.value[cursor]
    const finish = () => {
      if (id !== version) return
      index.value = cursor
      incoming.value = null
      schedule()
    }
    // 新图就绪后再开始渐显。手动切换或减弱动态效果时直接切换。
    pending = new Image()
    pending.onload = () => {
      if (id !== version) return
      pending = null
      if (manual || !allowed.value) return finish()
      incoming.value = item
      timer = setTimeout(finish, settings.transition * 1000)
    }
    pending.onerror = () => {
      if (id !== version) return
      pending = null
      schedule()
    }
    pending.src = item.imageUrl
  }

  // 同一时段只更新文案，不因为分钟计时器重新开始一轮图片展示。
  const signature = computed(() => JSON.stringify([
    selection.value.group, scene.value?.adcode, list.value.map(row => [row.id, row.imageUrl]), rules.value
  ]))
  watch([gallery, () => scene.value?.adcode], () => { unavailable.value = [] })
  watch([signature, playing], ([key], previous) => {
    cancel()
    if (previous?.[0] !== key || !prefs.value.sceneryChange) index.value = 0
    cursor = index.value
    schedule()
  }, { immediate: true })
  onMounted(() => {
    update()
    reduced?.addEventListener?.('change', update)
    document.addEventListener('visibilitychange', update)
  })
  onDeactivated(() => {
    active.value = false
    cancel()
  })
  onActivated(() => { active.value = true })
  onUnmounted(() => {
    cancel()
    reduced?.removeEventListener?.('change', update)
    document.removeEventListener('visibilitychange', update)
  })
  return view
}
