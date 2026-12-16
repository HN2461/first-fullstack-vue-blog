import { Media } from '../models/Media.js'
import { MediaCategory } from '../models/MediaCategory.js'
import { resourceError } from '../constants/resourceScenes.js'
import { isSystemMediaCategory } from '../constants/mediaCategories.js'
import { resolveManualMediaCategory, withCategoryMutationLock } from './mediaCategory.service.js'
import { withResourceLocks } from './resourceLock.service.js'
import { planResourceRelocation } from './resourceStorage.service.js'
import { invalidateMediaStorageUsageCache } from './mediaStorage.service.js'

async function prepareChange(media, category, actor, checkReferences) {
  const fields = { category: category.name, categoryId: category._id }
  const nextScope = category.accessMode === 'vault' ? 'vault' : (media.accessScope === 'private' ? 'private' : 'public')
  let relocation
  if (nextScope !== media.accessScope) {
    if (actor.mediaVaultUnlocked !== true) {
      throw resourceError(403, 'MEDIA_VAULT_UNLOCK_REQUIRED', '请先解锁密码箱后再迁移资源')
    }
    if (media.accessScope === 'private') {
      throw resourceError(409, 'MEDIA_PRIVATE_CATEGORY_CONFLICT', '私人业务文件不能迁移到密码箱')
    }
    // 文件被业务使用时不能改成密码箱，避免原来的公开内容与读取策略失配。
    try {
      await checkReferences(media)
      relocation = await planResourceRelocation(media, nextScope)
    } catch (error) {
      if (['MEDIA_REFERENCED', 'MEDIA_ACTIVE_SHARE_REFERENCE'].includes(error.code)) {
        throw resourceError(409, error.code, `「${media.originalName}」仍有使用位置或分享，无法改变访问范围，本批未迁移`)
      }
      if (error.code === 'RESOURCE_FILE_MISSING') {
        throw resourceError(409, error.code, `「${media.originalName}」原件不存在，本批未迁移`)
      }
      throw error
    }
    Object.assign(fields, relocation.fields, {
      accessScope: nextScope,
      url: nextScope === 'vault' ? `/api/admin/media-downloads/content/${media._id}` : `/api/resources/${media._id}/content`
    })
  }
  const before = Object.fromEntries(Object.keys(fields).map((key) => [key, media[key]]))
  return { media, fields, before, relocation }
}

async function executeChanges(changes) {
  const moved = []
  const attempted = []
  try {
    for (const change of changes) {
      if (!change.relocation) continue
      await change.relocation.move()
      moved.push(change)
    }
    for (const change of changes) {
      // 数据库可能已提交但未确认，因此发生异常的当前条目也必须纳入恢复范围。
      attempted.push(change)
      change.media.set(change.fields)
      await change.media.save()
    }
  } catch (cause) {
    const failures = []
    for (const { media, fields, before } of attempted.reverse()) {
      try {
        // 只撤销本次写入的分类及存储字段，保留并行编辑的文件名等业务字段。
        const filter = { _id: media._id, categoryId: fields.categoryId }
        if (fields.storageKey) filter.storageKey = fields.storageKey
        await Media.updateOne(filter, { $set: before })
      } catch {
        failures.push(String(media._id))
      }
    }
    for (const { media, relocation } of moved.reverse()) {
      try {
        await relocation.undo()
      } catch {
        failures.push(String(media._id))
      }
    }
    if (failures.length) {
      console.error('资源迁移未能完全恢复，请核对文件编号', [...new Set(failures)])
      throw resourceError(500, 'MEDIA_MOVE_RECOVERY_REQUIRED', '迁移中断，部分文件状态需要管理员核对，请勿重复迁移')
    }
    throw Object.assign(resourceError(409, 'MEDIA_MOVE_REVERTED', '迁移未完成，本批文件已恢复到原位置'), { cause })
  } finally {
    if (moved.length) invalidateMediaStorageUsageCache()
  }
}

