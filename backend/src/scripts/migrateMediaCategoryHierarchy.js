import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { env } from '#config/env'
import { MediaCategory } from '#modules/media/models/MediaCategory.js'

const apply = process.argv.includes('--apply')
const verifyOnly = process.argv.includes('--verify')
const backupArgument = process.argv.find((argument) => argument.startsWith('--backup-dir='))
const backupDirectory = backupArgument?.slice('--backup-dir='.length) || ''
const hierarchyIndexName = 'owner_1_parentId_1_name_1'

function isLegacyCategoryIndex(index) {
  const keys = Object.entries(index.key || {})
  return index.unique === true && keys.length === 2 &&
    keys[0][0] === 'owner' && keys[0][1] === 1 &&
    keys[1][0] === 'name' && keys[1][1] === 1
}

function isHierarchyIndex(index) {
  const keys = Object.entries(index.key || {})
  return index.unique === true && keys.length === 3 &&
    keys[0][0] === 'owner' && keys[0][1] === 1 &&
    keys[1][0] === 'parentId' && keys[1][1] === 1 &&
    keys[2][0] === 'name' && keys[2][1] === 1
}

async function listIndexes() {
  const collections = await mongoose.connection.db.listCollections({ name: MediaCategory.collection.name }).toArray()
  return collections.length ? MediaCategory.collection.listIndexes().toArray() : []
}

async function getMigrationState() {
  const [categoryCount, missingParentId, duplicateRows, indexes] = await Promise.all([
    MediaCategory.countDocuments(),
    MediaCategory.countDocuments({ parentId: { $exists: false } }),
    MediaCategory.aggregate([
      { $group: { _id: { owner: '$owner', parentId: { $ifNull: ['$parentId', null] }, name: '$name' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: 'count' }
    ]),
    listIndexes()
  ])
  return {
    categoryCount,
    missingParentId,
    duplicateSiblingNames: duplicateRows[0]?.count || 0,
    legacyOwnerNameIndex: indexes.some(isLegacyCategoryIndex),
    hierarchyIndex: indexes.some(isHierarchyIndex)
  }
}

function assertBackupExists() {
  if (!backupDirectory) throw new Error('apply 必须通过 --backup-dir 指定本次发布的 MongoDB 备份目录')
  const categoryBackup = path.join(backupDirectory, `${MediaCategory.collection.name}.bson`)
  if (!fs.existsSync(categoryBackup) || fs.statSync(categoryBackup).size === 0) {
    throw new Error(`分类集合备份缺失或为空：${categoryBackup}`)
  }
}

async function applyMigration() {
  assertBackupExists()
  const state = await getMigrationState()
  if (state.duplicateSiblingNames) throw new Error('发现同一父目录下的重名分类，已停止建立唯一索引')
  await MediaCategory.updateMany({ parentId: { $exists: false } }, { $set: { parentId: null } })
  await MediaCategory.collection.createIndex({ owner: 1, parentId: 1, name: 1 }, {
    unique: true,
    name: hierarchyIndexName
  })

  const indexes = await listIndexes()
  for (const index of indexes.filter(isLegacyCategoryIndex)) {
    await MediaCategory.collection.dropIndex(index.name)
    console.log(`已删除旧的全局分类名称索引：${index.name}`)
  }
}

async function verifyMigration() {
  const state = await getMigrationState()
  console.log('校验结果：', JSON.stringify(state, null, 2))
  if (state.missingParentId || state.duplicateSiblingNames || !state.hierarchyIndex || state.legacyOwnerNameIndex) {
    throw new Error('自定义分类层级迁移校验未通过')
  }
}

async function main() {
  await mongoose.connect(env.mongodbUri, { autoIndex: false, autoCreate: false })
  try {
    console.log(`模式：${verifyOnly ? 'verify' : apply ? 'apply' : 'dry-run'}`)
    if (verifyOnly) {
      await verifyMigration()
      return
    }

    const state = await getMigrationState()
    console.log('迁移范围：', JSON.stringify(state, null, 2))
    if (!apply) {
      console.log('当前为 dry-run，传入 --apply 并指定备份目录后才会写入数据库。')
      return
    }

    await applyMigration()
    await verifyMigration()
    console.log('自定义分类层级迁移完成。')
  } finally {
    await mongoose.disconnect()
  }
}

main().catch((error) => {
  console.error('自定义分类层级迁移失败：', error)
  process.exitCode = 1
})
