<template>
  <aside class="category-tree-pane" aria-label="资源分类">
    <div class="category-tree-header">
      <strong>资源分类</strong>
      <a-tooltip title="查看文件夹规则">
        <a-button type="text" size="small" aria-label="查看文件夹规则" @click="emit('guide')">
          <template #icon><QuestionCircleOutlined /></template>
        </a-button>
      </a-tooltip>
      <span class="category-tree-total">{{ categories.length }} 个位置</span>
      <slot name="tools" />
      <a-tooltip title="新建顶层文件夹">
        <a-button type="primary" size="small" aria-label="新建顶层文件夹" @click="emit('create')">
          <template #icon><PlusOutlined /></template>
        </a-button>
      </a-tooltip>
    </div>
    <a-input v-model:value="keyword" allow-clear placeholder="搜索文件夹名称或路径" aria-label="搜索文件夹" />
    <div ref="treeScrollElement" class="media-category-manager__tree-scroll">
      <!-- 搜索会同时替换节点与展开项，关闭折叠动画，避免过渡期间仍能点击上次命中的目录。 -->
      <a-tree
        v-if="categoryTree.length"
        ref="tree"
        class="category-tree"
        block-node
        :motion="null"
        :height="treeHeight || undefined"
        :item-height="36"
        :tree-data="categoryTree"
        :field-names="{ title: 'name', key: 'id', children: 'children' }"
        :selected-keys="selectedId ? [selectedId] : []"
        :expanded-keys="expandedKeys"
        :auto-expand-parent="false"
        @expand="setExpandedKeys"
        @select="selectNode"
      >
        <template #title="node">
          <button
            v-if="node.group"
            type="button"
            class="category-tree-row category-tree-group"
            :class="'is-' + node.kind"
            :aria-expanded="node.expanded"
            @click.stop="toggleGroup(node.id)"
          >
            <SettingOutlined v-if="node.kind === 'system'" aria-hidden="true" />
            <FolderOpenOutlined v-else-if="node.expanded" aria-hidden="true" />
            <FolderOutlined v-else aria-hidden="true" />
            <strong>{{ node.name }}</strong>
            <span v-if="node.kind === 'system'" class="category-tree-badge">只读</span>
            <span class="category-tree-count">{{ node.size }} 个</span>
          </button>
          <div v-else class="category-tree-row" :class="'is-' + node.kind">
            <LockOutlined v-if="node.kind === 'vault'" aria-hidden="true" />
            <FolderOpenOutlined v-else-if="node.expanded" aria-hidden="true" />
            <FolderOutlined v-else aria-hidden="true" />
            <strong :title="node.name">{{ node.name }}</strong>
            <span v-if="node.kind === 'vault'" class="category-tree-badge">密码保护</span>
            <span v-else-if="node.kind === 'builtin' && !node.parentId" class="category-tree-badge">只读</span>
            <span v-else-if="node.virtual" class="category-tree-badge">待归档</span>
            <span
              v-else-if="node.kind === 'custom' && node.ownerName && node.owner !== currentUserId"
              class="category-tree-owner"
              :title="node.ownerName"
            >{{ node.ownerName }}</span>
            <span class="category-tree-count" :title="`${node.count || 0} 个资源`">{{ node.count || 0 }}</span>
            <a-tooltip v-if="canCreateChild(node)" title="新建子文件夹">
              <a-button
                class="category-tree-add"
                type="text"
                size="small"
                :aria-label="`在${node.name}下新建子文件夹`"
                @click.stop="emit('create', node.id)"
              >
                <template #icon><PlusOutlined /></template>
              </a-button>
            </a-tooltip>
          </div>
        </template>
      </a-tree>
      <div v-else class="category-tree-empty" role="status">
        <FolderOpenOutlined aria-hidden="true" />
        <strong>{{ term ? '没有匹配的文件夹' : '暂无文件夹' }}</strong>
        <span>{{ term ? '请更换名称或路径后重试。' : '新建文件夹后即可归档个人资源。' }}</span>
        <a-button v-if="term" size="small" @click="keyword = ''">清空搜索</a-button>
        <a-button v-else size="small" @click="emit('create')">新建顶层文件夹</a-button>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  FolderOpenOutlined,
  FolderOutlined,
  LockOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  SettingOutlined
} from '@ant-design/icons-vue'
import { getMediaCategoryKind, getMediaCategoryPath } from './mediaCategoryOptions'

const props = defineProps({
  categories: { type: Array, required: true },
  selectedId: { type: String, default: '' },
  currentUserId: { type: String, required: true },
  canCreateChild: { type: Function, required: true }
})
const emit = defineEmits(['select', 'create', 'guide'])