/**
 * 在同一组锁内完成归属、系统分类、引用和原件检查，再统一提交迁移。
 * @param {object} options 包含文件编号、分类名和编号、账号、确认公开的密码箱文件编号、访问查询及引用核对函数。
 * @returns {Promise<{items:object[],summary:object}>} 文件描述和本批迁移统计。
 * @throws {Error} 预检失败时不移动任何原件，提交异常时逆序撤销，恢复失败会单独报告。
 */
export async function applyMediaCategoryMove({ ids, categoryName, categoryId, actor, confirmedVaultIds = [], accessQuery, checkReferences }) {
  const uniqueIds = [...new Set(ids.map((id) => String(id || '').trim().toLowerCase()).filter(Boolean))]
  if (!uniqueIds.length) throw resourceError(400, 'MEDIA_IDS_REQUIRED', '请选择要迁移的媒体文件')
  const owner = actor?._id || actor?.id || actor
  return withResourceLocks(uniqueIds, () => withCategoryMutationLock(owner, async () => {
    const files = await Media.find({ _id: { $in: uniqueIds }, deletedAt: null, ...accessQuery })
    if (files.length !== uniqueIds.length) {
      if (uniqueIds.length === 1) throw resourceError(404, 'MEDIA_NOT_FOUND', '媒体文件不存在')
      throw resourceError(404, 'MEDIA_BATCH_NOT_FOUND', '部分媒体文件不可用，未执行分类迁移，请刷新后重试')
    }
    // 反馈处理人可查看截图，调整分类时仍需返回原业务的专用提示。
    if (files.some((media) => media.feedback)) {
      throw resourceError(409, 'FEEDBACK_MEDIA_PROTECTED', '反馈截图由意见反馈模块维护，不能迁移分类')
    }
    // 预检整批资源，禁止先移动部分普通素材再因系统文件失败。
    const systemIds = new Set((await MediaCategory.distinct('_id', { system: true })).map(String))
    if (files.some((media) => isSystemMediaCategory(media.category) || systemIds.has(String(media.categoryId)))) {
      throw resourceError(403, 'MEDIA_SYSTEM_CATEGORY_READONLY', '选择中包含由所属业务维护的文件，未执行分类迁移')
    }
    if (files.some((media) => media.workJournalLog || (media.scene && media.scene !== 'admin-library'))) {
      throw resourceError(409, 'RESOURCE_BUSINESS_PROTECTED', '此文件由所属业务维护，不能调整业务分类或访问范围')
    }
    if (files.some((media) => String(media.uploader) !== String(owner))) {
      throw resourceError(403, 'MEDIA_CATEGORY_OWNER_FORBIDDEN', '不能手动调整其他用户资源的分类')
    }
    if (!categoryName && !categoryId) throw resourceError(400, 'MEDIA_CATEGORY_NAME_REQUIRED', '目标资源分类不能为空')
    const category = await resolveManualMediaCategory(categoryName, actor, categoryId)
    // 只接受本次已确认的文件编号，避免其他窗口刚移入密码箱的文件随旧选择被公开。
    const confirmed = new Set(confirmedVaultIds.map(String))
    if (category.accessMode !== 'vault' && files.some((media) => media.accessScope === 'vault' && !confirmed.has(media.id))) {
      throw resourceError(409, 'MEDIA_VAULT_CONFIRM_REQUIRED', '所选资源包含密码箱文件，请重新选择并确认移出后公开')
    }
    const changes = []
    for (const media of files) {
      const change = await prepareChange(media, category, actor, checkReferences)
      if (change.relocation || media.category !== category.name || String(media.categoryId) !== String(category._id)) {
        changes.push(change)
      }
    }
    await executeChanges(changes)
    return {
      items: files.map((media) => media.toSafeJSON()),
      summary: {
        movedCount: files.length, changedCount: changes.length,
        category: category.name, categoryId: String(category._id)
      }
    }
  }))
}
