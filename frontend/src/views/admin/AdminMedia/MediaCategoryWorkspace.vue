<template>
  <div class="media-category-manager">
    <aside class="media-category-manager__tree-pane">
      <div class="media-category-manager__tree-header">
        <div>
          <strong>资源分类</strong>
          <a-tooltip title="查看文件夹规则">
            <a-button type="text" size="small" aria-label="查看文件夹规则" @click="emit('guide')">
              <template #icon><QuestionCircleOutlined /></template>
            </a-button>
          </a-tooltip>
          <span>{{ categories.length }} 个位置</span>
        </div>
        <a-tooltip title="新建顶层文件夹">
          <a-button type="primary" size="small" aria-label="新建顶层文件夹" @click="startCreate()">
            <template #icon><PlusOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>
      <a-input v-model:value="keyword" allow-clear placeholder="搜索文件夹名称或路径" aria-label="搜索文件夹" />
      <a-empty v-if="!categoryTree.length && keyword.trim()" description="没有匹配的文件夹，请更换关键词" />
      <a-empty v-else-if="!categoryTree.length" class="media-category-manager__empty" description="暂无文件夹" />
      <div v-else ref="treeScrollElement" class="media-category-manager__tree-scroll">
        <a-tree
          class="media-category-manager__tree"
          block-node
          :height="treeHeight || undefined"
          :item-height="36"
          :tree-data="categoryTree"
          :field-names="{ title: 'name', key: 'id', children: 'children' }"
          :selected-keys="selectedCategoryId ? [selectedCategoryId] : []"
          :expanded-keys="expandedCategoryIds"
          :auto-expand-parent="true"
          :show-line="{ showLeafIcon: false }"
          @expand="expandedCategoryIds = $event"
          @select="selectCategory"
        >
          <template #title="{ id, name, owner, system, virtual, accessMode, builtinKey, count }">
            <div class="media-category-manager__tree-node">
              <div class="media-category-manager__tree-node-main">
                <LockOutlined v-if="isVault({ accessMode, builtinKey })" />
                <FolderOutlined v-else-if="system || virtual" />
                <FolderOpenOutlined v-else />
                <strong :title="name">{{ name }}</strong>
                <span v-if="system" class="media-category-manager__tree-badge">系统</span>
                <span v-else-if="virtual" class="media-category-manager__tree-badge">待归档</span>
              </div>
              <div class="media-category-manager__tree-node-actions">
                <span class="media-category-manager__tree-count">{{ count || 0 }}</span>
                <a-tooltip v-if="canCreateChild({ id, owner, system, virtual, accessMode, builtinKey })" title="新建子文件夹">
                  <a-button
                    class="media-category-manager__tree-add"
                    type="text"
                    size="small"
                    :aria-label="`在${name}下新建子文件夹`"
                    @click.stop="startCreate(id)"
                  >
                    <template #icon><PlusOutlined /></template>
                  </a-button>
                </a-tooltip>
              </div>
            </div>
          </template>
        </a-tree>
      </div>
    </aside>

    <section class="media-category-manager__detail-pane" :class="{ 'is-form': formMode }">
      <template v-if="formMode">
        <div class="media-category-manager__detail-header">
          <div>
            <strong>{{ formMode === 'edit' ? '编辑文件夹' : (draft.parentId ? '新建子文件夹' : '新建顶层文件夹') }}</strong>
            <span v-if="draft.parentId">位置：{{ draftParentPath }} · 最多三级</span>
            <span v-else>将在根目录新建文件夹</span>
          </div>
          <a-button size="small" @click="cancelForm">返回</a-button>
        </div>
        <a-form layout="vertical" class="media-category-manager__form">
          <a-form-item label="文件夹名称" required>
            <a-input v-model:value="draft.name" autofocus maxlength="40" placeholder="输入文件夹名称" />
          </a-form-item>
          <a-form-item label="上级文件夹">
            <a-select
              v-model:value="draft.parentId"
              allow-clear
              show-search
              option-filter-prop="label"
              placeholder="根目录"
              :options="parentOptions"
              @change="updateParent"
            />
          </a-form-item>
          <a-form-item label="用途说明">
            <a-textarea v-model:value="draft.description" :rows="3" maxlength="200" placeholder="可选" />
          </a-form-item>
          <div class="media-category-manager__actions">
            <a-button @click="cancelForm">取消</a-button>
            <a-button type="primary" :loading="submitting" @click="submitForm">
              {{ formMode === 'edit' ? '保存更改' : '创建文件夹' }}
            </a-button>
          </div>
        </a-form>
      </template>

      <template v-else-if="selectedCategory">
        <div class="media-category-manager__detail-header">
          <div class="media-category-manager__selected-title">
            <LockOutlined v-if="isVault(selectedCategory)" />
            <FolderOpenOutlined v-else />
            <div>
              <strong>{{ selectedCategory.name }}</strong>
              <span>{{ getMediaCategoryPath(selectedCategory, categories) }}</span>
            </div>
          </div>
          <a-tag v-if="selectedCategory.system" :bordered="false" color="blue">系统文件夹</a-tag>
          <a-tag v-else-if="isVault(selectedCategory)" :bordered="false" color="orange">密码保护</a-tag>
          <a-tag v-else-if="selectedCategory.virtual" :bordered="false" color="orange">待归档</a-tag>
        </div>
        <p class="media-category-manager__description">
          {{ selectedCategory.description || (selectedCategory.system ? '由对应业务上传和维护。' : '个人资源文件夹。') }}
        </p>
        <dl class="media-category-manager__stats">
          <div><dt>资源</dt><dd>{{ selectedCategory.count || 0 }}</dd></div>
          <div><dt>子文件夹</dt><dd>{{ selectedCategory.childCount || 0 }}</dd></div>
          <div v-if="selectedCategory.ownerName"><dt>所属用户</dt><dd>{{ selectedCategory.ownerName }}</dd></div>
        </dl>
        <div class="media-category-manager__detail-actions">
          <a-button v-if="canView && !selectedCategory.virtual && !isVault(selectedCategory)" @click="emit('browse', selectedCategory)">
            查看资源
          </a-button>
          <a-button v-if="canCreateChild(selectedCategory)" @click="startCreate(selectedCategory.id)">
            <template #icon><PlusOutlined /></template>
            新建子文件夹
          </a-button>
          <a-button v-if="canEdit(selectedCategory)" @click="startEdit(selectedCategory)">
            <template #icon><EditOutlined /></template>
            编辑或移动
          </a-button>
          <a-tooltip v-if="canEdit(selectedCategory) && hasChildren(selectedCategory)" title="请先移动或删除子文件夹">
            <a-button danger disabled>
              <template #icon><DeleteOutlined /></template>
              删除
            </a-button>
          </a-tooltip>
          <a-button v-else-if="canDelete(selectedCategory)" danger @click="emit('delete', selectedCategory)">
            <template #icon><DeleteOutlined /></template>
            删除
          </a-button>
        </div>
        <p v-if="canEdit(selectedCategory) && hasChildren(selectedCategory)" class="media-category-manager__hint">
          删除前请先移动或删除子文件夹。
        </p>
        <div v-if="children.length" class="media-category-children">
          <strong>直属子文件夹</strong>
          <button v-for="child in children" :key="child.id" type="button" @click="selectChild(child.id)">
            <FolderOutlined /><span>{{ child.name }}</span><span>{{ child.count || 0 }} 个资源</span>
          </button>
        </div>
      </template>

      <div v-else class="media-category-manager__welcome">
        <FolderOpenOutlined />
        <strong>管理个人文件夹</strong>
        <span>从左侧选择文件夹查看内容，或新建顶层文件夹。</span>
        <a-button type="primary" @click="startCreate()">
          <template #icon><PlusOutlined /></template>
          新建顶层文件夹
        </a-button>
      </div>
    </section>
  </div>

