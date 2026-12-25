import { pathToFileURL } from 'node:url'
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { CustomFestival } from '#modules/festival/models/CustomFestival.js'
import { SITE_DEFAULTS } from '#modules/settings/services/setting.service.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { User } from '#modules/user/models/User.js'

const SITE_KEYS = ['siteTitle', 'siteDescription', 'authorName', 'systemVersion']

const FIRST_DEPLOYMENT_FESTIVAL = {
  name: '网站首次成功部署纪念日',
  month: 6,
  day: 17,
  category: 'system-broadcast',
  source: '项目部署记录：2026-06-17 首次公网验证成功',
  greeting: '网站第一次成功运行并通过公网验证，纪念这次重要的起点。',
  effect: 'new-year',
  isMajor: true,
  enabled: true,
  deletedAt: null
}

/**
 * 补齐新站默认资料及纪念日。保留已手工调整、置空、停用或移入回收列表的记录。
 * @param {boolean} apply 默认只读，显式传入 true 后仅插入不存在的项目
 * @returns {Promise<object>} 本次运行前缺失的设置键及纪念日是否缺失
 * @throws {Error} 读取或插入失败时中止，重新预览可核对剩余项
 */
export async function ensureSiteProfileAndFestival(apply = false) {
  const { name, month, day } = FIRST_DEPLOYMENT_FESTIVAL
  const identity = { name, month, day }
  const [settings, festival] = await Promise.all([
    Setting.find({ key: { $in: SITE_KEYS } }).select('key updatedBy').lean(),
    CustomFestival.exists(identity)
  ])
  const missing = SITE_KEYS.filter(key => !settings.some(item => item.key === key))
  const plan = { missing, missingFestival: !festival }
  if (!apply || (!missing.length && festival)) return plan

  const updatedBy = settings.find(item => item.key === 'siteTitle')?.updatedBy ||
    (await User.findOne({ role: 'super_admin' }).select('_id').lean())?._id
  for (const key of missing) {
    await Setting.updateOne({ key }, {
      $setOnInsert: {
        key,
        value: SITE_DEFAULTS[key],
        group: key === 'systemVersion' ? 'system' : 'site',
        ...(updatedBy ? { updatedBy } : {})
      }
    }, { upsert: true })
  }
  if (!festival) {
    await CustomFestival.updateOne(identity, {
      $setOnInsert: { ...FIRST_DEPLOYMENT_FESTIVAL, ...(updatedBy ? { createdBy: updatedBy } : {}) }
    }, { upsert: true })
  }
  return plan
}

async function main() {
  await connectDatabase()
  try {
    const apply = process.argv.includes('--apply')
    const plan = await ensureSiteProfileAndFestival()
    console.log(`运行模式：${apply ? 'apply（仅补缺失项）' : 'dry-run（只预览）'}`)
    console.log(`缺失站点资料 ${plan.missing.length} 项`, plan.missing.join('、'))
    console.log(`首次部署纪念日：${plan.missingFestival ? '待创建' : '已有记录，保留现状'}`)
    if (apply && (plan.missing.length || plan.missingFestival)) {
      await ensureSiteProfileAndFestival(true)
      console.log('已补齐缺失项。')
    }
  } finally {
    await disconnectDatabase()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error)
    process.exitCode = 1
  })
}
