import builtins from './weatherPhotos.json'

const assets = import.meta.glob('../../assets/weather/*.webp', { eager: true, import: 'default', query: '?url' })
const photos = Object.fromEntries(Object.entries(assets).map(([path, url]) => [path.split('/').at(-1).slice(0, -5), url]))

export const sceneryGroups = {
  sun: ['jiuzhai', 'fairy-lake', 'tea-house', 'cable', 'greenfield', 'wuzhi', 'yalong', 'pearlshoal'],
  partly: ['longevity-hill', 'hangzhou', 'tiger-hill', 'wanfields', 'rivercity', 'xichong', 'willow', 'turquoise', 'emeipavilion'],
  cloud: ['west-lake', 'valley', 'mist', 'seabridge', 'saikung', 'abavalley', 'highvalley', 'haihe'],
  fog: ['palace', 'mist', 'cloud-sea', 'wanmist', 'qutang', 'hazycity', 'foggycape', 'autumnridge'],
  rain: ['canal', 'west-lake', 'valley', 'qutang', 'seabridge', 'rainbay', 'abavalley', 'huanglong'],
  storm: ['mist', 'canal', 'cloud-sea', 'rainbay', 'highvalley', 'denaliclouds'],
  snow: ['rime', 'gongga', 'cloud-sea', 'icecastle', 'frozenlake', 'shroudedpeak', 'rockies'],
  dusk: ['kunming-lake', 'east-lake', 'summer-palace', 'pujiang', 'marbleboat', 'lakeglow', 'shenzhentwilight', 'rosebay', 'quietsea', 'cangxi'],
  night: ['bund', 'bridge', 'oriental-pearl', 'shenzhenlights', 'lighttrails', 'tianjineye'],
  'night-cloud': ['oriental-pearl', 'leifeng', 'bridge', 'baybridge', 'xichong', 'central', 'denaliclouds'],
  'night-rain': ['bridge', 'oriental-pearl', 'bund', 'baybridge', 'lighttrails', 'central', 'tianjineye'],
  'night-snow': ['ice', 'rime', 'gongga', 'icecastle', 'frozenlake', 'shroudedpeak', 'moonpeak']
}

export const labels = {
  sun: '晴天', partly: '多云', cloud: '阴天', fog: '雾霾', rain: '雨天', storm: '雷雨', snow: '雪天',
  dusk: '晨昏', night: '晴夜', 'night-cloud': '多云夜间', 'night-rain': '雨夜', 'night-snow': '雪夜'
}
export const groupOptions = Object.entries(labels).map(([value, label]) => ({ value, label }))
export const copy = value => JSON.parse(JSON.stringify(value))
export const defaultCrop = () => ({ x: 50, y: 50, zoom: 100 })
export const defaultPlayback = () => ({
  mode: 'weather', fixedId: '', selectedIds: [], stay: 18, transition: 6, direction: 'right',
  order: 'sequence', avoidRepeat: true, rotate: true, dayNight: true, localFirst: false,
  rain: 'normal', snow: 'normal', glimmer: true, brightness: 74
})

export function emptyPhoto(id) {
  return {
    id, title: '', category: '', country: '中国', province: '', city: '', district: '', spot: '',
    location: '', adcode: '', longitude: null, latitude: null, source: '', author: '', license: '',
    notes: '', enabled: true, reflection: false, imageMediaId: '',
    desktop: defaultCrop(), mobile: defaultCrop(), dialog: defaultCrop()
  }
}

// 原始出处和文件属性只与内置文件关联，替换图片时不自动沿用原摄影作品的署名。
const originals = builtins.map(item => ({
  ...emptyPhoto(item.id), ...item, imageUrl: photos[item.id], filename: item.id + '.webp',
  category: item.category || (/山|湖|林|谷|池|云雾|九寨沟/.test(item.title) ? '自然山水' : '人文景观'),
  license: 'CC0 / 公有领域', reflection: ['jiuzhai', 'bridge', 'bund', 'lakeglow', 'baybridge', 'yalong', 'xichong', 'quietsea', 'tianjineye'].includes(item.id)
}))
export const builtinPhotos = new Map(originals.map(row => [row.id, row]))

/** 将服务器配置转换为可播放的目录。未配置使用内置图库，已停用、移除的图片不能因回退而重新出现。 */
export function galleryFrom(result) {
  if (!result?.configured) return { playback: defaultPlayback(), works: copy(originals), groups: copy(sceneryGroups) }
  return {
    playback: result.playback, groups: result.groups,
    works: result.works.map(row => row.imageMediaId ? row : { ...builtinPhotos.get(row.id), ...row })
  }
}