</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue'
import { message } from 'ant-design-vue'
import {
  DeleteOutlined,
  EditOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  LockOutlined,
  PlusOutlined,
  QuestionCircleOutlined
} from '@ant-design/icons-vue'
import {
  getMediaCategoryParentOptions,
  getMediaCategoryPath
} from './mediaCategoryOptions'

const props = defineProps({
  canView: Boolean,
  categories: { type: Array, default: () => [] },
  currentUserId: { type: String, default: '' },
  submitting: { type: Boolean, default: false },
  initialParentId: { type: String, default: '' },
  saveVersion: { type: Number, default: 0 }
})

const emit = defineEmits(['browse', 'create', 'update', 'delete', 'guide'])
const selectedCategoryId = ref('')
const expandedCategoryIds = ref([])
const treeScrollElement = ref(null)
const treeHeight = ref(0)
const formMode = ref('')
const editingCategoryId = ref('')
const draft = ref({ name: '', description: '', parentId: null })
const pendingSave = ref(null)
let treeResizeObserver

const keyword = ref('')
const children = computed(() => props.categories.filter((item) => String(item.parentId || '') === selectedCategoryId.value && item.parentId))
const categoryTree = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  if (!term) return buildCategoryTree(props.categories)
  // 搜索保留命中项的祖先，便于辨认不同路径下的同名文件夹。
  const byId = new Map(props.categories.map((item) => [String(item.id), item]))
  const visible = new Set()
  for (const item of props.categories) {
    if (!getMediaCategoryPath(item, props.categories).toLowerCase().includes(term)) continue
    let current = item
    while (current && !visible.has(current)) {
      visible.add(current)
      current = byId.get(String(current.parentId))
    }
  }
  return buildCategoryTree(props.categories.filter((item) => visible.has(item)))
})
watch(keyword, (value) => {
  if (value.trim()) expandedCategoryIds.value = props.categories.filter(hasChildren).map((item) => String(item.id))
})

