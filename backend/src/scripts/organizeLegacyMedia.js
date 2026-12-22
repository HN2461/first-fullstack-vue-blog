import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { env } from '#config/env'
import { Media } from '#modules/media/models/Media.js'
import { MediaCategory } from '#modules/media/models/MediaCategory.js'
import { MediaVersion } from '#modules/media/models/MediaManagement.js'
import { User } from '#modules/user/models/User.js'
import { Setting } from '#modules/settings/models/Setting.js'
import { findMediaReferences } from '#modules/media/services/mediaReference.service.js'
import { deleteMedia } from '#modules/media/services/media.service.js'
import { getResourceStorageAreas, resolveResourcePath, planResourceRelocation } from '#modules/media/services/resourceStorage.service.js'

// 仅针对本次人工复核的台账。文件名、地址和用户编号留在服务器的受限备份目录内。
const archive = {
  site: '站点素材',
  pictures: '个人素材/其他图片',
  deleted: '个人素材/其他图片',
  backdrop: '个人素材/背景与表情',
  design: '个人素材/截图与设计',
  video: '个人素材/视频',
  archive: '个人素材/资料包',
  private: '工作/个人资料'
}
const source = {
  avatar: '历史未登记资源',
  body: '文章正文图片',
  snapshot: '文章快照原始文档',
  duplicate: '文章原始文档'
}
const expected = {
  site: 2, pictures: 13, deleted: 3, backdrop: 4, design: 3, video: 1, archive: 1,
  private: 5, avatar: 2, body: 20, snapshot: 2, duplicate: 2
}
const reason = '历史文档整理：已核实快照原件内容一致且正在使用，保留旧副本供恢复'

function check(ok, message) {
  if (!ok) throw new Error(message)
}

async function hashFile(filename) {
  const digest = createHash('sha256')
  for await (const part of createReadStream(filename)) digest.update(part)
  return digest.digest('hex')
}

async function checkBackup(root) {
  check(root && path.isAbsolute(root), '写入需要指定绝对备份目录')
  for (const name of [Media, MediaCategory, User, Setting]) {
    const bson = path.join(root, 'mongodb-before', mongoose.connection.name, name.collection.name + '.bson')
    check((await fs.stat(bson)).size > 0, '数据库备份不完整')
  }
  for (const area of getResourceStorageAreas().filter(a => !a.temporary)) {
    const copy = path.join(root, path.basename(area.path))
    check((await fs.stat(copy)).isDirectory() && await fs.realpath(copy) !== await fs.realpath(area.path), '缺少独立的永久目录备份')
  }
  check((await fs.stat(path.join(root, 'verified.sha256'))).size > 0, '尚未核对文件快照')
}

function validateScope({ owner, entries }) {
  check(mongoose.isObjectIdOrHexString(owner) && Array.isArray(entries), '清单格式错误')
  check(entries.every(e => mongoose.isObjectIdOrHexString(e.id) && Object.hasOwn(expected, e.action)), '未知的文件或动作')
  check(new Set(entries.map(e => e.id)).size === entries.length, '清单内出现重复文件')
  for (const [action, count] of Object.entries(expected)) {
    check(entries.filter(e => e.action === action).length === count, '清单数量与已确认的范围不符')
  }
  for (const e of entries) {
    check(e.from === (source[e.action] || '默认素材'), '清单原分类不符')
    check(e.oldScene === (e.action === 'avatar' ? 'user-avatar' : 'admin-library'), '清单来源不符')
    check(Boolean(e.deletedAt) === (e.action === 'deleted'), '不允许改变原回收站状态')
    if (e.action === 'duplicate') {
      const keep = entries.filter(item => item.action === 'snapshot' && item.sha === e.sha && item.oldName === e.oldName)
      check(keep.length === 1, '找不到唯一的同内容文档')
    }
  }
}

async function checkUsage(media, action, codes) {
  const refs = await findMediaReferences(media)
  const type = { site: 'setting', body: 'articleContent', snapshot: 'articleDocument', avatar: 'userAvatar' }[action]
  if (!type) {
    check(!refs.length && !media.article && !media.feedback && !media.workJournalLog, '待归档文件出现引用')
    check(!await MediaVersion.exists({ 'entries.mediaId': media._id }), '仍有版本组关联')
    return
  }
  check(refs.length === 1 && refs[0].type === type, '用途改变，请重新审阅')
  const ref = refs[0]
  if (action === 'site') {
    check(ref.ownerTitle === 'accountRecovery' && codes.some(c => c?.mediaId === media.id && c.url === media.url), '账号找回二维码已更换')
  } else if (action === 'avatar') {
    check(media.sourceTargetId === ref.ownerId && await User.exists({
      _id: ref.ownerId, avatarMediaId: media._id, avatar: media.url
    }), '头像与使用账号不符')
  } else {
    check(ref.status === 'published' && ref.ownerId === String(media.article), '发布文章与原件关系不符')
  }
}

