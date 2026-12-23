// 竖幅单独取景，避免将宽幅放大后裁掉演员的手或狐狸的头尾。
const portraitCovers = new Set(['skater', 'cellist', 'dancer', 'fox', 'zoetrope'])
export const GALLERY_PORTRAIT_MEDIA = '(max-width: 760px) and (orientation: portrait)'

// 作品定义集中维护版式、封面与动态能力。仅返回静态地址，选中的作品才加载图像和渲染模块。
function landscape(sceneKey, title, category, layout = sceneKey) {
  const cover = '/home-gallery/' + sceneKey
  const hasPortrait = portraitCovers.has(sceneKey)
  return {
    id: 'builtin-' + sceneKey, title, category, layout, sceneKey,
    kind: 'image', credit: '本站原创',
    imageUrl: cover + (hasPortrait ? '.webp?v=2' : '.webp'),
    portraitImageUrl: hasPortrait ? cover + '-portrait.webp' : undefined
  }
}

// 夜空和远景沿用全屏版式。主体靠近边缘的摄影和馆藏保留完整画幅，不加载动画模块。
function photograph(name, title, category, source, layout = 'orbit') {
  return {
    id: 'builtin-' + name, title, category, layout, kind: 'image', imageUrl: '/home-gallery/' + name + '.webp',
    credit: 'Good Free Photos · CC0', sourceUrl: 'https://www.goodfreephotos.com/' + source
  }
}

function painting(name, title, artist, accession) {
  return {
    id: 'builtin-' + name, title, category: '名画', layout: 'museum', kind: 'image',
    imageUrl: '/home-gallery/' + name + '.webp', credit: artist + ' · 克利夫兰艺术博物馆 ' + accession + ' · CC0',
    sourceUrl: 'https://www.clevelandart.org/art/' + accession
  }
}

export const BUILTIN_HOME_WORKS = [
  {
    id: 'builtin-wave', title: '议会大厦大火', category: '名画', layout: 'museum',
    kind: 'image', imageUrl: '/home-gallery/wave.webp',
    credit: '约瑟夫·马洛德·威廉·透纳 · 克利夫兰艺术博物馆 1942.647 · CC0'
  },
  landscape('orbit', '山脊上的行星环', '星空'),
  landscape('pixel', '灯塔湾的黄昏', '像素艺术'),
  landscape('tide', '潮汐等深线', '生成艺术', 'print'),
  landscape('koi', '莲池游锦', '水庭'),
  landscape('jelly', '深蓝漂游', '海洋'),
  landscape('snow', '雪夜车站', '冬景'),
  landscape('rain', '雨巷霓虹', '城市'),
  landscape('balloon', '晨风热气球', '旅行'),
  landscape('bamboo', '竹间清风', '水墨'),
  landscape('gear', '黄铜星轨仪', '机械'),
  landscape('murmuration', '椋鸟归湾', '候鸟'),
  landscape('fox', '白桦林里的赤狐', '剪纸'),
  landscape('lotus', '露下芙蓉', '工笔'),
  landscape('firefly', '溪桥流萤', '森林'),
  landscape('whale', '鲸尾归潮', '木刻'),
  landscape('butterfly', '花田里的帝王蝶', '自然'),
  landscape('reef', '珊瑚间的来客', '海洋'),
  landscape('origami', '晚照纸鹤', '纸艺'),
  landscape('loom', '梭间菱锦', '织物'),
  landscape('typepress', '日纹活字机', '印刷'),
  landscape('stainedglass', '午后的玫瑰窗', '建筑'),
  landscape('prism', '偏转光谱', '光学'),
  landscape('zoetrope', '奔兔走马灯', '早期动画'),
  landscape('mobile', '风中的平衡', '雕塑'),
  landscape('airship', '空港来信', '蒸汽幻想'),
  landscape('eclipse', '日冕之眼', '天文'),
  landscape('record', '唱针落下时', '音乐'),
  landscape('sail', '逆风的三角帆', '航海'),
  landscape('volcano', '火山的呼吸', '地质'),
  landscape('book', '翻页的剧场', '纸艺'),
  landscape('ribbon', '绸光独舞', '舞台'),
  landscape('cellist', '弓弦之间', '室内乐'),
  landscape('dancer', '月下水袖', '戏曲'),
  landscape('skater', '街角的滑板手', '街头运动'),
  {
    id: 'builtin-meadow', title: '草地上的紫蝶', category: '动画短片', layout: 'meadow', kind: 'image',
    imageUrl: '/home-gallery/meadow.webp', videoUrl: '/home-gallery/meadow.webm?v=2',
    credit: '《Big Buck Bunny》无声节选 · © 2008, Blender Foundation / www.bigbuckbunny.org',
    sourceUrl: 'https://peach.blender.org/about/', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/'
  },
  photograph('milkyway', '群山之上是银河', '星空',
    'astrophotography/bright-stars-in-the-sky-over-the-hills.jpg.php'),
  photograph('aurora', '松林极光', '极地',
    'united-states/alaska/denali-national-park/aurora-borealis-denali-national-park-alaska.jpg.php'),
  photograph('starlane', '星河公路', '旅行',
    'astrophotography/milky-way-stars-over-the-lighted-highway.jpg.php'),
  photograph('stonearch', '岩拱下的星夜', '地质',
    'astrophotography/milky-way-galaxy-in-astrophotography-across-the-sky.jpg.php'),
  photograph('squall', '暴雨将至', '气象',
    'weather/landscape-with-storm-clouds-in-the-sky.jpg.php', 'folio'),
  photograph('ferry', '暮色里的渡轮', '城市',
    'china/hong-kong/sun-setting-behind-skyscrapers-in-hong-kong.jpg.php', 'folio'),
  photograph('canoes', '冰湖岸边的独木舟', '湖泊',
    'canada/alberta/banff-national-park/canoes-on-lake-with-mountains-in-the-scenic-background-in-banff-national-park-alberta-canada.jpg.php', 'folio'),
  photograph('mirrorpeak', '秋水映雪峰', '山川',
    'united-states/alaska/denali-national-park/landscape-and-reflection-of-denali-denali-national-park-alaska.jpg.php', 'folio'),
  photograph('sundown', '落日在帆间', '海岸',
    'china/hainan/sanya/sunset-on-the-beach-with-boat.jpg.php'),
  photograph('alpine', '穿过落基山', '森林',
    'canada/alberta/banff-national-park/beautiful-scenic-roadway-through-the-mountains-in-banff-national-park-alberta-canada.jpg.php', 'folio'),
  painting('waterlilies', '睡莲（百子莲）', '克洛德·莫奈', '1960.81'),
  painting('redfuji', '富岳三十六景·凯风快晴', '葛饰北斋', '1930.189'),
  painting('victoire', '圣维克多山', '保罗·塞尚', '1958.21'),
  painting('vases', '瓶中玫瑰', '皮埃尔-奥古斯特·雷诺阿', '1941.14'),
  painting('pourville', '普维尔的退潮', '克洛德·莫奈', '1947.196'),
  painting('antibes', '昂蒂布的园丁小屋', '克洛德·莫奈', '1916.1044')
]

