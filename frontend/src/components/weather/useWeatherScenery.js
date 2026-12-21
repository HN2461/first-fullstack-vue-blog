import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'

const images = import.meta.glob('../../assets/weather/*.webp', { eager: true, import: 'default', query: '?url' })
const photos = Object.fromEntries(Object.entries(images).map(([path, url]) => [path.split('/').at(-1).slice(0, -5), url]))

// 按光照和降水选取实景，避免把白天的城市风光用作雨夜背景。素材来源见 assets/weather/README.md。
export const sceneryGroups = {
  sun: ['jiuzhai', 'fairy-lake', 'tea-house'],
  partly: ['longevity-hill', 'hangzhou', 'tiger-hill'],
  cloud: ['west-lake', 'valley', 'mist'],
  fog: ['palace', 'mist', 'cloud-sea'],
  rain: ['canal', 'west-lake', 'valley'],
  storm: ['mist', 'canal', 'cloud-sea'],
  snow: ['rime', 'gongga', 'cloud-sea'],
  dusk: ['kunming-lake', 'east-lake', 'summer-palace', 'pujiang'],
  night: ['bund', 'bridge', 'oriental-pearl'],
  'night-cloud': ['oriental-pearl', 'leifeng', 'bridge'],
  'night-rain': ['bridge', 'oriental-pearl', 'bund'],
  'night-snow': ['ice', 'rime', 'gongga']
}

/**
 * 为同一份预报提供共享的当前和下一张风景。
 * @param {import('vue').Ref} scene 当前时段的天气，无预报时不加载照片。
 * @param {import('vue').Ref} prefs 已应用的天气偏好，关闭切景或系统减弱动态时保留首图。
 * @returns {import('vue').ComputedRef} 预报与两层照片。加载失败保留已显示图片，离开工作台后停止定时。
 */
export function useWeatherScenery(scene, prefs) {
  const group = computed(() => {
    const value = scene.value
    if (!value || !prefs.value.tint) return ''
    if (value.night && value.precipitation) return 'night-' + value.precipitation
    return value.landscape
  })
  const index = ref(0)
  const incoming = ref('')
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const active = ref(true)
  const allowed = ref(false)
  const update = () => { allowed.value = !document.hidden && !reduced?.matches }
  const list = computed(() => sceneryGroups[group.value] || [])
  const playing = computed(() => group.value && prefs.value.sceneryChange && active.value && allowed.value)
  const view = computed(() => scene.value && ({
    ...scene.value,
    photo: photos[list.value[index.value]],
    incoming: incoming.value,
    reflection: ['jiuzhai', 'bridge', 'bund'].includes(list.value[index.value])
  }))

  // 同一时刻只准备一张新照片。加载完成才开始过渡，旧城市的回调不能覆盖新场景。
  watch([group, playing], ([name, play], previous, cleanup) => {
    if (previous?.[0] !== name || !prefs.value.sceneryChange) index.value = 0
    incoming.value = ''
    if (!play || list.value.length < 2) return
    let pending
    let settle
    let next = index.value
    let timer
    function advance() {
      next = (next + 1) % list.value.length
      pending = new Image()
      pending.onload = () => {
        incoming.value = pending.src
        settle = setTimeout(() => {
          index.value = next
          incoming.value = ''
          timer = setTimeout(advance, 18000)
        }, 6000)
      }
      pending.onerror = () => { timer = setTimeout(advance, 18000) }
      pending.src = photos[list.value[next]]
    }
    timer = setTimeout(advance, 18000)
    cleanup(() => {
      clearTimeout(timer)
      clearTimeout(settle)
      if (pending) pending.onload = pending.onerror = null
    })
  }, { immediate: true })

  onMounted(() => {
    update()
    reduced?.addEventListener?.('change', update)
    document.addEventListener('visibilitychange', update)
  })
  onDeactivated(() => { active.value = false })
  onActivated(() => { active.value = true })
  onUnmounted(() => {
    reduced?.removeEventListener?.('change', update)
    document.removeEventListener('visibilitychange', update)
  })
  return view
}
