import { effectScope, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminRoles from './index.vue'

const fixture = vi.hoisted(() => ({
  loadMenus: vi.fn(),
  mounted: []
}))

vi.mock('vue', async (actual) => ({
  ...await actual(),
  onMounted: (callback) => fixture.mounted.push(callback),
  useSSRContext: () => ({ modules: new Set() })
}))
vi.mock('@/components/BlogTable.vue', () => ({ default: {} }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isSuperAdmin: true }) }))
vi.mock('@/services/admin', () => ({
  listRbacRolePermissionMenus: fixture.loadMenus,
  listRbacRoles: vi.fn(),
  batchDeleteRbacRoles: vi.fn(),
  batchUpdateRbacRoleMenus: vi.fn(),
  createRbacRole: vi.fn(),
  deleteRbacRole: vi.fn(),
  updateRbacRole: vi.fn()
}))

const tree = [
  { id: 'knowledge', name: '知识库', children: [{ id: 'articles', name: '文章列表' }] },
  {
    id: 'manage',
    name: '管理后台',
    children: [
      { id: 'access', name: '权限管理', children: [{ id: 'roles', name: '角色管理', code: 'rbac.roles' }] }
    ]
  }
]

let scope
let page

beforeEach(async () => {
  fixture.mounted = []
  fixture.loadMenus.mockResolvedValue({ tree })
  scope = effectScope()
  page = scope.run(() => AdminRoles.setup({}, { expose: vi.fn() }))
  for (const callback of fixture.mounted) await callback()
})

afterEach(() => scope.stop())

describe('角色菜单权限树展开状态', () => {
  it('新增、编辑和批量调整打开时都默认折叠，已勾选的权限仍保留', () => {
    page.openCreate()
    expect(page.visiblePermissionExpandedKeys.value).toEqual([])
    page.expandAllPermissionMenus()
    expect(page.visiblePermissionExpandedKeys.value).toEqual(['knowledge', 'manage', 'access'])

    page.openEdit({ id: 'custom', menuIds: ['roles'] })
    expect(page.visiblePermissionExpandedKeys.value).toEqual([])
    expect(page.form.menuIds).toEqual(['roles'])
    page.setPermissionExpandedKeys(['manage'])

    page.selectedRoleIds.value = ['custom']
    page.openBatchPermission()
    expect(page.permissionVisible.value).toBe(true)
    expect(page.visiblePermissionExpandedKeys.value).toEqual([])
  })

  it('搜索打开命中的祖先路径，搜索期间收起和展开不会覆盖之前的分支', async () => {
    page.openCreate()
    page.setPermissionExpandedKeys(['knowledge'])
    page.permissionKeyword.value = 'RBAC.ROLES'
    await nextTick()

    expect(page.filteredPermissionTree.value.map((node) => node.id)).toEqual(['manage'])
    expect(page.visiblePermissionExpandedKeys.value).toEqual(['manage', 'access'])
    page.collapseAllPermissionMenus()
    expect(page.visiblePermissionExpandedKeys.value).toEqual([])
    page.expandAllPermissionMenus()
    expect(page.visiblePermissionExpandedKeys.value).toEqual(['manage', 'access'])

    page.permissionKeyword.value = ''
    expect(page.visiblePermissionExpandedKeys.value).toEqual(['knowledge'])
  })

  it('手工收起后刷新不会重新展开分支', async () => {
    page.openCreate()
    page.expandAllPermissionMenus()
    page.collapseAllPermissionMenus()
    await page.refreshRoles()

    expect(page.visiblePermissionExpandedKeys.value).toEqual([])
  })
})
