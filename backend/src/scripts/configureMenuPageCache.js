import { pathToFileURL } from 'node:url'
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { Menu } from '#modules/rbac/models/Menu.js'

// 只启用以列表、查询和只读工作区为主的页面，避免缓存编辑器、实时页面和长表单。
const CACHE_ENABLED_MENU_CODES = Object.freeze([
  'content.articles',
  'content.categories',
  'content.media',
  'content.tags',
  'governance.comments',
  'governance.menus',
  'governance.projecttimeline',
  'governance.roles',
  'governance.users',
  'knowledge.ledger.entries',
  'knowledge.ledger.overview',
  'questionbank.attempts',
  'questionbank.papers',
  'questionbank.questions'
])

/**
 * 为缺少缓存字段的历史菜单提供推荐值，保留管理员主动关闭和启用的结果。
 * @param {boolean} apply 只有显式传入 true 才能补齐字段
 * @returns {Promise<object>} 匹配、缺失、待补及实际更新的菜单数量和编码
 * @throws {Error} 写入后仍有目标缺少字段时停止并提示核对
 */
export async function configureMenuPageCache(apply = false) {
  // 直接读取原始字段，避免模型默认值 false 混淆「用户关闭」和「尚未设置」。
  const menus = await Menu.find({ code: { $in: CACHE_ENABLED_MENU_CODES } })
    .select('code pageCacheEnabled').sort({ code: 1 }).lean()
  const found = new Set(menus.map(menu => menu.code))
  const pending = menus.filter(menu => !Object.hasOwn(menu, 'pageCacheEnabled'))
  const report = {
    found: menus.length,
    missing: CACHE_ENABLED_MENU_CODES.filter(code => !found.has(code)),
    pending: pending.map(menu => menu.code),
    updated: 0
  }

  if (apply && pending.length) {
    const query = { _id: { $in: pending.map(menu => menu._id) }, pageCacheEnabled: { $exists: false } }
    const result = await Menu.updateMany(query, { $set: { pageCacheEnabled: true } })
    report.updated = result.modifiedCount
    if (await Menu.exists(query)) throw new Error('仍存在未补齐页面缓存配置的菜单，请重新核对')
  }
  return report
}

async function main() {
  await connectDatabase()
  try {
    const apply = process.argv.includes('--apply')
    const report = await configureMenuPageCache(apply)
    console.log(`模式：${apply ? '写入数据库' : 'dry-run（只预览）'}`)
    console.log(`匹配 ${report.found} 项，缺失字段 ${report.pending.length} 项，已补齐 ${report.updated} 项`)
    report.pending.forEach(code => console.log('[缺失字段]', code))
    report.missing.forEach(code => console.log('[跳过未安装菜单]', code))
  } finally {
    await disconnectDatabase()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error('菜单页面缓存配置失败', error)
    process.exitCode = 1
  })
}