// 灵感网站由管理员主动打开，收录链接不会自动下载或转载站内作品。
export const HOME_GALLERY_SOURCES = [
  {
    title: '克利夫兰艺术博物馆 · 透纳原作',
    url: 'https://www.clevelandart.org/art/1942.647',
    searchUrl: 'https://www.clevelandart.org/art/collection/search?search={query}',
    category: '名画'
  },
  {
    title: '荷兰国立博物馆 · 维米尔',
    url: 'https://www.rijksmuseum.nl/en/collection/SK-A-2344',
    searchUrl: 'https://www.rijksmuseum.nl/en/collection/search?query={query}',
    category: '名画'
  },
  { title: '美国国会图书馆 · 自由使用影像专题', url: 'https://www.loc.gov/free-to-use/', category: '摄影' },
  { title: '美国国家公园摄影', url: 'https://www.nps.gov/subjects/photography/index.htm', category: '摄影' },
  { title: 'NASA 地球观测站 · 卫星摄影', url: 'https://science.nasa.gov/earth/earth-observatory/', category: '摄影' },
  {
    title: 'NASA 图像与视频馆',
    url: 'https://images.nasa.gov/',
    searchUrl: 'https://images.nasa.gov/search?q={query}',
    category: '星空'
  },
  { title: 'NASA 每日天文图', url: 'https://science.nasa.gov/apod/', category: '星空' },
  { title: 'Lospec 像素调色板', url: 'https://lospec.com/palette-list', category: '像素艺术' },
  { title: 'Inconvergent · 生成艺术实验', url: 'https://inconvergent.net/generative/', category: '生成艺术' },
  { title: 'The Coding Train · 创意编程挑战', url: 'https://thecodingtrain.com/challenges', category: '生成艺术' },
  { title: 'Thisissand · 互动沙画', url: 'https://thisissand.com/', category: '放松体验' },
  { title: 'WindowSwap · 窗外风景', url: 'https://www.window-swap.com/', category: '放松体验' },
  { title: 'A Soft Murmur · 环境混音', url: 'https://asoftmurmur.com/', category: '放松体验' },
  { title: 'Bruno Simon · 驾车探索', url: 'https://bruno-simon.com/', category: '交互网站' },
  { title: 'Lusion · 互动工作室', url: 'https://lusion.co/', category: '交互网站' },
  { title: 'Awwwards · Lusion v3 交互动效档案', url: 'https://www.awwwards.com/sites/lusion-v3', category: '获奖网页' },
  { title: 'Awwwards · In Pieces 几何图鉴', url: 'https://www.awwwards.com/sites/in-pieces', category: '获奖网页' },
  { title: 'Awwwards · The Boat 互动绘本', url: 'https://www.awwwards.com/sites/the-boat', category: '获奖网页' }
]

