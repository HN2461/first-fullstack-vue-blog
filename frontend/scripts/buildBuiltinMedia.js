import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { BUILTIN_HOME_WORKS } from '../src/utils/homeGalleryCatalog.js'
import { FESTIVAL_SUBJECT_ICONS } from '../src/utils/festival/festivalSubjects.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const dev = process.argv.includes('--dev')
const target = path.join(root, dev ? 'node_modules/.cache' : 'dist')
const photos = JSON.parse(await fs.readFile(path.join(root, 'src/components/weather/weatherPhotos.json'), 'utf8'))
const entries = []
const tracked = new Set()
const hash = data => createHash('sha256').update(data).digest('hex')
const sizeText = (x, y) => x + ' × ' + y

// 不依赖额外的图像库。内置图片只使用 WebP、PNG 与静态 SVG，后者记录画布尺寸。
function dimensions(buffer, filename) {
  if (filename.endsWith('.png')) return sizeText(buffer.readUInt32BE(16), buffer.readUInt32BE(20))
  if (filename.endsWith('.svg')) {
    const box = /viewBox="([^"]+)"/.exec(buffer.toString())?.[1].split(/\s+/)
    return box ? sizeText(box[2], box[3]) : ''
  }
  if (!filename.endsWith('.webp')) return ''
  switch (buffer.toString('ascii', 12, 16)) {
    case 'VP8 ': return sizeText(buffer.readUInt16LE(26) & 16383, buffer.readUInt16LE(28) & 16383)
    case 'VP8X': return sizeText(buffer.readUIntLE(24, 3) + 1, buffer.readUIntLE(27, 3) + 1)
    case 'VP8L': {
      const bits = buffer.readUInt32LE(21)
      return sizeText(1 + (bits & 16383), 1 + ((bits >>> 14) & 16383))
    }
    default: throw new Error('无法识别 WebP 尺寸 ' + filename)
  }
}

const weatherPaths = new Map()
if (!dev) {
  for (const name of await fs.readdir(path.join(target, 'assets'))) {
    if (!name.endsWith('.webp')) continue
    const file = 'assets/' + name
    weatherPaths.set(hash(await fs.readFile(path.join(target, file))), file)
  }
}

// 目录按业务登记，编号不依赖打包后的文件名。保留内联 SVG 原文供按需读取，避免解析压缩后的 JS。
async function add(source, key, folder, title, details = {}) {
  const filename = path.basename(source)
  const absolute = path.join(root, source)
  if ((await fs.lstat(absolute)).isSymbolicLink()) throw new Error('资源不可为符号链接 ' + source)
  const data = await fs.readFile(absolute)
  const sha256 = hash(data)
  const entry = { key, folder, filename, title, size: data.length, dimensions: dimensions(data, filename), sha256, ...details }
  if (!data.length || entries.some(e => e.key === key) || tracked.has(source)) throw new Error('内置资源为空或重复 ' + key)
  if (source.startsWith('src/assets/festival-icons/')) entry.svg = data.toString('utf8')
  else {
    entry.file = dev ? source : source.startsWith('public/') ? source.slice(7) : weatherPaths.get(sha256)
    if (!entry.file || hash(await fs.readFile(path.join(dev ? root : target, entry.file))) !== sha256) {
      throw new Error('内置资源未正确进入构建产物 ' + source)
    }
  }
  tracked.add(source)
  entries.push(entry)
}

const homeVariants = [['imageUrl', 'cover'], ['portraitImageUrl', 'portrait'], ['videoUrl', 'video']]
for (const work of BUILTIN_HOME_WORKS) {
  for (const [field, variant] of homeVariants) {
    if (!work[field]) continue
    const source = 'public' + work[field].split('?')[0]
    const license = work.licenseUrl ? 'CC BY 3.0' : work.credit.includes('CC0') ? 'CC0' : '本站原创'
    await add(source, 'home:' + work.id.slice(8) + ':' + variant, 'home:' + variant, work.title, {
      workId: work.id, credit: work.credit, license, sourceUrl: work.sourceUrl, licenseUrl: work.licenseUrl,
      keywords: [work.category], motion: Boolean(work.sceneKey || work.videoUrl)
    })
  }
}
for (const photo of photos) {
  await add('src/assets/weather/' + photo.id + '.webp', 'weather:' + photo.id, 'weather:photo', photo.title, {
    workId: photo.id, credit: 'Good Free Photos', license: 'CC0 / 公有领域', sourceUrl: photo.source,
    keywords: [photo.province, photo.city, photo.district].filter(Boolean)
  })
  const entry = entries.at(-1)
  if (entry.size !== photo.size || entry.dimensions !== photo.dimensions) throw new Error('风景原件与说明不一致 ' + photo.id)
}
for (const [name, title] of Object.entries({ glimmer: '波光', rain: '细雨', snow: '雪花' })) {
  await add('src/assets/weather/' + name + '.webp', 'effect:' + name, 'weather:effect', title, { credit: '本站原创' })
}