async function inspect(plan) {
  const { owner, entries } = plan
  validateScope(plan)
  check(await User.exists({ _id: owner, role: 'super_admin' }), '归属账号发生变化')
  const folders = await MediaCategory.find({ $or: [{ system: true }, { owner, accessMode: { $ne: 'vault' } }] }).lean()
  const retired = folders.find(c => c.name === '默认素材' && c.system)
  const byId = new Map(folders.map(c => [String(c._id), c]))
  const lookup = new Map()
  const missing = new Set()
  const former = entries.find(e => e.action === 'site').fromId
  if (retired) check(!retired.owner && String(retired._id) === former, '旧预设编号变化')
  check(!await Media.exists({ _id: { $nin: entries.map(e => e.id) }, $or: [{ categoryId: former }, { category: '默认素材' }] }), '有清单外的旧分类文件')
  check(!await MediaCategory.exists({ parentId: former }), '旧分类仍有子目录')
  for (const folder of new Set(Object.values(archive))) {
    let parentId = null
    let current = ''
    for (const name of folder.split('/')) {
      current = current ? current + '/' + name : name
      const existing = parentId !== undefined && folders.find(c => !c.system && String(c.owner) === owner &&
        c.name === name && String(c.parentId || '') === String(parentId || ''))
      if (existing) {
        check(existing.accessMode !== 'vault' && existing.builtinKey !== 'vault', '不可使用密码箱')
        lookup.set(current, existing)
      } else missing.add(current)
      parentId = existing?._id
    }
  }
  const avatar = folders.find(c => c.system && !c.owner && c.name === '用户头像')
  check(avatar, '缺少用户头像系统分类')
  const config = (await Setting.findOne({ key: 'accountRecovery' }).select('value.qq.qrCode value.wechat.qrCode').lean())?.value
  const codes = [config?.qq?.qrCode, config?.wechat?.qrCode]
  const docs = await Media.find({ _id: { $in: entries.map(e => e.id) }, uploader: owner, accessScope: { $in: ['public', 'private'] } })
  const queue = []
  for (const e of entries) {
    const m = docs.find(item => item.id === e.id)
    check(m && m.originalName === e.oldName && m.size === e.size && m.lifecycleStatus === 'retained' && !m.expiresAt, '清单文件、归属或保留状态变化')
    const file = await resolveResourcePath(m)
    const info = await fs.stat(file)
    check(file === path.resolve(m.storagePath) && info.size === e.size && info.nlink === 1 && await hashFile(file) === e.sha, '原件发生变化')
    const folder = archive[e.action]
    const dest = folder ? lookup.get(folder) : e.action === 'avatar' ? avatar : byId.get(e.fromId)
    const scope = e.action === 'private' ? 'private' : 'public'
    const scene = { body: 'article-content', snapshot: 'article-resource' }[e.action] || e.oldScene
    const recycled = e.action === 'duplicate' && m.deletedAt && m.deletionReason === reason
    const archived = dest && String(dest._id) === String(m.categoryId) && dest.name === m.category &&
      m.scene === scene && m.accessScope === scope && (e.action !== 'duplicate' || recycled)
    if (m.accessScope === 'private') {
      check(archived && m.storageKey.startsWith('private/resources/admin-library/') &&
        m.url === '/api/resources/' + m.id + '/content', '私有原件的授权地址或存储区域不符')
      check(await resolveResourcePath({ storageKey: e.oldKey }, { allowMissing: true }) === null, '旧公开原件仍存在')
    } else {
      check(e.oldKey.startsWith('public/') && m.url === e.oldUrl && m.storageKey === e.oldKey, '旧地址或存储位置变化')
    }
    check(recycled || (m.deletedAt?.toISOString() || null) === e.deletedAt, '回收站状态变化')
    await checkUsage(m, e.action, codes)
    if (archived) continue
    check(m.category === e.from && String(m.categoryId) === e.fromId && byId.get(e.fromId)?.system &&
      byId.get(e.fromId)?.name === e.from && m.scene === e.oldScene && m.accessScope === 'public', '文件已被其他操作移动')
    queue.push({ m, folder, dest, scope, scene, action: e.action })
  }
  return { queue, missing, lookup, retired }
}

