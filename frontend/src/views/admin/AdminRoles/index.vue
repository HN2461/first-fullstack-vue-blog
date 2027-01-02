<template>
  <section class="rbac-page enterprise-page">
    <BlogTable
      ref="tableRef"
      class="role-table"
      :api-fn="loadRoleTable"
      :columns="columns"
      :params="filterParams"
      :auto-load="true"
      :page-size="10"
      :page-sizes="['10', '20', '50']"
      :show-column-setting="true"
      :height="'100%'"
      :row-selection="rowSelection"
    >
      <template #toolbar>
        <BatchActionBar :count="selectedRoleIds.length" @clear="clearSelection">
          <a-button size="small" :disabled="!authStore.isSuperAdmin" @click="openBatchPermission">
            <template #icon><SafetyOutlined /></template>
            批量调整菜单权限
          </a-button>
          <a-popconfirm title="确认批量删除选中角色？" ok-text="删除" cancel-text="取消" @confirm="removeSelectedRoles">
            <a-button size="small" danger :disabled="!authStore.isSuperAdmin">
              <template #icon><DeleteOutlined /></template>
              批量删除
            </a-button>
          </a-popconfirm>
        </BatchActionBar>
        <a-input-search
          v-model:value="searchKeyword"
          placeholder="搜索角色名称或编码..."
          style="width: 240px"
          allow-clear
          @search="handleSearch"
          @change="handleSearchChange"
        />
        <a-select v-model:value="filterStatus" placeholder="状态筛选" style="width: 128px" show-search option-filter-prop="label">
          <a-select-option value="all" label="全部状态">全部状态</a-select-option>
          <a-select-option value="active" label="启用">启用</a-select-option>
          <a-select-option value="disabled" label="禁用">禁用</a-select-option>
        </a-select>
        <a-select v-model:value="filterType" placeholder="类型筛选" style="width: 140px" show-search option-filter-prop="label">
          <a-select-option value="all" label="全部类型">全部类型</a-select-option>
          <a-select-option value="builtin" label="内置角色">内置角色</a-select-option>
          <a-select-option value="custom" label="自定义角色">自定义角色</a-select-option>
        </a-select>
        <a-tooltip title="刷新数据">
          <a-button aria-label="刷新角色数据" @click="refreshRoles">
            <template #icon><ReloadOutlined /></template>
          </a-button>
        </a-tooltip>
        <a-tooltip :title="authStore.isSuperAdmin ? '新增角色' : '仅超级管理员可新增角色'">
          <a-button type="primary" :disabled="!authStore.isSuperAdmin" @click="openCreate">
            <template #icon><PlusOutlined /></template>
            新增角色
          </a-button>
        </a-tooltip>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'name'">
          <div class="rbac-title-cell">
            <strong>{{ record.name }}</strong>
            <span v-if="record.remarkName">{{ record.remarkName }}</span>
            <small>{{ record.code }}</small>
          </div>
        </template>
        <template v-else-if="column.key === 'builtin'">
          <a-tag v-if="record.isSuperAdmin" color="red" :bordered="false">超级管理员</a-tag>
          <a-tag v-else-if="record.isBuiltin" color="blue" :bordered="false">内置角色</a-tag>
          <a-tag v-else :bordered="false">自定义</a-tag>
        </template>
        <template v-else-if="column.key === 'menus'">
          <span>{{ record.menuIds?.length || 0 }} 个菜单</span>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag :color="record.status === 'active' ? 'green' : 'red'" :bordered="false">
            {{ record.status === 'active' ? '启用' : '禁用' }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space size="small">
            <a-button size="small" type="link" :disabled="record.status !== 'active'" @click="preview = record">预览</a-button>
            <a-tooltip title="编辑角色">
              <a-button type="text" size="small" aria-label="编辑角色" :disabled="!authStore.isSuperAdmin || record.isSuperAdmin" @click="openEdit(record)">
                <template #icon><EditOutlined /></template>
              </a-button>
            </a-tooltip>
            <a-popconfirm
              title="确认删除该角色？"
              ok-text="删除"
              cancel-text="取消"
              :disabled="!canDeleteRole(record)"
              @confirm="removeRole(record)"
            >
            <a-tooltip :title="getDeleteTooltip(record)">
              <a-button type="text" size="small" danger aria-label="删除角色" :disabled="!canDeleteRole(record)">
                <template #icon><DeleteOutlined /></template>
              </a-button>
            </a-tooltip>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </BlogTable>
    <RolePreview v-if="preview" :role="preview" @close="preview = null" />

    <a-modal
      v-model:open="formVisible"
      :title="editingRole ? '编辑角色' : '新增角色'"
      ok-text="保存"
      cancel-text="取消"
      :width="760"
      :confirm-loading="saving"
      :destroy-on-close="true"
      :body-style="{ maxHeight: '64vh', overflowY: 'auto' }"
      @ok="submitRole"
    >
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical" class="rbac-form">
        <a-row :gutter="{ xs: 0, sm: 16 }">
          <a-col :xs="24" :sm="12">
            <a-form-item label="角色名称" name="name">
              <a-input v-model:value="form.name" placeholder="例如：内容运营" :maxlength="40" />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12">
            <a-form-item label="角色编码" name="code">
              <a-input
                v-model:value="form.code"
                placeholder="content-operator"
                :maxlength="60"
                :disabled="!!editingRole?.isBuiltin"
              />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="{ xs: 0, sm: 16 }">
          <a-col :xs="24" :sm="12">
            <a-form-item label="状态" name="status">
              <a-segmented
                v-model:value="form.status"
                :options="[
                  { label: '启用', value: 'active' },
                  { label: '禁用', value: 'disabled' }
                ]"
              />
            </a-form-item>
          </a-col>
          <a-col :xs="24" :sm="12">
            <a-form-item label="排序" name="sortOrder">
              <a-input-number v-model:value="form.sortOrder" :min="0" :max="9999" style="width: 100%" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="备注名" name="remarkName">
          <a-input v-model:value="form.remarkName" placeholder="例如：外包内容运营、只读审核员" :maxlength="60" allow-clear />
        </a-form-item>
        <a-form-item label="角色说明" name="description">
          <a-textarea v-model:value="form.description" :rows="3" :maxlength="240" show-count />
        </a-form-item>
        <a-form-item label="菜单权限" name="menuIds">
          <div class="permission-picker">
            <div class="permission-picker-toolbar">
              <a-input-search v-model:value="permissionKeyword" placeholder="搜索菜单名称或编码" allow-clear />
              <a-space size="small">
                <a-button size="small" @click="expandAllPermissionMenus">展开</a-button>
                <a-button size="small" @click="collapseAllPermissionMenus">收起</a-button>
              </a-space>
            </div>
            <a-alert v-for="hint in hintsFor(form.menuIds)" :key="hint" type="warning" :message="hint" show-icon />
            <div class="permission-picker-summary">
              已选 {{ form.menuIds.length }} 项，系统菜单用于控制内置入口是否展示
            </div>
            <div class="permission-panel">
              <a-tree
                :checked-keys="getPermissionTreeCheckedKeys(form.menuIds)"
                check-strictly
                :expanded-keys="visiblePermissionExpandedKeys"
                checkable
                block-node
                :tree-data="filteredPermissionTree"
                :field-names="{ title: 'name', key: 'id', children: 'children' }"
                @expand="setPermissionExpandedKeys"
                @check="(keys, info) => handlePermissionCheck('form', keys, info)"
              >
                <template #title="node">
                  <div class="permission-tree-node">
                    <span class="permission-tree-title">{{ node.name }}</span>
                    <a-tag v-if="node.type === 'system'" color="blue" :bordered="false">系统</a-tag>
                    <small v-if="node.routePath">{{ node.routePath }}</small>
                  </div>
                </template>
              </a-tree>
            </div>
          </div>
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="permissionVisible"
      title="批量调整菜单权限"
      ok-text="保存授权"
      cancel-text="取消"
      :confirm-loading="savingPermission"
      :width="720"
      :destroy-on-close="true"
      :body-style="{ maxHeight: '64vh', overflowY: 'auto' }"
      @ok="submitBatchPermission"
    >
      <a-alert
        type="info"
        show-icon
        :message="`将为 ${selectedRoleIds.length} 个角色覆盖菜单权限`"
        description="该操作会用当前勾选结果替换选中角色原有菜单权限。"
        class="permission-alert"
      />
      <div class="permission-picker">
        <div class="permission-picker-toolbar">
          <a-input-search v-model:value="permissionKeyword" placeholder="搜索菜单名称或编码" allow-clear />
          <a-space size="small">
            <a-button size="small" @click="expandAllPermissionMenus">展开</a-button>
            <a-button size="small" @click="collapseAllPermissionMenus">收起</a-button>
          </a-space>
        </div>
        <a-alert v-for="hint in hintsFor(permissionForm.menuIds)" :key="hint" type="warning" :message="hint" show-icon />
        <div class="permission-picker-summary">
          已选 {{ permissionForm.menuIds.length }} 项，将覆盖选中角色原有权限
        </div>
        <div class="permission-panel permission-panel--modal">
          <a-tree
            :checked-keys="getPermissionTreeCheckedKeys(permissionForm.menuIds)"
            check-strictly
            :expanded-keys="visiblePermissionExpandedKeys"
            checkable
            block-node
            :tree-data="filteredPermissionTree"
            :field-names="{ title: 'name', key: 'id', children: 'children' }"
            @expand="setPermissionExpandedKeys"
            @check="(keys, info) => handlePermissionCheck('batch', keys, info)"
          >
            <template #title="node">
              <div class="permission-tree-node">
                <span class="permission-tree-title">{{ node.name }}</span>
                <a-tag v-if="node.type === 'system'" color="blue" :bordered="false">系统</a-tag>
                <small v-if="node.routePath">{{ node.routePath }}</small>
              </div>
            </template>
          </a-tree>
        </div>
      </div>
    </a-modal>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SafetyOutlined } from '@ant-design/icons-vue'