const iconNames = { lantern: '灯笼', tangyuan: '汤圆', zongzi: '粽子', '2744': '雪花', '1f4c5': '日历' }
const iconDir = 'src/assets/festival-icons/'
const iconFiles = (await fs.readdir(path.join(root, iconDir))).filter(name => name.endsWith('.svg')).sort()
if ([...Object.values(FESTIVAL_SUBJECT_ICONS), '1f4c5'].some(id => !iconFiles.includes(id + '.svg'))) {
  throw new Error('节日映射存在缺失的图标')
}
for (const name of iconFiles) {
  const code = path.basename(name, '.svg')
  const subjects = Object.keys(FESTIVAL_SUBJECT_ICONS).filter(key => FESTIVAL_SUBJECT_ICONS[key] === code)
  const glyph = /^[\da-f]+(-[\da-f]+)*$/.test(code) ? String.fromCodePoint(...code.split('-').map(v => parseInt(v, 16))) : ''
  const title = [glyph, iconNames[code], subjects[0]].filter(Boolean).join(' · ') || code
  await add(iconDir + name, 'festival:' + code, 'festival:theme', title, {
    keywords: subjects, credit: ['lantern', 'tangyuan', 'zongzi'].includes(code) ? '本站绘制' : 'OpenMoji contributors · 本站适配',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://openmoji.org/'
  })
}
// 内联图标没有单独的公开文件，发布时将同一份署名和修改说明随站点提供。
if (!dev) await fs.copyFile(path.join(root, iconDir, 'ATTRIBUTION.md'), path.join(target, 'festival-icons-credits.txt'))

for (const [name, title] of Object.entries({ male: '男性默认头像', female: '女性默认头像', unknown: '通用默认头像' })) {
  await add('public/default-avatars/' + name + '.svg', 'avatar:' + name, 'user:avatar', title)
}
await add('public/favicon.svg', 'site:favicon', 'site:logo', '网站图标 · 经典书本')
await add('public/site-pages.png', 'site:pages', 'site:logo', '网站图标 · 蓝色书页', { credit: '本站原创' })
await add('public/beian-police.png', 'site:police', 'site:beian', '公安备案图标')
for (const weight of ['regular', 'bold']) {
  await add('public/fonts/noto-sans-sc-' + weight + '.woff2', 'font:web:' + weight, 'font:web',
    '思源黑体 · ' + (weight === 'bold' ? '粗体' : '常规'), { credit: 'Noto Sans SC', license: 'SIL OFL 1.1' })
}

// 未登记的新文件需要人工确认归属，不能因为放在静态目录中就自动公开。
for (const dir of ['public', 'src/assets']) {
  const names = await fs.readdir(path.join(root, dir), { recursive: true })
  for (const name of names) {
    const source = dir + '/' + name.replaceAll('\\', '/')
    if (/\.(svg|png|jpe?g|webp|avif|gif|ico|mp4|webm|mp3|wav|woff2?|ttf|pdf|docx?|xlsx?|zip)$/i.test(name) && !tracked.has(source)) {
      throw new Error('未登记的项目资源，请先确认用途和授权 ' + source)
    }
  }
}
const manifest = { schema: 1, version: hash(JSON.stringify(entries)), entries }
if (!dev) manifest.indexHash = hash(await fs.readFile(path.join(target, 'index.html')))
await fs.mkdir(target, { recursive: true })
await fs.writeFile(path.join(target, 'builtin-media.json'), JSON.stringify(manifest))
console.log('前端内置资源核对通过', entries.length, '份，版本', manifest.version.slice(0, 12))