// 分组键只在树内使用，不写入真实 parentId，也不占用个人目录的三级深度。
const CUSTOM_GROUP = 'group:custom'
const SYSTEM_GROUP = 'group:system'
const normalKeys = ref([CUSTOM_GROUP])
const searchKeys = ref([])
const keyword = ref('')
const term = computed(() => keyword.value.trim().toLowerCase())
const expandedKeys = computed(() => term.value ? searchKeys.value : normalKeys.value)
const categoryById = computed(() => new Map(props.categories.map((item) => [String(item.id), item])))
const tree = ref(null)
const treeScrollElement = ref(null)
const treeHeight = ref(0)
let treeResizeObserver

const visibleCategories = computed(() => {
  if (!term.value) return props.categories
  // 搜索保留命中项的祖先，便于辨认不同路径下的同名文件夹。
  const visible = new Set()
  for (const item of props.categories) {
    if (!getMediaCategoryPath(item, props.categories).toLowerCase().includes(term.value)) continue
    let current = item
    while (current && !visible.has(current)) {
      visible.add(current)
      current = categoryById.value.get(String(current.parentId))
    }
  }
  return props.categories.filter((item) => visible.has(item))
})

const categoryTree = computed(() => {
  const custom = { id: CUSTOM_GROUP, kind: 'custom', name: '自定义资源分类', group: true, children: [], size: 0 }
  const system = { id: SYSTEM_GROUP, kind: 'system', name: '系统资源分类', group: true, children: [], size: 0 }
  const vaults = []
  const presets = []
  const nodes = visibleCategories.value.map((item) => ({
    ...item, id: String(item.id), kind: getMediaCategoryKind(item), children: []
  }))
  const byId = new Map(nodes.map((node) => [node.id, node]))
  for (const node of nodes) {
    if (node.kind === 'vault') {
      vaults.push(node)
    } else if (node.kind === 'builtin') {
      const parent = byId.get(node.parentId)
      if (parent?.kind === 'builtin') parent.children.push(node)
      else if (!node.parentId) presets.push(node)
    } else if (node.kind === 'system') {
      system.children.push(node)
      system.size++
    } else {
      const parent = node.parentId && byId.get(String(node.parentId))
      if (parent?.kind === 'custom') parent.children.push(node)
      else custom.children.push(node)
      custom.size++
    }
  }
  // 超级管理员也优先看到本人可维护的文件夹，其他账号仍保留原有相对顺序。
  custom.children.sort((a, b) => Number(b.owner === props.currentUserId) - Number(a.owner === props.currentUserId))
  // 密码箱单独置顶，避免展开个人目录后需要滚过全部文件夹才能找到它。
  return vaults.concat(presets, [custom, system].filter((group) => group.children.length))
})

// 搜索使用临时展开状态，清空关键词时恢复用户手动展开的目录。
watch(visibleCategories, (items) => {
  if (!term.value) return
  const parents = items.filter((item) => item.parentId).map((item) => String(item.parentId))
  searchKeys.value = [...new Set([CUSTOM_GROUP, SYSTEM_GROUP, ...parents])]
})

function setExpandedKeys(keys) {
  if (term.value) searchKeys.value = keys
  else normalKeys.value = keys
}

function toggleGroup(id) {
  const keys = expandedKeys.value
  setExpandedKeys(keys.includes(id) ? keys.filter((key) => key !== id) : [...keys, id])
}

function selectNode([id]) {
  // 树的键盘选择和点击分组标题都只切换展开状态，保留当前详情和未保存的表单。
  if (id === CUSTOM_GROUP || id === SYSTEM_GROUP) toggleGroup(id)
  else emit('select', id || '')
}

/**
 * 从右侧详情或保存结果定位真实文件夹，展开对应分组和祖先。
 * @param {string} id 分类编号。
 * @returns {Promise<void>} 等待分类刷新与树渲染完成。
 * @throws {Error} 不发起请求，分类已删除或组件卸载时跳过定位。
 */
async function reveal(id) {
  keyword.value = ''
  await nextTick()
  let current = categoryById.value.get(String(id))
  if (!current) return
  const keys = new Set(normalKeys.value)
  const kind = getMediaCategoryKind(current)
  if (kind === 'system' || kind === 'custom') keys.add(kind === 'system' ? SYSTEM_GROUP : CUSTOM_GROUP)
  const visited = new Set()
  while (current?.parentId && !visited.has(current.parentId)) {
    visited.add(current.parentId)
    keys.add(String(current.parentId))
    current = categoryById.value.get(String(current.parentId))
  }
  normalKeys.value = [...keys]
  await nextTick()
  tree.value?.scrollTo?.({ key: String(id) })
}