import RolePreview from './RolePreview.vue'
import { dependencyHints } from './roleDependencies'
import BlogTable from '@/components/BlogTable.vue'
import BatchActionBar from '@/components/BatchActionBar.vue'
import { useAuthStore } from '@/stores/auth'
import {
  batchDeleteRbacRoles,
  batchUpdateRbacRoleMenus,
  createRbacRole,
  deleteRbacRole,
  listRbacRolePermissionMenus,
  listRbacRoles,
  updateRbacRole
} from '@/services/admin'

const authStore = useAuthStore()
const preview = ref(null)
const permissionTree = ref([])

function hintsFor(ids) {
  const selected = new Set(ids)
  return dependencyHints(flattenMenus(permissionTree.value).filter(row => selected.has(row.id) && row.enabled !== false)
    .map(row => row.routePath))
}
const loading = ref(false)
const saving = ref(false)
const formVisible = ref(false)
const permissionVisible = ref(false)
const savingPermission = ref(false)
const editingRole = ref(null)
const formRef = ref(null)
const tableRef = ref(null)
const selectedRoleIds = ref([])
const searchKeyword = ref('')
const debouncedKeyword = ref('')
const filterStatus = ref('all')
const filterType = ref('all')
const permissionKeyword = ref('')
const permissionExpandedKeys = ref([])
const permissionSearchExpandedKeys = ref([])
const permissionSearchTerm = computed(() => permissionKeyword.value.trim().toLowerCase())
const visiblePermissionExpandedKeys = computed(() => permissionSearchTerm.value
  ? permissionSearchExpandedKeys.value
  : permissionExpandedKeys.value
)