function selectChild(id) {
  keyword.value = ''
  selectCategory([id])
  expandAncestors(id)
}
const selectedCategory = computed(() => props.categories.find((item) => String(item.id) === selectedCategoryId.value) || null)
const parentOptions = computed(() => getMediaCategoryParentOptions(
  props.categories,
  props.currentUserId,
  editingCategoryId.value
).map((item) => ({
  label: `${getMediaCategoryPath(item, props.categories)}${item.count ? ` (${item.count})` : ''}`,
  value: item.id
})))
const draftParentPath = computed(() => {
  const parent = props.categories.find((item) => String(item.id) === String(draft.value.parentId || ''))
  return parent ? getMediaCategoryPath(parent, props.categories) : '根目录'
})

function updateTreeHeight() {
  treeHeight.value = Math.floor(treeScrollElement.value?.clientHeight || 0)
}

function observeTreeContainer() {
  if (!treeScrollElement.value) return
  updateTreeHeight()

  if (typeof ResizeObserver !== 'undefined' && !treeResizeObserver) {
    treeResizeObserver = new ResizeObserver(updateTreeHeight)
    treeResizeObserver.observe(treeScrollElement.value)
  }
}

onMounted(() => {
  observeTreeContainer()
  if (typeof ResizeObserver === 'undefined') window.addEventListener('resize', updateTreeHeight)
})

onBeforeUnmount(() => {
  treeResizeObserver?.disconnect()
  window.removeEventListener('resize', updateTreeHeight)
})

watch(() => categoryTree.value.length, async (count) => {
  if (!count) {
    treeResizeObserver?.disconnect()
    treeResizeObserver = null
    return
  }
  await nextTick()
  observeTreeContainer()
})

watch(() => props.initialParentId, (parentId) => {
  selectedCategoryId.value = String(parentId || '')
  if (parentId) startCreate(parentId)
  else cancelForm()
  if (parentId) expandAncestors(parentId)
}, { immediate: true })

watch(() => props.saveVersion, (value, previous) => {
  if (value === previous || !pendingSave.value) return
  const saved = pendingSave.value
  keyword.value = ''
  const category = saved.id
    ? props.categories.find((item) => String(item.id) === saved.id)
    : props.categories.find((item) => item.name === saved.name &&
      String(item.parentId || '') === String(saved.parentId || '') &&
      String(item.owner || '') === String(props.currentUserId))
  selectedCategoryId.value = String(category?.id || saved.parentId || '')
  if (category) expandAncestors(category.id)
  pendingSave.value = null
  cancelForm()
})

watch(() => props.categories, () => {
  if (selectedCategoryId.value && !selectedCategory.value && !formMode.value) selectedCategoryId.value = ''
})

