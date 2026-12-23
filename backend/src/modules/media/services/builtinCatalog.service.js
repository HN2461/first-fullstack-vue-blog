import fs from 'node:fs/promises'
import sharp from 'sharp'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { env } from '#config/env'
import { resourceError } from '../constants/resourceScenes.js'
import fonts from '../../../data/builtinFonts.json' with { type: 'json' }
import { WEATHER_BUILTINS } from '#modules/settings/constants/weatherGallery.js'
import { HOME_GALLERY_BUILTINS } from '#modules/settings/constants/homeGallery.js'

const samples = new Map()
const hash = data => createHash('sha256').update(data).digest('hex')
const frontend = path.resolve(env.rootDir, '../frontend')
const backendAssets = path.resolve(env.rootDir, 'src/assets')
const mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webm': 'video/webm', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }
const sections = {
  home: ['首页展览', '公开门户首页与作品预览', { cover: '展览主图', portrait: '竖屏适配', video: '视频素材' }],
  weather: ['天气风景', '工作台天气横条、预报详情', { photo: '风景照片', effect: '动态效果素材' }],
  festival: ['节日与节气', '节日列表、倒计时与庆祝弹窗', { theme: '节日主题图标' }],
  user: ['用户认证', '未设置自定义头像时使用', { avatar: '默认头像' }],
  site: ['网站基础', '网站标签页与首页标识', { logo: '网站图标', beian: '备案图标' }],
  font: ['字体资源', '网站文字排版', { web: '网站字体', pdf: '简历导出字体' }],
  legacy: ['旧版节日图标', '保留旧版节日图标地址，当前节日页面和弹窗已使用新版图标。', { festival: 'Twemoji 图标' }]
}
let cached

function unavailable() {
  return resourceError(503, 'BUILTIN_MANIFEST_INVALID', '内置资源清单缺失或版本不匹配，请在资源维护中核对')
}