const form = reactive({
  name: '',
  code: '',
  description: '',
  remarkName: '',
  menuIds: [],
  status: 'active',
  sortOrder: 0
})
const permissionForm = reactive({ menuIds: [] })
const filterParams = computed(() => ({
  keyword: debouncedKeyword.value,
  status: filterStatus.value,
  type: filterType.value
}))

const rules = {
  name: [
    { required: true, message: '请输入角色名称' },
    { min: 2, max: 40, message: '角色名称需为 2-40 个字符' }
  ],
  code: [
    { required: true, message: '请输入角色编码' },
    { pattern: /^[a-z][a-z0-9-]{1,59}$/, message: '仅支持小写字母、数字和连字符' }
  ],
  status: [{ required: true, message: '请选择角色状态' }]
}

const columns = [
  { title: '角色', key: 'name', width: 260 },
  { title: '类型', key: 'builtin', width: 140, align: 'center' },
  { title: '菜单权限', key: 'menus', width: 120, align: 'center' },
  { title: '使用人数', dataIndex: 'userCount', key: 'userCount', width: 110, align: 'center' },
  { title: '状态', key: 'status', width: 100, align: 'center' },
  { title: '说明', dataIndex: 'description', key: 'description', ellipsis: true },
  { title: '操作', key: 'action', width: 175, align: 'center', fixed: 'right' }
]