function buildCategoryTree(categories) {
  const nodes = categories.map((item) => ({ ...item, children: [] }))
  const nodeById = new Map(nodes.map((item) => [String(item.id), item]))
  const roots = []
  for (const node of nodes) {
    const parent = node.parentId ? nodeById.get(String(node.parentId)) : null
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

function expandAncestors(id) {
  const categoryById = new Map(props.categories.map((item) => [String(item.id), item]))
  const ancestors = []
  let current = categoryById.get(String(id || ''))
  while (current?.parentId && categoryById.has(String(current.parentId))) {
    ancestors.push(String(current.parentId))
    current = categoryById.get(String(current.parentId))
  }
  expandedCategoryIds.value = [...new Set([...expandedCategoryIds.value, ...ancestors])]
}

function isVault(category) {
  return category?.accessMode === 'vault' || category?.builtinKey === 'vault'
}

function hasChildren(category) {
  return props.categories.some((item) => String(item.parentId || '') === String(category.id))
}

function canEdit(category) {
  return Boolean(category?.id) && !category.virtual && !category.system && !isVault(category) &&
    String(category.owner || '') === String(props.currentUserId)
}

function canCreateChild(category) {
  return canEdit(category) && parentOptions.value.some((item) => String(item.value) === String(category.id))
}

function canDelete(category) {
  return canEdit(category) && !hasChildren(category)
}

function selectCategory(keys) {
  if (formMode.value || props.submitting) return
  selectedCategoryId.value = String(keys[0] || '')
  resetDraft()
}

function startCreate(parentId = '') {
  if (props.submitting) return
  const nextParentId = String(parentId || '')
  if (nextParentId && !getMediaCategoryParentOptions(props.categories, props.currentUserId)
    .some((item) => String(item.id) === nextParentId)) {
    message.info('此文件夹下不能再创建子文件夹')
    return
  }
  selectedCategoryId.value = nextParentId
  resetDraft(nextParentId || null)
  formMode.value = 'create'
  if (nextParentId) expandAncestors(nextParentId)
}

function startEdit(category) {
  if (props.submitting || !canEdit(category)) return
  selectedCategoryId.value = String(category.id)
  editingCategoryId.value = String(category.id)
  draft.value = {
    name: category.name,
    description: category.description || '',
    parentId: category.parentId || null
  }
  formMode.value = 'edit'
}

function updateParent(value) {
  draft.value.parentId = value || null
  selectedCategoryId.value = String(value || '')
  if (value) expandAncestors(value)
}

function resetDraft(parentId = null) {
  editingCategoryId.value = ''
  draft.value = { name: '', description: '', parentId }
}

function cancelForm() {
  formMode.value = ''
  resetDraft(selectedCategoryId.value || null)
}

function submitForm() {
  if (props.submitting) return
  const name = String(draft.value.name || '').trim()
  if (!name) {
    message.warning('请输入文件夹名称')
    return
  }
  pendingSave.value = {
    id: editingCategoryId.value,
    name,
    parentId: draft.value.parentId || null
  }
  if (editingCategoryId.value) emit('update', editingCategoryId.value, { ...draft.value, name })
  else emit('create', { ...draft.value, name })
}
</script>

<style scoped>
.media-category-children {
  display: grid;
  gap: 4px;
  margin-top: 20px;
  color: var(--console-text);
}

.media-category-children button {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 10px 4px;
  font: inherit;
  text-align: left;
  color: inherit;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--console-border);
  overflow-wrap: anywhere;
  cursor: pointer;
}

.media-category-children button:hover {
  color: var(--console-primary);
  background: var(--console-surface-muted);
}

.media-category-manager {
  display: grid;
  height: 100%;
  min-height: 0;
  grid-template-columns: minmax(250px, 0.78fr) minmax(0, 1.22fr);
  overflow: hidden;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
}

.media-category-manager__tree-pane {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-right: 1px solid var(--console-border);
  padding: 10px;
  background: var(--console-surface-muted);
}

.media-category-manager__tree-header {
  display: flex;
  min-height: 36px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 4px 8px;
}

.media-category-manager__tree-header > div {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.media-category-manager__tree-header strong {
  color: var(--console-text);
  font-size: 14px;
}

.media-category-manager__tree-header span {
  color: var(--console-text-secondary);
  font-size: 12px;
}

.media-category-manager__tree {
  display: block;
  width: 100%;
}

.media-category-manager__tree-scroll {
  min-height: 0;
  flex: 1 1 auto;
  overflow: hidden;
}

.media-category-manager__tree :deep(.ant-tree-treenode) {
  width: 100%;
}

.media-category-manager__tree :deep(.ant-tree-node-content-wrapper) {
  min-height: 34px;
  overflow: hidden;
  border-radius: 6px;
}

.media-category-manager__tree :deep(.ant-tree-node-content-wrapper:hover) {
  background: var(--console-surface-hover);
}

.media-category-manager__tree :deep(.ant-tree-node-selected) {
  background: var(--console-primary-soft) !important;
}

.media-category-manager__tree-node,
.media-category-manager__tree-node-main {
  display: flex;
  min-width: 0;
  align-items: center;
}

.media-category-manager__tree-node {
  justify-content: space-between;
  gap: 8px;
}

.media-category-manager__tree-node-actions {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
}

.media-category-manager__tree-node-main {
  gap: 7px;
}

.media-category-manager__tree-node-main > .anticon {
  flex: 0 0 auto;
  color: var(--console-text-secondary);
}

.media-category-manager__tree-node-main strong {
  overflow: hidden;
  color: var(--console-text);
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-category-manager__tree-badge,
.media-category-manager__tree-count {
  flex: 0 0 auto;
  color: var(--console-text-secondary);
  font-size: 11px;
}

.media-category-manager__tree-count {
  font-variant-numeric: tabular-nums;
}

.media-category-manager__tree-add {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  color: var(--console-primary-strong);
}

.media-category-manager__tree-add:hover {
  background: var(--console-primary-soft);
}

.media-category-manager__empty {
  margin: auto 0;
  color: var(--console-text-secondary);
}

.media-category-manager__detail-pane {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow-y: auto;
  padding: 22px 24px;
  background: var(--console-surface);
  scrollbar-width: thin;
}

.media-category-manager__detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.media-category-manager__selected-title {
  display: flex;
  min-width: 0;
  align-items: flex-start;
  gap: 10px;
}

.media-category-manager__selected-title > .anticon {
  margin-top: 3px;
  color: var(--console-primary-strong);
  font-size: 18px;
}

.media-category-manager__selected-title > div,
.media-category-manager__detail-header > div:not(.media-category-manager__selected-title) {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.media-category-manager__detail-header strong {
  overflow-wrap: anywhere;
  color: var(--console-text);
  font-size: 17px;
  font-weight: 600;
}

.media-category-manager__detail-header span {
  overflow-wrap: anywhere;
  color: var(--console-text-secondary);
  font-size: 12px;
}

.media-category-manager__description {
  margin: 16px 0 20px;
  color: var(--console-text-secondary);
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.media-category-manager__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
  margin: 0 0 20px;
  padding: 12px 0;
  border-block: 1px solid var(--console-border);
}

.media-category-manager__stats > div {
  display: grid;
  min-width: 100px;
  gap: 4px;
  padding: 2px 16px;
  border-right: 1px solid var(--console-border);
}

.media-category-manager__stats > div:first-child {
  padding-left: 0;
}

.media-category-manager__stats > div:last-child {
  border-right: 0;
}

.media-category-manager__stats dt {
  color: var(--console-text-secondary);
  font-size: 12px;
}

.media-category-manager__stats dd {
  margin: 0;
  color: var(--console-text);
  font-size: 16px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.media-category-manager__detail-actions,
.media-category-manager__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.media-category-manager__hint {
  margin: 12px 0 0;
  color: var(--console-text-secondary);
  font-size: 12px;
}

.media-category-manager__welcome {
  display: flex;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 20px;
  text-align: center;
}

.media-category-manager__welcome > .anticon {
  color: var(--console-primary-strong);
  font-size: 28px;
}

.media-category-manager__welcome strong {
  color: var(--console-text);
  font-size: 15px;
}

.media-category-manager__welcome span {
  max-width: 300px;
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.media-category-manager__form {
  width: 100%;
  max-width: 560px;
  min-width: 0;
  margin: 20px auto 0;
}

.media-category-manager__detail-pane.is-form .media-category-manager__detail-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
}

.media-category-manager__actions {
  justify-content: flex-end;
}

.dark-theme .media-category-manager__tree-pane {
  border-color: var(--console-border);
}

.dark-theme .media-category-manager__tree :deep(.ant-tree-node-content-wrapper.ant-tree-node-selected) {
  background: var(--console-primary-soft) !important;
}

.dark-theme .media-category-manager__tree-node-main strong,
.dark-theme .media-category-manager__detail-header strong,
.dark-theme .media-category-manager__stats dd,
.dark-theme .media-category-manager__welcome strong {
  color: var(--console-text);
}

.dark-theme .media-category-manager__tree-badge,
.dark-theme .media-category-manager__tree-count,
.dark-theme .media-category-manager__detail-header span,
.dark-theme .media-category-manager__description,
.dark-theme .media-category-manager__hint,
.dark-theme .media-category-manager__stats dt,
.dark-theme .media-category-manager__welcome span,
.dark-theme .media-category-manager__empty {
  color: var(--console-text-secondary);
}

@media (max-width: 768px) {
  .media-category-manager {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 38%) minmax(0, 1fr);
  }

  .media-category-manager__tree-pane {
    border-right: 0;
    border-bottom: 1px solid var(--console-border);
    padding: 8px;
  }

  .media-category-manager__detail-pane {
    padding: 16px;
  }

  .media-category-manager__stats > div {
    min-width: 84px;
    padding-inline: 10px;
  }
}

@media (max-width: 480px) {
  .media-category-manager__detail-actions,
  .media-category-manager__actions {
    flex-wrap: wrap;
  }
}
</style>
