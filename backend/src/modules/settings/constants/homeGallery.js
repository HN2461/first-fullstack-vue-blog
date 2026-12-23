export const HOME_GALLERY_KEY = 'homeGallery'
const defaultLandscapes = [
  'orbit', 'pixel', 'tide', 'koi', 'jelly', 'snow', 'rain', 'balloon', 'bamboo', 'gear',
  'murmuration', 'fox', 'lotus', 'firefly', 'whale', 'butterfly', 'reef',
  'origami', 'loom', 'typepress', 'stainedglass', 'prism', 'zoetrope', 'mobile',
  'airship', 'eclipse', 'record', 'sail', 'volcano', 'book', 'ribbon', 'meadow',
  'cellist', 'dancer', 'skater',
  'milkyway', 'aurora', 'starlane', 'stonearch', 'squall', 'ferry',
  'canoes', 'mirrorpeak', 'sundown', 'alpine'
].map(name => 'builtin-' + name)
const paintings = ['wave', 'waterlilies', 'redfuji', 'victoire', 'vases', 'pourville', 'antibes'].map(name => 'builtin-' + name)
export const HOME_GALLERY_BUILTINS = [...paintings, ...defaultLandscapes]
export const HOME_GALLERY_BINDING = { targetType: 'home-gallery', targetId: HOME_GALLERY_KEY, field: 'works' }

export function defaultHomeGallery() {
  return {
    mode: 'shuffle', fixedId: 'builtin-orbit', intervalMinutes: 15,
    // 默认展出动态作品和风光摄影；馆藏名画仍可由管理员加入任何播放池。
    selectedIds: [...defaultLandscapes], works: [], schedules: []
  }
}
