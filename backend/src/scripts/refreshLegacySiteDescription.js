import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { SITE_DEFAULTS } from '#modules/settings/services/setting.service.js'

const key = 'siteDescription'
const legacy = '一个持续建设的个人技术知识库，记录前端、后端、数据库、项目部署与日常实践。'

/**
 * 只替换仍与旧预设完全一致的简介，不接触站名、品牌、文章和其他业务集合。
 * @param {boolean} apply 单独显式执行才写入，默认预演
 * @param {string} backupDir 本次发布的 mongodump 库目录
 * @returns {Promise<object>} 命中数量及修改数量。自定义、已清空或已更新的简介跳过。
 * @throws {Error} 缺少有效备份或预演后记录发生变化时停止。
 */
export async function refreshLegacySiteDescription(apply = false, backupDir = '') {
  const record = await Setting.findOne({ key, value: legacy }).select('_id updatedAt').lean()
  if (!record || !apply) return { matched: Number(Boolean(record)), modified: 0 }
  const db = Setting.db.name
  if (!backupDir || path.basename(path.resolve(backupDir)) !== db) throw new Error('请提供本次备份对应的数据库目录')
  const stat = await fs.stat(path.join(backupDir, 'settings.bson'))
  if (!stat.isFile() || !stat.size) throw new Error('站点设置备份不可用，未执行写入')
  const result = await Setting.updateOne(
    { _id: record._id, key, value: legacy, updatedAt: record.updatedAt },
    { $set: { value: SITE_DEFAULTS.siteDescription }, $inc: { revision: 1 } }
  )
  if (result.modifiedCount !== 1) throw new Error('简介已变更，请重新预演')
  return { matched: 1, modified: 1 }
}

async function main() {
  await connectDatabase()
  try {
    const apply = process.argv.includes('--apply')
    const preview = await refreshLegacySiteDescription()
    console.log('旧版预设简介命中数量', preview.matched)
    if (apply) {
      const backup = process.argv.find(value => value.startsWith('--backup-dir='))?.slice('--backup-dir='.length)
      console.log('本次写入结果', await refreshLegacySiteDescription(true, backup))
    }
  } finally {
    await disconnectDatabase()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