const rowSelection = computed(() => ({
  selectedRowKeys: selectedRoleIds.value,
  getCheckboxProps: (record) => ({
    disabled: record.isBuiltin
  }),
  onChange: (keys) => {
    selectedRoleIds.value = keys
  }
}))
const filteredPermissionTree = computed(() => {
  const keyword = permissionSearchTerm.value
  if (!keyword) return permissionTree.value

  const matchNode = (node) => {
    const haystack = `${node.name || ''} ${node.code || ''} ${node.routePath || ''}`.toLowerCase()
    const children = (node.children || []).map(matchNode).filter(Boolean)
    if (haystack.includes(keyword) || children.length) {
      return {
        ...node,
        children
      }
    }
    return null
  }

  return permissionTree.value.map(matchNode).filter(Boolean)
})

// 搜索只展开有匹配子菜单的分支，清空时恢复本次弹窗里的手动展开状态。
watch(filteredPermissionTree, (tree) => {
  if (permissionSearchTerm.value) permissionSearchExpandedKeys.value = getBranchKeys(tree)
})

function flattenMenus(items = []) {
  return items.flatMap((item) => [
    item,
    ...flattenMenus(item.children || [])
  ])
}

function getBranchKeys(tree) {
  return flattenMenus(tree).filter((item) => item.children?.length).map((item) => item.id)
}

function expandAllPermissionMenus() {
  setPermissionExpandedKeys(getBranchKeys(filteredPermissionTree.value))
}

function collapseAllPermissionMenus() {
  setPermissionExpandedKeys([])
}

function setPermissionExpandedKeys(keys) {
  if (permissionSearchTerm.value) permissionSearchExpandedKeys.value = keys
  else permissionExpandedKeys.value = keys
}

function resetPermissionPicker() {
  permissionKeyword.value = ''
  permissionExpandedKeys.value = []
  permissionSearchExpandedKeys.value = []
}

function getPermissionTreeCheckedKeys(menuIds = []) {
  const checked = new Set(menuIds)
  const visualChecked = new Set(menuIds)
  const halfChecked = []

  for (const id of menuIds) {
    getMenuDescendantIds(findMenuNode(id)).forEach((descendantId) => visualChecked.add(descendantId))
  }

  function visit(node) {
    const children = node.children || []
    if (!children.length) return visualChecked.has(node.id)

    const states = children.map(visit)
    const selectedChildren = states.filter(Boolean).length
    if (selectedChildren > 0 && selectedChildren < children.length && !visualChecked.has(node.id)) {
      halfChecked.push(node.id)
    }
    return visualChecked.has(node.id) || selectedChildren > 0
  }

  permissionTree.value.forEach(visit)
  return { checked: [...visualChecked], halfChecked }
}

function getMenuDescendantIds(node) {
  return flattenMenus(node?.children || []).map((item) => item.id)
}

function findMenuNode(id, nodes = permissionTree.value) {
  for (const node of nodes) {
    if (node.id === id) return node
    const match = findMenuNode(id, node.children || [])
    if (match) return match
  }
  return null
}

function handlePermissionCheck(target, keys, info) {
  const currentIds = target === 'form' ? form.menuIds : permissionForm.menuIds
  const next = new Set(currentIds)
  const node = findMenuNode(info?.node?.id)
  if (!node) return
  const descendants = getMenuDescendantIds(node)

  if (info?.checked) {
    next.add(node.id)
    descendants.forEach((id) => next.add(id))
  } else {
    next.delete(node.id)
    descendants.forEach((id) => next.delete(id))
    // An ancestor is only a full grant while every descendant remains selected.
    // Removing one child therefore converts each ancestor to a visual half-check.
    getMenuAncestorIds(node.id).forEach((id) => next.delete(id))
  }

  if (target === 'form') form.menuIds = [...next]
  else permissionForm.menuIds = [...next]
}

