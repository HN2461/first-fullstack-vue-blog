import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { HOME_GALLERY_KEY, HOME_GALLERY_BUILTINS } from '../modules/settings/constants/homeGallery.js'
import { WEATHER_GALLERY_KEY, WEATHER_GROUPS } from '../modules/settings/constants/weatherGallery.js'
import { homeGallerySchema } from '../modules/settings/validators/homeGallery.validator.js'
import { weatherGallerySchema } from '../modules/settings/validators/weatherGallery.validator.js'

// 仅扩展 2026-12-23 这一批。未来增加作品或更改分组时，旧命令不能将新版默认值带到线上。
const newHomeIds = [
  'milkyway', 'aurora', 'starlane', 'stonearch', 'squall', 'ferry', 'canoes', 'mirrorpeak', 'sundown', 'alpine',
  'waterlilies', 'redfuji', 'victoire', 'vases', 'pourville', 'antibes'
].map(name => 'builtin-' + name)
const weatherDigest = '0666db9f17e5ec3cfb1b995627a3b5dd5cbe210d080ed4f593493698f165a605'

/**
 * 为已全选旧版内置作品的首页准备追加项。
 * @param {object} value 现有首页配置。
 * @returns {string[]} 本批待追加编号。固定、手选或已执行过的站点返回空数组。
 * @throws {Error} 旧配置损坏或追加后不再合法时停止。
 */
export function homeAdditions(value) {
  const { mode, selectedIds } = homeGallerySchema.parse(value)
  if (mode !== 'shuffle' || selectedIds.length !== 36 ||
      !selectedIds.every(id => HOME_GALLERY_BUILTINS.includes(id) && !newHomeIds.includes(id))) return []
  homeGallerySchema.parse({ ...value, selectedIds: [...selectedIds, ...newHomeIds] })
  return [...newHomeIds]
}

/**
 * 仅扩展使用原 23 张内置照片和原始天气分组的站点，保留用户的取景和播放参数。
 * @param {object} value 已保存的天气配置。
 * @param {object} defaults 经版本核验的前端默认图库。
 * @returns {object|null} 待追加的照片和各组编号。停用、替换、改组或已有新图时跳过。
 * @throws {Error} 现有配置、默认数据或追加结果无法通过业务校验时拒绝执行。
 */
export function weatherAdditions(value, defaults) {
  const config = weatherGallerySchema.parse(value)
  const { works, groups } = weatherGallerySchema.parse(defaults)
  const previous = new Set(works.slice(0, 23).map(row => row.id))
  if (config.playback.mode !== 'weather' || config.works.length !== previous.size ||
      config.works.some(row => !previous.has(row.id) || row.imageMediaId || !row.enabled)) return null
  const additions = { works: works.slice(23), groups: {} }
  const merged = {}
  for (const key of WEATHER_GROUPS) {
    const old = groups[key].filter(id => previous.has(id))
    if (!isDeepStrictEqual(config.groups[key], old)) return null
    additions.groups[key] = groups[key].filter(id => !previous.has(id))
    merged[key] = [...old, ...additions.groups[key]]
  }
  weatherGallerySchema.parse({ ...value, works: [...value.works, ...additions.works], groups: merged })
  return additions
}

async function main(args) {
  const apply = args[0] === '--apply'
  if (apply ? args.length !== 2 || !args[1].startsWith('--backup-dir=') : args.length && args.join(' ') !== '--dry-run') {
    throw new Error('用法：node src/scripts/expandBuiltinGalleries.js [--dry-run | --apply --backup-dir=备份数据库目录] < weather-defaults.json')
  }
  const raw = readFileSync(0, 'utf8').trim()
  if (createHash('sha256').update(raw).digest('hex') !== weatherDigest) throw new Error('前端默认图库与本次迁移版本不符')
  const defaults = JSON.parse(raw)
  const db = await connectDatabase()
  const settings = db.collection('settings')
  const keys = [HOME_GALLERY_KEY, WEATHER_GALLERY_KEY]
  const docs = await settings.find({ key: { $in: keys } }).limit(3).toArray()
  if (new Set(docs.map(row => row.key)).size !== docs.length) throw new Error('图库配置重复，已停止')
  const changes = []
  console.log(db.name, apply ? 'apply' : 'dry-run', '仅检查 settings.homeGallery、settings.weatherGallery')
  for (const key of keys) {
    const doc = docs.find(row => row.key === key)
    if (!doc) {
      console.log(key, '使用代码默认值，跳过')
      continue
    }
    const fields = {}
    if (key === HOME_GALLERY_KEY) {
      const ids = homeAdditions(doc.value)
      if (ids.length) fields['value.selectedIds'] = { $each: ids }
      console.log(key, '新增轮播作品', ids.length)
    } else {
      const extra = weatherAdditions(doc.value, defaults)
      if (extra) {
        fields['value.works'] = { $each: extra.works }
        for (const [group, ids] of Object.entries(extra.groups)) fields['value.groups.' + group] = { $each: ids }
      }
      console.log(key, '新增风景', extra?.works.length || 0, '匹配分组', Object.keys(extra?.groups || {}).length)
    }
    if (Object.keys(fields).length) changes.push({ doc, fields })
  }
  console.log('预计影响配置', changes.length, '条')
  if (!apply || !changes.length) return
  const dir = args[1].slice('--backup-dir='.length)
  const backup = statSync(path.join(dir, 'settings.bson'), { throwIfNoEntry: false })
  if (!path.isAbsolute(dir) || path.basename(dir) !== db.name || !backup?.isFile() || !backup.size) {
    throw new Error('未找到当前数据库的 settings.bson 备份')
  }
  for (const { doc, fields } of changes) {
    // 每条记录按读取值进行原子追加。并发修改时停止，重跑预演会跳过已完成的记录。
    const result = await settings.updateOne({
      _id: doc._id, key: doc.key, value: doc.value, updatedAt: doc.updatedAt ?? { $exists: false }
    }, { $push: fields, $currentDate: { updatedAt: true } })
    if (result.modifiedCount !== 1) throw new Error(doc.key + ' 已变更，请重新预演')
    console.log(doc.key, '追加完成')
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).finally(disconnectDatabase).catch(error => {
    console.error('图库扩展失败：' + error.message)
    process.exitCode = 1
  })
}