/** 预览网址、文件名和大小由资源服务解析，保存仅提交受支持的字段。 */
export function galleryPayload(config) {
  return {
    playback: config.playback, groups: config.groups,
    works: config.works.map(({ imageUrl, filename, size, dimensions, ...fields }) => fields)
  }
}

export function placeName(row) {
  return [...new Set([row.province, row.city, row.district, row.spot, row.location].filter(Boolean))].join(' · ') || '地点待补充'
}

export function photoGroups(groups, id) {
  return Object.keys(groups).filter(key => groups[key].includes(id))
}

export function sceneryGroup(scene, dayNight) {
  if (!scene) return ''
  if (dayNight && scene.night && scene.precipitation) return 'night-' + scene.precipitation
  if (dayNight) return scene.landscape
  if (scene.landscape === 'night-cloud' || scene.landscape === 'dusk') {
    if (scene.weather === '多云') return 'partly'
    return scene.landscape === 'dusk' ? 'sun' : 'cloud'
  }
  return scene.landscape === 'night' ? 'sun' : scene.landscape
}

function localRank(code, target) {
  if (!code || !target || code.slice(0, 2) !== target.slice(0, 2)) return 2
  // 直辖市区县共用前两位；仅有省级地点资料时不可当作同城。
  if (['11', '12', '31', '50'].includes(code.slice(0, 2))) return 0
  return !code.endsWith('0000') && code.slice(0, 4) === target.slice(0, 4) ? 0 : 1
}

/**
 * 按天气分组、同城优先和个人喜好生成有序候选。
 * @param {object} gallery 已授权图库。
 * @param {object} preferences 用户天气设置。
 * @param {object} scene 天气时段与当前行政区编码。
 * @returns {object} 有效播放规则和候选图片。未启用或不可用的个人选择回退到同组可见图片，空组不越权选图。
 */
export function resolveScenery(gallery, preferences, scene) {
  const personal = preferences.scenery || {}
  const playback = personal.custom && personal.playback ? personal.playback : gallery.playback
  const group = sceneryGroup(scene, playback.dayNight)
  const result = { playback, group, items: [] }
  if (!preferences.tint || !group || playback.mode === 'off' || gallery.playback.mode === 'off') return result
  const allowed = gallery.works.filter(row => row.enabled && row.imageUrl && !personal.hidden?.includes(row.id))
  const lookup = new Map(allowed.map(row => [row.id, row]))
  const pick = ids => ids.map(key => lookup.get(key)).filter(Boolean)
  let items = playback.mode === 'fixed' ? pick([playback.fixedId])
    : playback.mode === 'selected' ? pick(playback.selectedIds) : []
  if (!items.length && (playback.mode === 'weather' || personal.custom)) {
    items = pick(gallery.groups[group] || [])
    // 手动清空的分组或全部被隐藏的照片不能被内置目录重新补回。
    // 雨夜、雪夜等优先选同城同一时段，再补同城同天气照片。显式清空的分组不参与回退。
    const exact = new Set(items.map(row => row.id))
    if (items.length && playback.localFirst && playback.dayNight) {
      const weather = sceneryGroup(scene, false)
      const cityMatches = pick(gallery.groups[weather] || []).filter(row =>
        !exact.has(row.id) && localRank(row.adcode, scene.adcode) === 0)
      items.push(...cityMatches)
    }
    const rank = row => (playback.localFirst ? localRank(row.adcode, scene.adcode) * 4 : 0) +
      (exact.has(row.id) ? 0 : 2) + (personal.liked?.includes(row.id) ? 0 : 1)
    items.sort((a, b) => rank(a) - rank(b))
  }
  return { playback, group, items }
}

export function cropStyle(crop = defaultCrop()) {
  const anchor = crop.x + '% ' + crop.y + '%'
  return { objectPosition: anchor, transformOrigin: anchor, transform: 'scale(' + crop.zoom / 100 + ')' }
}

export function mapLink(row) {
  if (row.longitude != null && row.latitude != null) {
    return 'https://uri.amap.com/marker?' + new URLSearchParams({ position: row.longitude + ',' + row.latitude, name: row.title })
  }
  return 'https://uri.amap.com/search?' + new URLSearchParams({ keyword: [row.city, row.spot || row.title].filter(Boolean).join(' ') })
}
