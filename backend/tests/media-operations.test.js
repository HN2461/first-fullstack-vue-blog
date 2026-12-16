import fs from 'node:fs/promises'
import mongoose from 'mongoose'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Media } from '#modules/media/models/Media.js'
import { MediaCategory } from '#modules/media/models/MediaCategory.js'
import { MediaReference } from '#modules/media/models/MediaReference.js'
import { User } from '#modules/user/models/User.js'
import {
  batchPermanentDeleteMedia, deleteMedia, emptyMediaTrash, getMediaStatistics, listMedia,
  moveMediaCategories, moveMediaCategory, permanentDeleteMedia, restoreMedia
} from '#modules/media/services/media.service.js'
import {
  createMediaCategory, deleteMediaCategory, ensureUserVaultCategory, listMediaCategories,
  resolveManualMediaCategory, updateMediaCategory
} from '#modules/media/services/mediaCategory.service.js'
import { createResource } from '#modules/media/services/resourceFile.service.js'
import { resolveResourcePath } from '#modules/media/services/resourceStorage.service.js'
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

describe('媒体归档、引用筛选与回收站状态', () => {
  let owner, folder
  beforeAll(connectTestDatabase)
  afterAll(disconnectTestDatabase)
  beforeEach(async () => {
    await clearTestDatabase()
    const user = await User.create({ username: '整理素材', email: 'media-files@example.com', passwordHash: 'hash' })
    owner = { _id: user._id, mediaVaultUnlocked: true }
    folder = await createMediaCategory({ name: '项目甲' }, owner)
  })
  afterEach(() => vi.restoreAllMocks())

  const createFile = (name, category = folder) => createResource({
    buffer: Buffer.from(name), originalname: name, size: Buffer.byteLength(name), mimetype: 'text/plain'
  }, owner, { scene: 'admin-library', retained: true, categoryId: category.id })

  it('过时的单条和批量彻底删除都保留已恢复原件，清空仅影响仍在回收站的文件', async () => {
    const first = await createFile('first.txt')
    const second = await createFile('second.txt')
    await deleteMedia(first.id, owner)
    await deleteMedia(second.id, owner)
    await restoreMedia(second.id, owner)
    await expect(permanentDeleteMedia(second.id, owner)).rejects.toMatchObject({ code: 'MEDIA_NOT_IN_TRASH' })
    await expect(batchPermanentDeleteMedia([first.id, second.id], owner)).rejects.toMatchObject({ code: 'MEDIA_BATCH_CHANGED' })
    expect(await fs.readFile(first.storagePath, 'utf8')).toBe('first.txt')
    expect(await emptyMediaTrash(owner)).toEqual({ deletedCount: 1, removedFileCount: 1 })
    expect(await fs.readFile(second.storagePath, 'utf8')).toBe('second.txt')
    expect((await Media.findById(second.id)).deletedAt).toBeNull()
  })

  it('删除嵌套未分类时，正常文件和回收站记录都指向顶层未分类', async () => {
    const child = await createMediaCategory({ name: '未分类', parentId: folder.id }, owner)
    const active = await createFile('a.txt', child)
    const trash = await createFile('b.txt', child)
    await deleteMedia(trash.id, owner)
    await deleteMediaCategory(child.id, owner)
    const inbox = await resolveManualMediaCategory('', owner)
    expect(inbox.parentId).toBeNull()
    expect(inbox.id).not.toBe(child.id)
    expect(await Media.countDocuments({ categoryId: inbox._id })).toBe(2)
    expect((await restoreMedia(trash.id, owner)).categoryId).toBe(inbox.id)
    expect(await fs.readFile(active.storagePath, 'utf8')).toBe('a.txt')
    await expect(deleteMediaCategory(inbox.id, owner)).rejects.toMatchObject({ code: 'MEDIA_DEFAULT_CATEGORY_NOT_EMPTY' })
  })

  it('重命名产生同名目录前保留原归属，已歧义的无编号库存单独查询且删除时不搬走', async () => {
    const root = await createMediaCategory({ name: '截图' }, owner)
    const nested = await createMediaCategory({ name: '照片', parentId: folder.id }, owner)
    const legacy = await createFile('old.txt', root)
    const nestedFile = await createFile('nested.txt', nested)
    await Media.updateOne({ _id: legacy.id }, { categoryId: null })
    await updateMediaCategory(nested.id, { name: '截图' }, owner)
    expect(String((await Media.findById(legacy.id)).categoryId)).toBe(root.id)
    const unbound = await createFile('unbound.txt', root)
    await Media.updateOne({ _id: unbound.id }, { categoryId: null })
    const categories = await listMediaCategories(owner)
    const virtual = categories.find((item) => item.virtual && item.name === '截图')
    expect(virtual.count).toBe(1)
    const query = { actor: owner, category: virtual.name, categoryOwner: virtual.owner, legacyOnly: 'true' }
    expect((await listMedia(query)).items.map((item) => item.id)).toEqual([unbound.id])
    await deleteMediaCategory(nested.id, owner)
    expect((await Media.findById(nestedFile.id)).category).toBe('未分类')
    expect((await Media.findById(unbound.id)).categoryId).toBeNull()
    expect((await Media.findById(unbound.id)).category).toBe('截图')
  })

  it('批量移入密码箱前核对全批的引用和原件，任一项不符合时其他文件不动', async () => {
    const first = await createFile('first.txt')
    const second = await createFile('second.txt')
    const vault = await ensureUserVaultCategory(owner)
    const move = () => moveMediaCategories([first.id, second.id], vault.name, owner, vault.id)
    const ref = await MediaReference.create({ mediaId: second.id, targetType: 'article', targetId: 'article-a', field: 'cover' })
    await expect(move()).rejects.toMatchObject({ code: 'MEDIA_REFERENCED', message: expect.stringContaining('second.txt') })
    await ref.deleteOne()
    await fs.unlink(second.storagePath)
    await expect(move()).rejects.toMatchObject({ code: 'RESOURCE_FILE_MISSING' })
    expect(await Media.countDocuments({ categoryId: folder.id, accessScope: 'public' })).toBe(2)
    expect(await fs.readFile(first.storagePath, 'utf8')).toBe('first.txt')
  })

  it('后续文件提交失败时撤回此前的记录和原件，重试后能双向迁移且内容不变', async () => {
    const files = [await createFile('a.txt'), await createFile('b.txt')]
    const vault = await ensureUserVaultCategory(owner)
    const move = () => moveMediaCategories(files.map((file) => file.id), vault.name, owner, vault.id)
    const rename = fs.rename
    const failedRename = vi.spyOn(fs, 'rename').mockImplementationOnce(rename).mockRejectedValueOnce(new Error('模拟磁盘移动失败'))
    await expect(move()).rejects.toMatchObject({ code: 'MEDIA_MOVE_REVERTED' })
    failedRename.mockRestore()
    for (const file of files) expect(await fs.readFile(file.storagePath, 'utf8')).toBe(file.originalName)
    const save = Media.prototype.save
    let calls = 0
    const spy = vi.spyOn(Media.prototype, 'save').mockImplementation(async function (...args) {
      const result = await save.apply(this, args)
      if (++calls === 2) throw new Error('模拟第二个文件写入后确认失败')
      return result
    })
    await expect(move()).rejects.toMatchObject({ code: 'MEDIA_MOVE_REVERTED' })
    spy.mockRestore()
    for (const file of files) {
      const restored = await Media.findById(file.id)
      expect(restored.storageKey).toBe(file.storageKey)
      expect(restored.url).toBe(file.url)
      expect(String(restored.categoryId)).toBe(folder.id)
      expect(await fs.readFile(await resolveResourcePath(restored), 'utf8')).toBe(file.originalName)
    }
    expect((await move()).changedCount).toBe(2)
    expect(await Media.countDocuments({ categoryId: vault.id, accessScope: 'vault' })).toBe(2)
    await expect(moveMediaCategories(files.map((file) => file.id), folder.name, owner, folder.id, [files[0].id]))
      .rejects.toMatchObject({ code: 'MEDIA_VAULT_CONFIRM_REQUIRED' })
    expect(await Media.countDocuments({ categoryId: vault.id, accessScope: 'vault' })).toBe(2)
    const moved = await moveMediaCategory(files[0].id, folder.name, owner, folder.id, [files[0].id])
    expect(moved.accessScope).toBe('public')
    expect(await fs.readFile(await resolveResourcePath(await Media.findById(files[0].id)), 'utf8')).toBe('a.txt')
  })

  it('600 个候选项分批核对长地址、历史头像及结构化引用，先筛选再统计和分页', async () => {
    const files = Array.from({ length: 600 }, (_, index) => {
      const _id = new mongoose.Types.ObjectId()
      const filename = '测试资料'.repeat(5) + index + '.jpg'
      return {
        _id, filename, originalName: filename, kind: 'image', mimeType: 'image/jpeg', size: 1024,
        url: '/api/resources/' + _id + '/content', storageKey: 'public/resources/admin-library/2026/12/' + filename,
        storagePath: 'fixture/' + filename, uploader: owner._id, categoryId: folder.id, category: folder.name,
        fileClass: 'image', createdAt: new Date(1700000000000 + index)
      }
    })
    await Media.insertMany(files)
    await User.updateOne({ _id: owner._id }, { avatar: 'https://example.com' + files[0].url + '?v=1' })
    await MediaReference.create({ mediaId: files[599]._id, targetId: 'sample', field: 'cover', targetType: 'article' })
    const options = { actor: owner, usageStatus: 'referenced', page: 2, pageSize: 1 }
    const page = await listMedia(options)
    expect(page.total).toBe(2)
    expect(page.items.map((item) => item.id)).toEqual([String(files[0]._id)])
    expect(page.statistics.byFileClass.image).toBe(2)
    const other = await listMedia({ ...options, usageStatus: 'unreferenced', page: 6, pageSize: 100 })
    expect(other.total).toBe(598)
    expect(other.items).toHaveLength(98)
    expect(other.items.at(-1).id).toBe(String(files[1]._id))
    expect((await getMediaStatistics(options)).byFileClass.image).toBe(2)
  })
})
