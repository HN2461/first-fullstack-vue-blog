import { connectDatabase, disconnectDatabase } from '#config/database'
import { installMediaMenus } from '#modules/media/services/mediaMenu.service.js'

// 只安装两个新入口，不触发整套种子重置或历史资源迁移。
try {
  await connectDatabase()
  const apply = process.argv.includes('--apply')
  const plan = await installMediaMenus()
  console.log('资源菜单预览', JSON.stringify(plan))
  if (apply && plan.create.length) {
    await installMediaMenus(true)
    console.log('剩余变更', JSON.stringify(await installMediaMenus()))
  }
} finally {
  await disconnectDatabase()
}
