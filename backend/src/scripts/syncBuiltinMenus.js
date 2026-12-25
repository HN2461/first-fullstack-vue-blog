import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { syncMissingBuiltinMenus } from '#modules/rbac/services/rbac.service.js'
import { Menu } from '#modules/rbac/models/Menu.js'

async function main() {
  await connectDatabase()

  try {
    if (!await Menu.exists({})) throw new Error('全新站点请先启动后端，完成菜单及角色初始化')
    const plan = await syncMissingBuiltinMenus()
    console.log(`待补菜单 ${plan.create.length} 项，待停用系统入口 ${plan.retire.length} 项`)
    plan.create.forEach(code => console.log('[新增]', code))
    plan.retire.forEach(code => console.log('[停用]', code))
    for (const entry of plan.conflicts) {
      console.log(`[冲突] ${entry.code} 的路径 ${entry.routePath} 已由 ${entry.occupiedBy} 使用`)
    }
    if (plan.conflicts.length) throw new Error('请核对冲突，未修改任何菜单')
    if (!process.argv.includes('--apply')) {
      console.log('当前仅预览。确认并备份后加 --apply 执行，不调整既有角色授权。')
      return
    }
    await syncMissingBuiltinMenus(true)
    console.log('内置菜单安装完成。新入口的角色分配请在角色管理中核对。')
  } finally {
    await disconnectDatabase()
  }
}

main().catch((error) => {
  console.error('菜单同步失败:', error)
  process.exitCode = 1
})
