import { effectScope, nextTick, reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MediaPage from './index.vue'
vi.mock('./usePersonalMedia', () => ({ usePersonalMedia: () => ({
  quick: ref(), tag: ref(), used: vi.fn(), reload: vi.fn()
}) }))
vi.mock('./MediaPersonalTools.vue', () => ({ default: {} }))
vi.mock('./MediaDerivative.vue', () => ({ default: {} }))
vi.mock('./MediaBatchRename.vue', () => ({ default: {} }))

// 直接执行页面 setup 和请求链路；不启动浏览器、不创建 DOM，子组件在这里不渲染。
const fixture = vi.hoisted(() => ({ mounted: [], unmounted: [], route: null, auth: null, upload: null, api: {}, router: null, actions: null }))
vi.mock('vue', async (actual) => ({
  ...await actual(),
  useSSRContext: () => ({ modules: new Set() }),
  provide: vi.fn(),
  onMounted: (callback) => fixture.mounted.push(callback),
  onUnmounted: (callback) => fixture.unmounted.push(callback)
}))
vi.mock('vue-router', () => ({ useRoute: () => fixture.route, useRouter: () => fixture.router }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => fixture.auth }))
vi.mock('@/stores/mediaUpload', () => ({ useMediaUploadStore: () => fixture.upload }))
vi.mock('ant-design-vue', () => ({ message: { error: vi.fn(), info: vi.fn(), warning: vi.fn(), success: vi.fn() } }))
vi.mock('@/composables/useAdminUi', () => ({ useAdminActions: () => fixture.actions }))
vi.mock('./useMediaConfirm', () => ({ useMediaConfirm: () => ({ confirmAction: fixture.actions.confirmAction, cancelConfirmations: vi.fn() }) }))
vi.mock('./useMediaDownloads', () => ({ useMediaDownloads: () => ({ downloadModalVisible: ref(false), downloadSubmitting: ref(false), downloadSingleMedia: vi.fn(), openBatchDownload: vi.fn(), submitBatchDownload: vi.fn() }) }))
vi.mock('@/services/admin', () => {
  const names = ['createAdminMediaCategory', 'deleteAdminMedia', 'deleteAdminMediaCategory', 'getAdminMediaStatistics', 'getAdminMediaStorageUsage', 'getAdminMediaDeleteRisk', 'getAdminMediaUploadRules', 'listAdminMedia', 'listAdminMediaCategories', 'batchDeleteAdminMedia', 'batchMoveAdminMediaCategory', 'moveAdminMediaCategory', 'renameAdminMedia', 'updateAdminMediaCategory', 'updateAdminSettings', 'getAdminMediaVaultStatus', 'lockAdminMediaVault', 'setupAdminMediaVault', 'unlockAdminMediaVault']
  fixture.api = Object.fromEntries(names.map((name) => [name, vi.fn()]))
  return fixture.api
})
vi.mock('@/components/BlogTable.vue', () => ({ default: {} }))
vi.mock('./MediaBatchActions.vue', () => ({ default: {} }))
vi.mock('./MediaDownloadModal.vue', () => ({ default: {} }))
vi.mock('./MediaHeaderActions.vue', () => ({ default: {} }))
vi.mock('./MediaRowActions.vue', () => ({ default: {} }))
vi.mock('./MediaTrashModal.vue', () => ({ default: {} }))
vi.mock('./MediaRenameModal.vue', () => ({ default: {} }))
vi.mock('./MediaCategoryMoveModal.vue', () => ({ default: {} }))
vi.mock('./MediaPreviewModal.vue', () => ({ default: {} }))
vi.mock('./MediaReferenceModal.vue', () => ({ default: {} }))
vi.mock('./MediaInventoryModal.vue', () => ({ default: {} }))
vi.mock('./MediaUploadSettingsModal.vue', () => ({ default: {} }))
vi.mock('./MediaGuideModal.vue', () => ({ default: {} }))
vi.mock('./MediaThumbnailCacheModal.vue', () => ({ default: {} }))
vi.mock('./MediaShareCreateModal.vue', () => ({ default: {} }))
vi.mock('./MediaFolderBrowser.vue', () => ({ default: {} }))
vi.mock('./MediaViewSwitcher.vue', () => ({ default: {} }))

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
let scope, page
const mine = { id: '111111111111111111111111', name: '部署', owner: 'admin' }
const vault = { id: '222222222222222222222222', name: '密码箱', owner: 'admin', accessMode: 'vault', builtinKey: 'vault' }
beforeEach(() => {
  vi.clearAllMocks()
  fixture.mounted = []
  fixture.unmounted = []
  fixture.route = reactive({ query: {}, fullPath: '/console/manage/media' })
  fixture.router = { replace: vi.fn().mockResolvedValue(undefined), push: vi.fn().mockResolvedValue(undefined) }
  fixture.auth = { user: { id: 'admin' }, isSuperAdmin: true, canAccessPath: () => true }
  fixture.actions = { runAction: async (action, options = {}) => {
    const value = await action()
    await options.onSuccess?.(value)
    return value
  }, confirmAction: vi.fn().mockResolvedValue(undefined) }
  fixture.upload = reactive({ completedVersion: 0, ownerId: 'admin', open: vi.fn() })
  fixture.api.listAdminMedia.mockResolvedValue({ items: [], total: 0 })
  fixture.api.getAdminMediaStatistics.mockResolvedValue({ vaultRecordsPresent: false, byFileClass: {} })
  fixture.api.listAdminMediaCategories.mockResolvedValue([mine, vault])
  vi.stubGlobal('window', { setInterval, clearInterval })
  scope = effectScope()
  page = scope.run(() => MediaPage.setup({}, { expose: vi.fn() }))
  page.categories.value = [mine, vault]
  page.folderCategories.value = [mine, vault]
})
afterEach(() => {
  for (const callback of fixture.unmounted) callback()
  scope.stop()
  vi.unstubAllGlobals()
})