function getMenuAncestorIds(id, nodes = permissionTree.value, ancestors = []) {
  for (const node of nodes) {
    if ((node.children || []).some((child) => child.id === id)) {
      ancestors.push(node.id)
      return getMenuAncestorIds(node.id, permissionTree.value, ancestors)
    }
    const result = getMenuAncestorIds(id, node.children || [], ancestors)
    if (result.length) return result
  }
  return ancestors
}

function clearSelection() {
  selectedRoleIds.value = []
  tableRef.value?.clearSelection?.()
}

function resetForm(record = null) {
  editingRole.value = record
  form.name = record?.name || ''
  form.code = record?.code || ''
  form.description = record?.description || ''
  form.remarkName = record?.remarkName || ''
  form.menuIds = [...(record?.menuIds || [])]
  form.status = record?.status || 'active'
  form.sortOrder = record?.sortOrder || 0
}

function openCreate() {
  if (!authStore.isSuperAdmin) {
    message.warning('仅超级管理员可新增角色')
    return
  }
  resetForm()
  resetPermissionPicker()
  formVisible.value = true
}

function openEdit(record) {
  if (!authStore.isSuperAdmin) {
    message.warning('仅超级管理员可编辑角色')
    return
  }
  resetForm(record)
  resetPermissionPicker()
  formVisible.value = true
}

async function loadRoleTable(params = {}) {
  if (!permissionTree.value.length) {
    await loadPermissionTree()
  }
  return listRbacRoles(params)
}

async function loadPermissionTree() {
  loading.value = true
  try {
    const menuResult = await listRbacRolePermissionMenus()
    permissionTree.value = menuResult.tree || []
  } catch (error) {
    message.error(getRoleErrorMessage(error, '菜单权限加载失败'))
  } finally {
    loading.value = false
  }
}

async function refreshRoles() {
  await loadPermissionTree()
  await tableRef.value?.refresh?.()
}

let searchTimer = null
function handleSearch() {
  clearTimeout(searchTimer)
  debouncedKeyword.value = searchKeyword.value.trim()
}

function handleSearchChange() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedKeyword.value = searchKeyword.value.trim()
  }, 300)
}

async function submitRole() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toLowerCase(),
      description: form.description.trim(),
      remarkName: form.remarkName.trim(),
      menuIds: form.menuIds,
      status: form.status,
      sortOrder: form.sortOrder
    }

    if (editingRole.value) {
      if (editingRole.value.isBuiltin) {
        delete payload.code
      }
      await updateRbacRole(editingRole.value.id, payload)
      message.success('角色已更新')
    } else {
      await createRbacRole(payload)
      message.success('角色已创建')
    }

    formVisible.value = false
    tableRef.value?.refresh?.()
  } catch (error) {
    message.error(getRoleErrorMessage(error, '保存失败'))
  } finally {
    saving.value = false
  }
}

async function removeRole(record) {
  if (!authStore.isSuperAdmin) {
    message.warning('仅超级管理员可删除角色')
    return
  }
  try {
    await deleteRbacRole(record.id)
    message.success('角色已删除')
    tableRef.value?.refresh?.()
  } catch (error) {
    message.error(getRoleErrorMessage(error, '删除失败'))
  }
}

function openBatchPermission() {
  if (!authStore.isSuperAdmin) {
    message.warning('仅超级管理员可调整菜单权限')
    return
  }
  if (!selectedRoleIds.value.length) {
    message.warning('请先选择自定义角色')
    return
  }
  permissionForm.menuIds = []
  resetPermissionPicker()
  permissionVisible.value = true
}

async function submitBatchPermission() {
  savingPermission.value = true
  try {
    await batchUpdateRbacRoleMenus(selectedRoleIds.value, permissionForm.menuIds)
    message.success('角色菜单权限已批量更新')
    permissionVisible.value = false
    clearSelection()
    tableRef.value?.refresh?.()
  } catch (error) {
    message.error(getRoleErrorMessage(error, '批量授权失败'))
  } finally {
    savingPermission.value = false
  }
}