function summary(result) {
  const counts = {}
  for (const item of result.queue) {
    const label = item.folder || { avatar: '用户头像', body: '文章正文来源', snapshot: '快照文档来源', duplicate: '重复文档回收' }[item.action]
    counts[label] = (counts[label] || 0) + 1
  }
  return { files: result.queue.length, counts, create: [...result.missing], retire: Boolean(result.retired) }
}

// 写入仅在暂停业务后执行，逐项保留反向操作。复核失败也先恢复本次改动，避免覆盖无关集合。
async function execute(plan, result) {
  const undo = []
  const { queue, missing, lookup, retired } = result
  try {
    for (const folder of missing) {
      const parts = folder.split('/')
      const name = parts.pop()
      const parentId = parts.length ? lookup.get(parts.join('/'))._id : null
      const description = folder === archive.private ? '本次归档的文件仅超级管理员可读。此目录不改变新上传文件的公开范围。' : ''
      const created = await MediaCategory.create({ name, parentId, owner: plan.owner, description })
      lookup.set(folder, created)
      undo.push(async () => {
        check(!await Media.exists({ categoryId: created._id }) && !await MediaCategory.exists({ parentId: created._id }), '新分类仍被使用')
        await MediaCategory.deleteOne({ _id: created._id, owner: plan.owner })
      })
    }
    for (const { m, folder, dest, scope, scene, action } of queue) {
      const before = m.toObject()
      if (action === 'duplicate') {
        // 走业务删除保护，保留原件和恢复能力，不冒用上传人作为操作人。
        undo.push(() => Media.collection.replaceOne({ _id: m._id, deletionReason: reason }, before))
        await deleteMedia(m._id, null, reason)
        continue
      }
      const to = folder ? lookup.get(folder) : dest
      const fields = { categoryId: to._id, category: to.name, scene }
      if (scope === 'private') {
        const move = await planResourceRelocation(m, scope)
        await move.move()
        undo.push(move.undo)
        Object.assign(fields, move.fields, { accessScope: scope, url: '/api/resources/' + m.id + '/content' })
      }
      const prior = Object.fromEntries(Object.keys(fields).map(k => [k, before[k]]))
      undo.push(() => Media.updateOne({ _id: m._id, ...fields }, { $set: prior }, { timestamps: false }))
      const updated = await Media.updateOne({
        _id: m._id, uploader: m.uploader, categoryId: m.categoryId, accessScope: 'public',
        scene: m.scene, storageKey: m.storageKey, deletedAt: m.deletedAt, updatedAt: m.updatedAt
      }, { $set: fields }, { timestamps: false })
      check(updated.matchedCount === 1, '记录已变化，停止归档')
    }
    if (retired) {
      check(!await Media.exists({ $or: [{ categoryId: retired._id }, { category: retired.name }] }), '仍有文件留在旧分类')
      undo.push(() => MediaCategory.collection.updateOne({ _id: retired._id }, { $setOnInsert: retired }, { upsert: true }))
      const removed = await MediaCategory.deleteOne({ _id: retired._id, system: true, owner: null, name: '默认素材' })
      check(removed.deletedCount === 1, '旧分类状态异常')
    }
    const verified = summary(await inspect(plan))
    check(!verified.files && !verified.create.length && !verified.retire, '写后复核未通过')
    console.log(JSON.stringify({ verified }))
  } catch (error) {
    let failed = 0
    for (const task of undo.reverse()) {
      try { await task() } catch { failed++ }
    }
    if (failed) throw new Error('部分撤销失败，请用专项备份核对原件和分类')
    throw error
  }
}

async function main() {
  const option = key => process.argv.find(v => v.startsWith('--' + key + '='))?.split('=').slice(1).join('=')
  const apply = process.argv.includes('--apply')
  const filename = option('plan')
  check(filename && path.isAbsolute(filename), '需指定已复核的服务器清单 --plan=绝对路径')
  const raw = await fs.readFile(filename)
  const digest = createHash('sha256').update(raw).digest('hex')
  const plan = JSON.parse(raw)
  await mongoose.connect(env.mongodbUri, { autoIndex: false, autoCreate: false, maxPoolSize: 3 })
  try {
    const result = await inspect(plan)
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', digest, ...summary(result) }))
    if (apply) {
      check(option('approval') === digest, '请核实预演清单摘要')
      await checkBackup(option('backup-dir'))
      await execute(plan, result)
    }
  } finally {
    await mongoose.disconnect()
  }
}

if (process.argv[1] === '-' || path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