function updateTreeHeight() {
  treeHeight.value = Math.floor(treeScrollElement.value?.clientHeight || 0)
}

onMounted(() => {
  updateTreeHeight()
  if (typeof ResizeObserver !== 'undefined') {
    treeResizeObserver = new ResizeObserver(updateTreeHeight)
    treeResizeObserver.observe(treeScrollElement.value)
  } else {
    window.addEventListener('resize', updateTreeHeight)
  }
  if (props.selectedId) reveal(props.selectedId)
})

onBeforeUnmount(() => {
  treeResizeObserver?.disconnect()
  window.removeEventListener('resize', updateTreeHeight)
})

defineExpose({ reveal })
</script>

<style scoped>
.category-tree-pane {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  min-width: 0;
  min-height: 0;
  padding: 12px;
  overflow: hidden;
  border-inline-end: 1px solid var(--console-border);
  background: var(--console-surface);
}

.category-tree-header {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--console-text);
  font-size: 14px;
}

.category-tree-header strong {
  font-weight: 600;
}

.category-tree-total {
  flex: 1;
  color: var(--console-text-secondary);
  font-size: 12px;
}

.media-category-manager__tree-scroll {
  min-height: 0;
  overflow: hidden;
}

.category-tree {
  background: transparent;
}

.category-tree :deep(.ant-tree-list-holder),
.category-tree-empty {
  overscroll-behavior-y: contain;
  scrollbar-width: thin;
}

/* 每行内容和行间距合计 36px，与虚拟列表的测量基准一致。 */
.category-tree :deep(.ant-tree-treenode) {
  width: 100%;
  padding-block: 2px;
}

.category-tree :deep(.ant-tree-indent-unit) {
  width: 16px;
}

.category-tree :deep(.ant-tree-switcher) {
  width: 20px;
  line-height: 32px;
  color: var(--console-text-secondary);
}

.category-tree :deep(.ant-tree-node-content-wrapper) {
  min-width: 0;
  overflow: hidden;
  border-radius: 6px;
}

.category-tree :deep(.ant-tree-node-content-wrapper:hover) {
  background: var(--console-surface-hover);
}

.category-tree :deep(.ant-tree-node-content-wrapper.ant-tree-node-selected) {
  background: var(--console-primary-soft);
}

.category-tree-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  min-width: 0;
  padding-inline: 4px;
  color: var(--console-text);
  font-size: 13px;
  line-height: 20px;
}

.category-tree-row > .anticon {
  flex: none;
  color: var(--console-text-secondary);
  font-size: 16px;
}

.category-tree-row strong,
.category-tree-owner {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 400;
}

.category-tree-group,
.category-tree-row.is-vault {
  background: var(--console-surface-muted);
  border-radius: 6px;
}

.category-tree-group {
  border: 0;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.category-tree-group:hover,
.category-tree-row.is-vault:hover {
  background: var(--console-surface-hover);
}

.category-tree :deep(.ant-tree-node-selected) .category-tree-row.is-vault {
  background: transparent;
}

.category-tree-group:focus-visible,
.category-tree-add:focus-visible {
  outline: 2px solid var(--console-primary);
  outline-offset: -2px;
}

.category-tree-group strong,
.category-tree-row.is-vault strong {
  font-size: 14px;
  font-weight: 600;
}

.category-tree-group.is-custom > .anticon,
.category-tree :deep(.ant-tree-node-selected) .category-tree-row,
.category-tree-add {
  color: var(--console-primary-strong);
}

.category-tree-badge,
.category-tree-count,
.category-tree-owner {
  color: var(--console-text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.category-tree-owner {
  max-width: 35%;
}

.category-tree-badge {
  flex: none;
  padding-inline: 6px;
  border-radius: 4px;
  background: var(--console-bg);
}

.category-tree-row.is-vault > .anticon,
.category-tree-row.is-vault .category-tree-badge {
  color: var(--category-vault-ink);
}

.category-tree-row.is-vault .category-tree-badge {
  background: var(--category-vault-bg);
}

.category-tree-count {
  flex: none;
  margin-inline-start: auto;
}

.category-tree-add {
  flex: none;
}

.category-tree-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  height: 100%;
  padding: 16px 0;
  overflow-y: auto;
  text-align: center;
  color: var(--console-text-secondary);
  font-size: 13px;
}

.category-tree-empty > * {
  flex: none;
}

.category-tree-empty > .anticon {
  font-size: 22px;
}

@media (max-width: 768px) {
  .category-tree-pane {
    gap: 6px;
    padding: 8px;
    border-inline-end: 0;
    border-bottom: 1px solid var(--console-border);
  }
}
</style>