function validateEntry(item, dev, server) {
  const [section, child] = item.folder.split(':')
  if (!sections[section]?.[2]?.[child] || !/^[a-z0-9-]+(:[a-z0-9-]+)+$/.test(item.key) ||
    !/^[\w-]+\.(svg|png|webp|webm|woff2|ttf)$/.test(item.filename) ||
    !Number.isSafeInteger(item.size) || item.size < 1 || !/^[a-f0-9]{64}$/.test(item.sha256)) throw unavailable()
  if (server) return
  if (item.folder === 'festival:theme') {
    if (!item.svg || item.file || hash(item.svg) !== item.sha256 || !item.filename.endsWith('.svg')) throw unavailable()
  } else {
    // 只允许已审查的静态资源目录和扩展名。前端清单永远无法选择后端文件。
    const file = dev ? item.file?.replace(/^public\//, '').replace(/^src\/assets\/weather\//, 'assets/') : item.file
    if (!/^(?:(?:home-gallery|assets)\/[\w-]+\.(?:webp|webm)|(?:assets\/festival-icons|default-avatars)\/[\w-]+\.svg|fonts\/[\w-]+\.woff2|beian-police\.png|favicon\.svg)$/.test(file) ||
      path.extname(file) !== path.extname(item.filename) || item.svg) throw unavailable()
  }
  for (const value of [item.sourceUrl, item.licenseUrl]) {
    if (value && !/^https:\/\//.test(value)) throw unavailable()
  }
}

function buildFolders(entries) {
  const folders = []
  function add(key, name, parentId, description, rows) {
    if (!rows.length) return
    const id = 'builtin' + (key ? ':' + key : '')
    folders.push({
      id, name, parentId, description, count: rows.length, directCount: rows.filter(r => r.folder === key).length,
      system: true, builtinKey: 'resources', readonly: true, origin: 'builtin', owner: null
    })
  }
  add('', '内置资源', null, '随项目发布的原始文件，按用途查看和下载。', entries)
  for (const [group, [name, usage, children]] of Object.entries(sections)) {
    const rows = entries.filter(e => e.folder.startsWith(group + ':'))
    add(group, name, 'builtin', usage, rows)
    for (const [key, label] of Object.entries(children)) {
      const folder = group + ':' + key
      const files = rows.filter(e => e.folder === folder)
      add(folder, label, 'builtin:' + group, files[0]?.usageText, files)
    }
  }
  for (const node of folders) node.childCount = folders.filter(f => f.parentId === node.id).length
  return folders
}

/**
 * 读取当前前端版本及独立的后端字体清单，缓存随前端原子发布切换。
 * @param {boolean} refresh 维护检查时忽略缓存。
 * @returns {Promise<object>} 仅供服务端使用的清单、目录及版本。
 * @throws {Error} 未生成清单、身份冲突或摘要不符时拒绝读取，不回退到上传目录。
 */
export async function getBuiltinCatalog(refresh = false) {
  const devFile = path.join(frontend, 'node_modules/.cache/builtin-media.json')
  const dev = env.nodeEnv === 'development' && await fs.stat(devFile).then(() => true, () => false)
  const testRoot = path.join(env.rootDir, 'tests/.tmp/builtin-fixture')
  const fixture = env.nodeEnv === 'test' && await fs.stat(testRoot).then(() => true, () => false)
  const root = fixture ? testRoot : env.nodeEnv === 'production' || dev ? frontend : path.join(frontend, 'dist')
  const manifest = dev ? devFile : path.join(root, 'builtin-media.json')
  try {
    const info = await fs.stat(manifest)
    const stamp = [manifest, info.ino, info.size, info.mtimeMs, info.ctimeMs].join('|')
    if (!refresh && cached?.stamp === stamp) return cached
    if (info.size > 8 * 1024 * 1024) throw unavailable()
    const data = JSON.parse(await fs.readFile(manifest, 'utf8'))
    if (data.schema !== 1 || !Array.isArray(data.entries) || !data.entries.length ||
      hash(JSON.stringify(data.entries)) !== data.version) throw unavailable()
    if (!dev && hash(await fs.readFile(path.join(root, 'index.html'))) !== data.indexHash) throw unavailable()
    const index = new Map()
    const entries = [...data.entries, ...fonts].map(item => {
      const server = fonts.includes(item)
      validateEntry(item, dev, server)
      const [section, child] = item.folder.split(':')
      const [module, usage, labels] = sections[section]
      const id = 'builtin:' + item.key
      if (index.has(id)) throw unavailable()
      const mimeType = mime[path.extname(item.filename)]
      const kind = mimeType.split('/')[0]
      const row = {
        ...item, id, section, mimeType, kind, originalName: item.title, fileClass: kind,
        origin: 'builtin', readonly: true, systemManaged: true, categoryId: 'builtin:' + item.folder,
        category: labels[child], categoryPath: ['内置资源', module, labels[child]].join(' / '),
        usageText: server ? '简历 PDF 导出' : child === 'beian' ? '网站底部公安备案' : usage,
        downloadable: !server, sampleOnly: server, server, root: server ? backendAssets : root,
        url: '/api/admin/media/builtins/' + encodeURIComponent(id) + '?v=' + item.sha256.slice(0, 12)
      }
      index.set(id, row)
      return row
    })
    cached = { stamp, index, entries, folders: buildFolders(entries), version: data.version, fontVersion: hash(JSON.stringify(fonts)) }
    return cached
  } catch {
    throw unavailable()
  }
}

// 按清单身份核对磁盘边界及内容，避免前端独立升级时同路径指向不同版本。
async function readEntry(item) {
  let bytes
  if (item.svg) bytes = Buffer.from(item.svg)
  else {
    const root = await fs.realpath(item.root)
    const file = path.resolve(root, item.file)
    if (!file.startsWith(root + path.sep) || await fs.realpath(file) !== file || (await fs.stat(file)).size !== item.size) throw unavailable()
    bytes = await fs.readFile(file)
  }
  if (bytes.length !== item.size || hash(bytes) !== item.sha256) throw unavailable()
  return bytes
}

/**
 * 按稳定编号读取内置原件，后端字体只供预览。
 * @param {string} id 清单编号。
 * @param {boolean} download 是否下载。
 * @param {string} version 可选的客户端文件版本。
 * @returns {Promise<object>} 经摘要确认的内容、类型和原名。
 * @throws {Error} 未登记、版本切换、禁止下载或文件异常时拒绝。
 */
export async function readBuiltin(id, download, version) {
  const item = (await getBuiltinCatalog()).index.get(id)
  if (!item) throw resourceError(404, 'BUILTIN_NOT_FOUND', '内置资源不存在')
  if (version && version !== item.sha256.slice(0, 12)) throw resourceError(409, 'BUILTIN_UPDATED', '资源版本已更新，请刷新目录')
  if (download && !item.downloadable) throw resourceError(403, 'BUILTIN_PREVIEW_ONLY', '此资源仅供预览')
  try {
    const bytes = await readEntry(item)
    if (!item.server) return { bytes, mimeType: item.mimeType, filename: item.filename }
    // 简历字体仅供预览。服务端固定字样与样式，任何读取方式都不会传出 TTF 原件。
    if (!samples.has(item.sha256)) {
      const latin = item.key.includes(':latin:')
      const font = item.key.endsWith(':bold') ? 'Noto Sans SC Bold 40' : 'Noto Sans SC 40'
      const image = sharp({ text: {
        text: latin ? 'The quick brown fox' : '春风又绿江南岸',
        font, fontfile: path.join(item.root, item.file), dpi: 160, rgba: true
      } }).flatten({ background: '#ffffff' }).png().toBuffer()
      samples.set(item.sha256, image)
      image.catch(() => samples.delete(item.sha256))
    }
    return { bytes: await samples.get(item.sha256), mimeType: 'image/png', filename: 'font-sample.png' }
  } catch {
    throw resourceError(409, 'BUILTIN_UNAVAILABLE', '内置文件缺失或内容变化，请核对发布版本')
  }
}

/**
 * 核对内置原件及业务编号，按模块汇总，不计入上传配额。
 * @returns {Promise<object>} 版本、数量、体积和异常明细，不包含磁盘路径。
 * @throws {Error} 清单异常时停止检查，单个原件异常继续核对其余文件。
 */
export async function auditBuiltins() {
  const { entries, folders, version, fontVersion } = await getBuiltinCatalog(true)
  const issues = []
  for (const item of entries) {
    try { await readEntry(item) } catch { issues.push({ id: item.id, name: item.filename, problem: '文件缺失或摘要不符' }) }
  }
  for (const [folder, known] of [['home:cover', HOME_GALLERY_BUILTINS], ['weather:photo', WEATHER_BUILTINS]]) {
    const found = entries.filter(e => e.folder === folder).map(e => e.workId)
    for (const id of new Set([...found, ...known])) {
      if (!known.includes(id) || !found.includes(id)) issues.push({ id, name: id, problem: '前后端业务编号不一致' })
    }
  }
  // 仅核对发布包的约定媒体目录，不遍历上传区、私人目录、配置或其他应用文件。
  const frontendRoot = entries.find(e => !e.server)?.root
  if (env.nodeEnv !== 'development' || !cached.stamp.includes('node_modules')) {
    for (const base of [frontendRoot, backendAssets]) {
      const listed = new Set(entries.filter(e => e.root === base).map(e => e.file))
      for (const name of await fs.readdir(base, { recursive: true })) {
        const file = name.replaceAll('\\', '/')
        if (!/\.(png|jpe?g|svg|webp|gif|avif|mp4|webm|woff2?|ttf|pdf|mp3|wav)$/i.test(file) || listed.has(file)) continue
        issues.push({ id: 'unknown-' + issues.length, name: path.basename(name), problem: '发布目录中有未登记原件' })
      }
    }
  }
  const bytes = rows => rows.reduce((sum, item) => sum + item.size, 0)
  const groups = folders.filter(f => f.parentId === 'builtin').map(f => ({
    id: f.id, name: f.name, count: f.count, bytes: bytes(entries.filter(e => e.categoryId.startsWith(f.id + ':')))
  }))
  return { version, fontVersion, groups, count: entries.length, bytes: bytes(entries), issues, scannedAt: new Date() }
}
