import { pathToFileURL } from 'node:url'
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { HOME_GALLERY_KEY } from '../modules/settings/constants/homeGallery.js'
import { homeGallerySchema } from '../modules/settings/validators/homeGallery.validator.js'

// 名单锁定在本次发布，保证以后重跑脚本时不会擅自勾选未来新增的作品。
const previousIds = [
  'orbit', 'pixel', 'tide', 'koi', 'jelly', 'snow', 'rain', 'balloon', 'bamboo', 'gear'
].map(key => 'builtin-' + key)
const releaseIds = [
  'murmuration', 'fox', 'lotus', 'firefly', 'whale', 'butterfly', 'reef',
  'origami', 'loom', 'typepress', 'stainedglass', 'prism', 'zoetrope', 'mobile',
  'airship', 'eclipse', 'record', 'sail', 'volcano', 'book', 'ribbon', 'meadow'
].map(key => 'builtin-' + key)

/**
 * 为旧版勾选全部动态作品的默认播放池准备本次追加清单。
 * @param {object} value 数据库原始首页配置。
 * @returns {{ reason: string, additions: string[] }} 空列表表示保留管理员的选择。
 * @throws {Error} 配置损坏或追加后无法校验时拒绝迁移。
 */
export function planGalleryExpansion(value) {
  if (!homeGallerySchema.safeParse(value).success) throw new Error('首页配置未通过校验，请核对后台设置')
  const selected = new Set(value.selectedIds)
  if (value.mode !== 'shuffle') return { reason: '当前为经典或固定模式', additions: [] }
  if (!previousIds.every(id => selected.has(id))) return { reason: '旧版动态作品为手选子集', additions: [] }
  const missing = releaseIds.filter(id => !selected.has(id))
  if (missing.length === 0) return { reason: '本次新增作品已全部入选', additions: [] }
  // 新作品随单次原子更新一起启用；部分入选意味着管理员已使用新版自行挑选。
  if (missing.length !== releaseIds.length) return { reason: '本次新增作品已由管理员单独挑选', additions: [] }
  homeGallerySchema.parse({ ...value, selectedIds: [...value.selectedIds, ...missing] })
  return { reason: '找到旧版动态作品全选的轮播配置', additions: missing }
}

async function main(args) {
  if (args.length > 1 || (args.length && !['--dry-run', '--apply'].includes(args[0]))) {
    throw new Error('用法：node src/scripts/expandHomeGallerySelection.js [--dry-run|--apply]')
  }
  const apply = args[0] === '--apply'
  try {
    const db = await connectDatabase()
    // 直接读取现有集合，预演时不会触发模型的自动建集合、索引或默认值。
    const settings = db.collection('settings')
    const matches = await settings.find({ key: HOME_GALLERY_KEY }).limit(2).toArray()
    console.log(`数据库 ${db.name}，${apply ? 'apply' : 'dry-run'}，范围 settings.homeGallery`)
    if (matches.length > 1) throw new Error('存在重复的首页配置，已停止')
    const [record] = matches
    if (!record) {
      console.log('影响 0 条，站点使用代码默认播放池')
      return
    }
    const { reason, additions } = planGalleryExpansion(record.value)
    const before = record.value.selectedIds.length
    console.log(`${reason}，影响 ${additions.length ? 1 : 0} 条，播放池 ${before} → ${before + additions.length} 件`)
    if (!additions.length || !apply) return
    const update = await settings.updateOne({
      _id: record._id, key: HOME_GALLERY_KEY, value: record.value,
      updatedAt: record.updatedAt ?? { $exists: false }
    }, {
      $push: { 'value.selectedIds': { $each: additions } },
      $currentDate: { updatedAt: true }
    })
    if (update.modifiedCount !== 1) throw new Error('读取后首页配置已变更，请重新预演')
    console.log(`已为默认播放池追加 ${additions.length} 件作品`)
  } finally {
    await disconnectDatabase()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('首页作品迁移失败：' + error.message)
    process.exitCode = 1
  })
}