async function removeSelectedRoles() {
  if (!authStore.isSuperAdmin) {
    message.warning('仅超级管理员可批量删除角色')
    return
  }
  if (!selectedRoleIds.value.length) {
    message.warning('请先选择自定义角色')
    return
  }
  try {
    await batchDeleteRbacRoles(selectedRoleIds.value)
    message.success('角色已批量删除')
    clearSelection()
    tableRef.value?.refresh?.()
  } catch (error) {
    message.error(getRoleErrorMessage(error, '批量删除失败'))
  }
}

function canDeleteRole(record) {
  return authStore.isSuperAdmin && !record.isBuiltin && Number(record.userCount || 0) === 0
}

function getDeleteTooltip(record) {
  if (!authStore.isSuperAdmin) return '仅超级管理员可删除角色'
  if (record.isBuiltin) return '内置角色不可删除'
  if (Number(record.userCount || 0) > 0) return '已有用户使用，不能删除'
  return '删除角色'
}

function getRoleErrorMessage(error, fallback) {
  const messages = {
    MENU_PERMISSION_REQUIRED: '缺少角色管理所需权限，无法加载授权菜单',
    SUPER_ADMIN_REQUIRED: '仅超级管理员可执行该操作',
    ROLE_CODE_EXISTS: '角色编码已存在，请更换后重试',
    ROLE_IN_USE: '该角色已被用户使用，请先在用户管理中移除角色',
    SUPER_ROLE_PROTECTED: '超级管理员角色受保护，不允许修改',
    BUILTIN_ROLE_PROTECTED: '内置角色不允许删除',
    BUILTIN_ROLE_CODE_PROTECTED: '内置角色编码不允许修改',
    MENU_NOT_FOUND: '包含不存在的菜单权限，请刷新后重试',
    TARGET_ROLE_DISABLED: '目标角色已禁用，无法继续操作'
  }

  return messages[error?.code] || error?.message || fallback
}

onMounted(loadPermissionTree)
</script>

<style scoped>
.rbac-page {
  height: var(--console-page-available-height);
  display: grid;
  grid-template-rows: minmax(0, 1fr);
}

.role-table {
  min-height: 0;
}

.rbac-title-cell {
  display: grid;
  gap: 3px;
}

.rbac-title-cell small {
  color: var(--console-text-secondary);
}

.rbac-title-cell span {
  color: var(--console-text-secondary);
  font-size: 12px;
}

.permission-panel {
  max-height: 340px;
  overflow: auto;
  padding: 8px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
  scrollbar-width: thin;
}

.permission-panel--modal {
  max-height: 430px;
}

.permission-alert {
  margin-bottom: 14px;
}

.permission-picker {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.permission-picker-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}

.permission-picker-summary {
  padding: 7px 10px;
  border-radius: 6px;
  background: var(--console-surface-muted);
  color: var(--console-text-secondary);
  font-size: 12px;
}

.permission-tree-node {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  width: 100%;
}

.permission-tree-title {
  font-weight: 600;
  color: var(--console-text-primary);
}

.permission-tree-node small {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--console-text-secondary);
}

.permission-panel :deep(.ant-tree-node-content-wrapper) {
  min-width: 0;
  border-radius: 6px;
}

.permission-panel :deep(.ant-tree-node-content-wrapper:hover) {
  background: color-mix(in srgb, var(--console-primary, #1677ff) 6%, transparent);
}

.permission-panel :deep(.ant-tree-checkbox) {
  margin-block-start: 5px;
}

@media (max-width: 900px) {
  .rbac-page {
    height: auto;
  }
}

@media (max-width: 480px) {
  .permission-picker-toolbar {
    grid-template-columns: minmax(0, 1fr);
  }

  /* 在小屏留出弹窗其它操作的空间，长树在面板内原生滚动。 */
  .permission-panel {
    max-height: min(340px, 42dvh);
  }

  .permission-panel :deep(.ant-tree-indent-unit) {
    width: 16px;
  }

  .permission-tree-node {
    flex-wrap: wrap;
    gap: 0 6px;
  }

  .permission-tree-title {
    overflow-wrap: anywhere;
  }

  .permission-tree-node small {
    flex-basis: 100%;
    line-height: 1.4;
  }
}
</style>