function uniqueWorkIds(values) {
  if (!Array.isArray(values)) return []
  return [...new Set(values.filter((id) => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(id) && id !== 'classic'))]
}

function toMinuteOfDay(clock) {
  if (typeof clock !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) return null
  return Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))
}

/**
 * 按站点约定的北京时间选择作品池。config 为公开配置，date 为当前时刻。
 * 返回作品编号列表；经典模式、空池或未知模式返回空数组，结束分钟属于下一时段。
 */
export function resolveHomeGalleryPool(config, date = new Date()) {
  if (config?.mode === 'fixed') return uniqueWorkIds([config.fixedId])
  if (config?.mode !== 'shuffle') return []
  const fallback = uniqueWorkIds(config.selectedIds)
  if (!(date instanceof Date) || !Number.isFinite(date.getTime()) || !Array.isArray(config.schedules)) return fallback

  // 现代北京时间全年固定为 UTC+8；使用 UTC 方法避免访客电脑时区改变排期。
  const current = ((date.getUTCHours() + 8) % 24) * 60 + date.getUTCMinutes()
  for (const row of config.schedules) {
    const start = toMinuteOfDay(row?.start)
    const end = toMinuteOfDay(row?.end)
    if (start === null || end === null || start === end) continue
    const inWindow = start < end ? current >= start && current < end : current >= start || current < end
    if (inWindow) return uniqueWorkIds(row.selectedIds)
  }
  return fallback
}

function shuffled(ids, lastId, random) {
  const order = [...ids]
  for (let end = order.length - 1; end > 0; end--) {
    const index = Math.floor(random() * (end + 1))
    const picked = order[index]
    order[index] = order[end]
    order[end] = picked
  }
  // 换轮或切换时段时，延续当前画面的作品移到其他随机位置。
  if (order.length > 1 && order[0] === lastId) {
    const index = 1 + Math.floor(random() * (order.length - 1))
    order[0] = order[index]
    order[index] = lastId
  }
  return order
}

/**
 * 从 ids 抽一件作品，可传入上次返回的 previousState、[0,1) 随机函数及按 id 取分类的 categoryOf。
 * 返回 { id, state }。空池返回空编号；过期或损坏的存储会重新洗牌，单作品池允许重复。
 */
export function drawHomeGalleryWork(ids, previousState = null, random = Math.random, categoryOf = () => null, preferredId = '') {
  const pool = uniqueWorkIds(ids)
  // 工作池按集合识别，后台只改变勾选顺序时继续当前一轮。
  const poolKey = [...pool].sort().join('|')
  const lastId = pool.includes(previousState?.lastId) ? previousState.lastId : ''
  const saved = previousState?.remaining
  const valid = previousState?.poolKey === poolKey && lastId && Array.isArray(saved) &&
    saved.length < pool.length && saved.length === new Set(saved).size &&
    saved.every((id) => id !== lastId && pool.includes(id))
  const order = valid && saved.length ? [...saved] : shuffled(pool, lastId, random)
  // 保持同一轮每件只出现一次；数量较多的分类优先安排，以免在轮末连续堆积。
  const lastCategory = lastId ? categoryOf(lastId) : null
  const counts = new Map()
  for (const id of order) {
    const category = categoryOf(id)
    counts.set(category, (counts.get(category) || 0) + 1)
  }
  let pickedIndex = 0
  let bestCount = 0
  order.forEach((id, index) => {
    const category = categoryOf(id)
    if (!category || category === lastCategory || id === lastId) return
    // 只在同优先级候选中偏向天气作品，保持时段、分类交替和每轮不重复的约束。
    if (counts.get(category) > bestCount ||
        (counts.get(category) === bestCount && id === preferredId && random() < 0.7)) {
      pickedIndex = index
      bestCount = counts.get(category)
    }
  })
  const [id = ''] = order.splice(pickedIndex, 1)
  const remaining = order
  return { id, state: { poolKey, lastId: id, remaining } }
}