describe('初代媒体页面实际操作链路', () => {
  it('锁定后迟到的删除风险结果不能再次弹出文件名和确认操作', async () => {
    const pending = deferred()
    fixture.api.getAdminMediaDeleteRisk.mockReturnValueOnce(pending.promise)
    const action = page.confirmMediaDelete(['secret'], { title: '删除' })
    page.applyVaultStatus({ configured: true, unlocked: false })
    pending.resolve({ items: [{ media: { id: 'secret' } }], referencedCount: 0 })
    await action
    expect(fixture.actions.confirmAction).not.toHaveBeenCalled()
  })
  it('文件夹末页删除后自动回到最后一个有效分页', async () => {
    page.activeFolderId.value = mine.id
    page.folderPage.value = 2
    fixture.api.listAdminMedia.mockResolvedValueOnce({ items: [], total: 20 })
      .mockResolvedValueOnce({ items: [{ id: 'remaining' }], total: 20 })
    await page.loadFolderItems()
    expect(page.folderPage.value).toBe(1)
    expect(page.folderItems.value).toEqual([{ id: 'remaining' }])
    expect(fixture.api.listAdminMedia).toHaveBeenCalledTimes(2)
  })

  it('结束密码箱验证立即隐藏文件，即使锁定接口尚未响应', async () => {
    page.applyVaultStatus({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    page.previewVisible.value = true
    const pending = deferred()
    fixture.api.lockAdminMediaVault.mockReturnValueOnce(pending.promise)
    const action = page.lockVault()
    expect(page.vaultStatus.value.unlocked).toBe(false)
    expect(page.previewVisible.value).toBe(false)
    pending.resolve({ configured: true, unlocked: false })
    await action
  })

  it('列表翻页或筛选开始即清除旧选择，视图切换也不保留隐藏选择', async () => {
    page.viewMode.value = 'list'
    page.selectedMediaKeys.value = ['previous']
    page.selectedMediaRecords.value = [{ id: 'previous' }]
    const loading = page.loadMedia({ page: 2 })
    expect(page.selectedMediaKeys.value).toEqual([])
    expect(page.selectedMediaRecords.value).toEqual([])
    await loading
    page.folderSelectedKeys.value = ['old-folder']
    page.folderSelectedRecords.value = [{ id: 'old-folder' }]
    page.changeViewMode('list')
    expect(page.folderSelectedKeys.value).toEqual([])
    expect(page.folderSelectedRecords.value).toEqual([])
  })

  it('普通媒体管理员读取独立上传规则，不能打开系统设置', async () => {
    fixture.auth.isSuperAdmin = false
    fixture.api.getAdminMediaUploadRules.mockResolvedValueOnce({ maxFiles: 8, maxFileSizeMB: 100, allowedExtensions: ['.txt'] })
    await page.loadUploadRules()
    expect(page.uploadRules.value).toEqual({ maxFiles: 8, maxFileSizeMB: 100, allowedExtensions: ['.txt'] })
    expect(fixture.api.updateAdminSettings).not.toHaveBeenCalled()
  })

  it('密码箱锁定前的完整列表响应不能恢复敏感数据', async () => {
    page.viewMode.value = 'list'
    page.applyVaultStatus({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    const pending = deferred()
    fixture.api.listAdminMedia.mockReturnValueOnce(pending.promise)
    const old = page.loadMedia({ page: 1 })
    page.applyVaultStatus({ configured: true, unlocked: false })
    pending.resolve({ items: [{ id: 'secret', originalName: '秘密文件', accessScope: 'vault' }], total: 1 })
    await expect(old).resolves.toEqual({ items: [], total: 0 })
  })

  it('超级管理员的列表分类与文件夹使用相同的全部归属范围', async () => {
    await page.loadCategories()
    expect(fixture.api.listAdminMediaCategories).toHaveBeenLastCalledWith({ scope: 'all' })
    fixture.auth.isSuperAdmin = false
    await page.loadCategories()
    expect(fixture.api.listAdminMediaCategories).toHaveBeenLastCalledWith({ scope: undefined })
  })

  it('切到列表后写入明确列表地址，地址同步不会再跳回目录', () => {
    page.changeViewMode('list')
    expect(fixture.router.replace.mock.lastCall[0].query.view).toBe('list')
  })

  it('进入和返回文件夹不会请求全库文件，迟到结果不能覆盖目录', async () => {
    const pending = deferred()
    fixture.api.listAdminMedia.mockReturnValueOnce(pending.promise)
    page.enterVaultFolder(mine)
    expect(fixture.api.listAdminMedia).toHaveBeenCalledTimes(1)
    page.backToFolderRoot()
    pending.resolve({ items: [{ id: 'old-file' }], total: 1 })
    await nextTick()
    await nextTick()
    expect(page.folderItems.value).toEqual([])
    expect(page.folderTotal.value).toBe(0)
    expect(fixture.api.listAdminMedia).toHaveBeenCalledTimes(1)
  })

  it('过期状态不能重新显示密码箱，锁定时立即清除预览和选中文件', () => {
    page.applyVaultStatus({ configured: true, unlocked: true, expiresAt: new Date(Date.now() - 1000).toISOString() })
    expect(page.vaultStatus.value.unlocked).toBe(false)
    page.applyVaultStatus({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    page.previewVisible.value = true
    page.previewRecord.value = { id: 'secret' }
    page.folderSelectedRecords.value = [{ id: 'secret' }]
    page.applyVaultStatus({ configured: true, unlocked: false })
    expect(page.previewVisible.value).toBe(false)
    expect(page.previewRecord.value).toBeNull()
    expect(page.folderSelectedRecords.value).toEqual([])
  })

  it('系统分类禁止资源页上传，个人分类上传只使用本人普通分类', async () => {
    const system = { id: '333333333333333333333333', name: '用户头像', system: true }
    page.folderCategories.value = [mine, vault, system]
    page.activeFolderId.value = system.id
    await page.openUploadModal(system)
    expect(fixture.upload.open).not.toHaveBeenCalled()
    page.activeFolderId.value = mine.id
    await page.openUploadModal(mine)
    expect(fixture.upload.open).toHaveBeenCalledWith(expect.objectContaining({ categoryId: mine.id, categoryOptions: [{ value: mine.id, name: mine.name, label: mine.name }] }))
  })

  it('文件夹和列表的顶部上传使用当前位置，根目录仅默认到本人的顶层未分类', async () => {
    const child = { id: '3'.repeat(24), name: '未分类', parentId: mine.id, owner: 'admin' }
    const inbox = { id: '4'.repeat(24), name: '未分类', parentId: null, owner: 'admin' }
    page.categories.value = [mine, child, vault, inbox]
    page.folderCategories.value = page.categories.value
    page.activeFolderId.value = child.id
    await page.openUploadModal()
    expect(fixture.upload.open.mock.lastCall[0].categoryId).toBe(child.id)
    page.backToFolderRoot()
    await page.openUploadModal()
    expect(fixture.upload.open.mock.lastCall[0].categoryId).toBe(inbox.id)
    page.viewMode.value = 'list'
    page.filterCategory.value = child.id
    await page.openUploadModal()
    expect(fixture.upload.open.mock.lastCall[0].categoryId).toBe(child.id)
    expect(fixture.upload.open.mock.lastCall[0].categoryOptions).toContainEqual({
      value: child.id, name: child.name, label: '部署 / 未分类'
    })
  })

  it('目标分类失效时不改投第一个可用分类', async () => {
    await page.openUploadModal({ id: '3'.repeat(24), name: '失效目录', owner: 'admin' })
    expect(fixture.upload.open).not.toHaveBeenCalled()
    expect(fixture.api.createAdminMediaCategory).not.toHaveBeenCalled()
  })

  it('根目录首次上传只创建一个顶层未分类，随后切换目录不会被迟到的弹窗打断', async () => {
    const pending = deferred()
    const inbox = { id: '4'.repeat(24), name: '未分类', parentId: null, owner: 'admin' }
    fixture.api.createAdminMediaCategory.mockReturnValueOnce(pending.promise)
    fixture.api.listAdminMediaCategories.mockResolvedValue([mine, vault, inbox])
    const opening = page.openUploadModal()
    await page.openUploadModal()
    expect(fixture.api.createAdminMediaCategory).toHaveBeenCalledTimes(1)
    expect(fixture.api.createAdminMediaCategory).toHaveBeenCalledWith(expect.objectContaining({ name: '未分类', parentId: null }))
    page.activeFolderId.value = mine.id
    pending.resolve(inbox)
    await opening
    expect(fixture.upload.open).not.toHaveBeenCalled()
    page.backToFolderRoot()
    await page.openUploadModal()
    expect(fixture.upload.open.mock.lastCall[0].categoryId).toBe(inbox.id)
  })

  it('密码箱上传只展示已验证的本人密码箱，返回普通目录后恢复普通分类选项', async () => {
    page.applyVaultStatus({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    page.activeFolderId.value = vault.id
    await page.openUploadModal()
    expect(fixture.upload.open.mock.lastCall[0]).toMatchObject({
      categoryId: vault.id, categoryOptions: [{ value: vault.id, label: vault.name }]
    })
    page.activeFolderId.value = mine.id
    await page.openUploadModal(mine)
    expect(fixture.upload.open.mock.lastCall[0]).toMatchObject({
      categoryId: mine.id, categoryOptions: [{ value: mine.id, label: mine.name }]
    })
  })

  it('密码箱之后显示内置入口，内置树可嵌套但不显示上传或写操作', async () => {
    const { default: FolderBrowser } = await vi.importActual('./MediaFolderBrowser.vue')
    const preset = { id: 'builtin', origin: 'builtin', name: '内置资源', system: true }
    const weather = { ...preset, id: 'builtin:weather', name: '天气风景', parentId: 'builtin' }
    const ordinary = { id: 'normal', name: '天气背景图片', system: true }
    const props = reactive({ categories: [ordinary, preset, mine, weather, vault], keyword: '', activeFolderId: 'builtin', currentUserId: 'admin' })
    const browser = scope.run(() => FolderBrowser.setup(props, { expose: vi.fn(), emit: vi.fn() }))
    expect(browser.visibleSystemFolders.value.map(row => row.id)).toEqual([vault.id, 'builtin', 'normal'])
    expect(browser.visibleChildFolders.value[0].id).toBe(weather.id)
    expect(browser.canUploadCurrentFolder.value).toBe(false)
    expect(browser.canManageCurrentFolder.value).toBe(false)
    page.categories.value = props.categories
    page.folderCategories.value = props.categories
    page.activeFolderId.value = weather.id
    await page.loadFolderItems()
    expect(fixture.api.listAdminMedia.mock.lastCall[0]).toMatchObject({ categoryId: weather.id, builtinMode: 'builtin' })
    page.changeViewMode('list')
    expect(page.tableParams.value).toMatchObject({ categoryId: weather.id, builtinMode: 'builtin' })
    expect(page.mediaRowSelection.value.getCheckboxProps(preset).disabled).toBe(true)
    expect(page.canUploadCurrentFolder.value).toBe(false)
  })

  it('根目录关键字搜索包含内置文件，普通列表不自动混入内置资源', async () => {
    await page.handleFolderSearch('春节')
    expect(fixture.api.listAdminMedia.mock.lastCall[0]).toMatchObject({ keyword: '春节', builtinMode: 'combined', workspace: 'folders' })
    expect(page.tableParams.value.builtinMode).toBeUndefined()
    page.keyword.value = '杭州'
    expect(page.tableParams.value.builtinMode).toBe('combined')
  })

  it('密码箱只在系统资源分组置顶，其他文件夹保留原有次序和搜索筛选', async () => {
    const { default: FolderBrowser } = await vi.importActual('./MediaFolderBrowser.vue')
    const avatar = { id: 'avatar', name: '用户头像', system: true }
    const article = { id: 'article', name: '文章资源', system: true }
    const props = reactive({ categories: [avatar, mine, article, vault], keyword: '' })
    const browser = scope.run(() => FolderBrowser.setup(props, { expose: vi.fn(), emit: vi.fn() }))
    expect(browser.visibleSystemFolders.value).toEqual([vault, avatar, article])
    expect(browser.visibleCustomFolders.value.map((item) => item.id)).toEqual([mine.id])
    expect(props.categories).toEqual([avatar, mine, article, vault])
    props.keyword = '文章'
    expect(browser.visibleSystemFolders.value).toEqual([article])
  })

  it('从当前文件夹打开文件夹管理时保留新建子文件夹的父级上下文', () => {
    const child = { id: '333333333333333333333333', name: '截图', owner: 'admin', parentId: mine.id, count: 2 }
    page.categories.value = [mine, child, vault]
    page.folderCategories.value = [mine, child, vault]

    page.openCategoryManager(child.id)

    expect(page.categoryModalVisible.value).toBe(true)
    expect(page.categoryInitialParentId.value).toBe(child.id)
  })

  it('从分类管理入口打开时显示目录树起始视图', () => {
    page.openCategoryManager()

    expect(page.categoryModalVisible.value).toBe(true)
    expect(page.categoryInitialParentId.value).toBe('')
  })

  it('从文件夹管理创建子目录后刷新分类并通知表单关闭', async () => {
    const child = { id: '333333333333333333333333', name: '截图', owner: 'admin', parentId: mine.id, count: 0 }
    fixture.api.createAdminMediaCategory.mockResolvedValueOnce(child)
    fixture.api.listAdminMediaCategories.mockResolvedValue([mine, child, vault])

    await page.saveCategoryFromModal({ name: child.name, parentId: mine.id })

    expect(fixture.api.createAdminMediaCategory).toHaveBeenCalledWith({ name: child.name, parentId: mine.id })
    expect(page.categoryModalVisible.value).toBe(false)
    expect(page.categories.value).toContainEqual(expect.objectContaining({ id: child.id, parentId: mine.id }))
  })

  it('原页面批量移动使用文件夹内当前选中记录，保留本人分类', () => {
    page.folderSelectedRecords.value = [{ uploader: { id: 'admin' } }]
    page.folderSelectedKeys.value = ['file']
    page.openFolderBatchCategoryMove()
    expect(page.categoryMoveOptions.value).toEqual([mine, vault])
    expect(page.categoryMoveIds.value).toEqual(['file'])
  })

  it('按引用状态筛选时直接复用列表统计，并保持当前页和类型条件', async () => {
    page.viewMode.value = 'list'
    const stats = { byFileClass: { image: 3, document: 2 }, vaultRecordsPresent: false }
    fixture.api.listAdminMedia.mockResolvedValueOnce({ items: [{ id: 'a' }], total: 3, statistics: stats })
    const result = await page.loadMedia({ usageStatus: 'referenced', fileClass: 'image', page: 2, pageSize: 1 })
    expect(result.items).toEqual([{ id: 'a' }])
    expect(page.mediaStats.value).toEqual(stats.byFileClass)
    expect(fixture.api.getAdminMediaStatistics).not.toHaveBeenCalled()
  })

  it('只有明确确认后才提交移出密码箱的文件编号，选择变化时撤销确认', async () => {
    const { default: MoveModal } = await vi.importActual('./MediaCategoryMoveModal.vue')
    const props = reactive({ open: true, selectedCount: 2, categories: [mine, vault], vaultIds: ['vault-file'] })
    const emit = vi.fn()
    const modal = scope.run(() => MoveModal.setup(props, { expose: vi.fn(), emit }))
    modal.targetCategory.value = mine.id
    await nextTick()
    modal.handleSubmit()
    expect(emit).not.toHaveBeenCalled()
    modal.confirmed.value = true
    modal.handleSubmit()
    expect(emit).toHaveBeenCalledWith('submit', { id: mine.id, name: mine.name, confirmedVaultIds: ['vault-file'] })
    props.vaultIds = ['another-file']
    await nextTick()
    expect(modal.confirmed.value).toBe(false)
    modal.targetCategory.value = 'missing'
    modal.handleSubmit()
    expect(emit).toHaveBeenCalledTimes(1)
  })
  it('迟到的解锁状态不能覆盖刚刚执行的锁定', async () => {
    const pending = deferred()
    fixture.api.getAdminMediaVaultStatus.mockReturnValueOnce(pending.promise)
    fixture.api.lockAdminMediaVault.mockResolvedValueOnce({ configured: true, unlocked: false })
    const old = page.syncVaultStatus()
    await page.lockVault()
    pending.resolve({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    await old
    expect(page.vaultStatus.value.unlocked).toBe(false)
  })

  it('等待密码箱状态期间进入普通文件夹，迟到响应不得把用户带回密码箱', async () => {
    const pending = deferred()
    fixture.api.getAdminMediaVaultStatus.mockReturnValueOnce(pending.promise)
    const old = page.openFolder(vault)
    await page.openFolder(mine)
    pending.resolve({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    await old
    expect(page.activeFolderId.value).toBe(mine.id)
    expect(page.vaultModalVisible.value).toBe(false)
  })

  it('密码箱锁定不应打断当前普通文件夹加载', async () => {
    const pending = deferred()
    page.applyVaultStatus({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    page.activeFolderId.value = mine.id
    fixture.api.listAdminMedia.mockReturnValueOnce(pending.promise)
    const current = page.loadFolderItems()
    page.applyVaultStatus({ configured: true, unlocked: false })
    pending.resolve({ items: [{ id: 'normal' }], total: 1 })
    await current
    expect(page.folderLoading.value).toBe(false)
    expect(page.folderItems.value).toEqual([{ id: 'normal' }])
  })

  it('并发列表翻页中迟到的失败不能清空已经成功的新页', async () => {
    const first = deferred(), second = deferred()
    page.viewMode.value = 'list'
    fixture.api.listAdminMedia.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const old = page.loadMedia({ page: 1 })
    const current = page.loadMedia({ page: 2 })
    second.resolve({ items: [{ id: 'page2' }], total: 21 })
    await current
    first.reject(new Error('旧页加载失败'))
    await expect(old).resolves.toEqual({ items: [{ id: 'page2' }], total: 21 })
  })

  it('混合选择需要确认，最终只传无引用的文件编号', async () => {
    fixture.api.getAdminMediaDeleteRisk.mockResolvedValueOnce({
      items: [
        { media: { id: 'used', originalName: 'used.jpg' }, referenceCount: 1, references: [{ typeLabel: '文章正文' }] },
        { media: { id: 'free' }, referenceCount: 0, references: [] }
      ],
      referencedCount: 1
    })
    const onOk = vi.fn()
    await page.confirmMediaDelete(['free', 'used'], { onOk })
    const options = fixture.actions.confirmAction.mock.lastCall[0]
    expect(options.content).toContain('used.jpg（文章正文）')
    expect(onOk).not.toHaveBeenCalled()
    options.onOk()
    expect(onOk).toHaveBeenCalledWith(['free'])
  })

  it('仍有引用或无法核对使用情况时，不打开删除确认继续执行', async () => {
    fixture.api.getAdminMediaDeleteRisk.mockResolvedValueOnce({ items: [{ media: { id: 'file' }, referenceCount: 1 }], referencedCount: 1 })
    await page.confirmMediaDelete(['file'], { title: '删除' })
    expect(fixture.actions.confirmAction).not.toHaveBeenCalled()
    fixture.api.getAdminMediaDeleteRisk.mockRejectedValueOnce(new Error('网络错误'))
    await page.confirmMediaDelete(['file'], { title: '删除' })
    expect(fixture.actions.confirmAction).not.toHaveBeenCalled()
  })

  it('上传完成后刷新当前文件夹和分类数量，重命名仍走原有保存接口', async () => {
    page.activeFolderId.value = mine.id
    fixture.api.listAdminMedia.mockResolvedValue({ items: [{ id: 'uploaded' }], total: 1 })
    await page.handleUploadCompleted()
    expect(page.folderItems.value).toEqual([{ id: 'uploaded' }])
    expect(fixture.api.listAdminMediaCategories).toHaveBeenCalled()
    page.renameRecord.value = { id: 'uploaded', originalName: 'old.txt' }
    page.renameModalVisible.value = true
    await page.submitRename('new.txt')
    expect(fixture.api.renameAdminMedia).toHaveBeenCalledWith('uploaded', { originalName: 'new.txt' })
    expect(page.renameModalVisible.value).toBe(false)
  })

  it('关闭解锁弹窗后，尚未完成的验证响应不能打开密码箱', async () => {
    const pending = deferred()
    fixture.api.unlockAdminMediaVault.mockReturnValueOnce(pending.promise)
    page.vaultModalMode.value = 'unlock'
    page.vaultTargetFolder.value = vault
    page.vaultPassword.value = 'not-a-real-password'
    page.vaultModalVisible.value = true
    const action = page.submitVaultAccess()
    page.closeVaultModal()
    pending.resolve({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    await action
    expect(page.vaultModalVisible.value).toBe(false)
    expect(page.vaultPassword.value).toBe('')
    expect(page.activeFolderId.value).toBe('')
    expect(page.vaultStatus.value.unlocked).toBe(false)
  })

  it('浏览器返回目录时也会取消尚在等待的密码箱状态请求', async () => {
    const pending = deferred()
    page.activeFolderId.value = mine.id
    fixture.api.getAdminMediaVaultStatus.mockReturnValueOnce(pending.promise)
    const old = page.openFolder(vault)
    fixture.route.query = { view: 'folders' }
    fixture.route.fullPath = '/console/manage/media?view=folders'
    await nextTick()
    pending.resolve({ configured: true, unlocked: true, expiresAt: new Date(Date.now() + 60000).toISOString() })
    await old
    expect(page.activeFolderId.value).toBe('')
    expect(page.vaultModalVisible.value).toBe(false)
  })

})
