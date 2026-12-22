<template>
  <section class="media-folder-browser">
    <div class="media-folder-browser__toolbar">
      <div class="media-folder-browser__path">
        <button type="button" class="media-folder-browser__crumb" @click="emit('back')">
          <FolderOutlined />
          <span>全部资源</span>
        </button>
        <template v-for="(folder, index) in activeFolderPath" :key="folder.id">
          <RightOutlined class="media-folder-browser__separator" />
          <button
            v-if="index < activeFolderPath.length - 1"
            type="button"
            class="media-folder-browser__crumb"
            @click="emit('open-folder', folder)"
          >
            <span>{{ folder.name }}</span>
          </button>
          <div v-else class="media-folder-browser__current-folder">
            <strong :title="getMediaCategoryPath(folder, categories)">{{ folder.name }}</strong>
            <span v-if="activeFolder.origin === 'builtin'">{{ total }} 个资源{{ activeFolder.childCount ? ' · 含子目录' : '' }}</span>
            <span v-else>{{ total }} 个当前目录资源<span v-if="activeFolder.ownerName"> · {{ activeFolder.ownerName }}</span></span>
          </div>
        </template>
      </div>
      <div class="media-folder-browser__tools">
        <a-select v-if="activeFolder?.origin === 'builtin'" :value="builtinType || undefined" size="small"
          aria-label="内置文件类型" show-search option-filter-prop="label" allow-clear placeholder="类型"
          style="width: 100px" :options="builtinTypes" @change="emit('filter-type', $event)" />
        <a-input-search
          v-model:value="keywordDraft"
          allow-clear
          size="small"
          :placeholder="activeFolder ? '搜索当前文件夹' : '搜索文件夹或资源名称'"
          @search="submitKeyword"
        />
        <div class="media-folder-browser__actions">
          <a-tooltip v-if="activeFolder && canManageCurrentFolder && activeFolderPath.length < 3" title="新建子文件夹">
            <a-button
              size="small"
              aria-label="新建子文件夹"
              @click="emit('manage-categories', activeFolder.id)"
            >
              <template #icon><FolderAddOutlined /></template>
              <span class="media-folder-browser__new-folder-label">新建子文件夹</span>
            </a-button>
          </a-tooltip>
          <a-tag v-if="activeFolder?.origin === 'builtin'" color="cyan" :bordered="false">内置 · 只读</a-tag>
          <a-button
            v-else
            type="primary"
            size="small"
            :disabled="Boolean(activeFolder && !canUploadCurrentFolder)"
            :aria-label="activeFolder ? (canUploadCurrentFolder ? '上传到当前文件夹' : '当前分类不可上传') : '上传资源'"
            @click="emit('upload', activeFolder || '')"
          >
            <template #icon><UploadOutlined /></template>
            <span class="media-folder-browser__upload-label">{{ activeFolder && !canUploadCurrentFolder ? '当前分类不可上传' : (activeFolder ? '上传到此处' : '上传资源') }}</span>
          </a-button>
        </div>
      </div>
    </div>

    <div v-if="!activeFolder" class="media-folder-browser__root">
      <section v-if="keyword" class="media-folder-browser__search-results">
        <div class="media-folder-browser__section-heading">
          <div>
            <strong>匹配的资源</strong>
            <span>跨分类搜索文件名和资源分类 · {{ total }} 个</span>
          </div>
          <MediaBatchActions
            v-if="selectedKeys.length"
            :count="selectedKeys.length"
            :share-disabled="selectedItems.some((item) => ['private', 'vault'].includes(item.accessScope))"
            :can-manage-shares="canManageShares"
            :move-disabled="moveBlocked"
            :delete-disabled="deleteBlocked"
            @download="emit('batch-download')"
            @move="emit('batch-move')"
            @share="emit('batch-share')"
            @delete="emit('batch-delete')"
            @clear="emit('clear-selection')"
          />
        </div>
        <MediaFileGrid
          :items="items"
          :loading="loading"
          :total="total"
          :page="page"
          :page-size="pageSize"
          :selected-keys="selectedKeys"
          empty-text="没有匹配的资源"
          :vault-details-visible="true"
          @page-change="emit('page-change', $event)"
          @selection-change="handleSelectionChange"
          @view="emit('view', $event)"
          @download="emit('download', $event)"
          @rename="emit('rename', $event)"
          @move="emit('move', $event)"
          @references="emit('references', $event)"
          @delete="emit('delete', $event)"
        />
      </section>
      <div class="media-folder-browser__section-heading">
        <div>
          <strong>自定义资源分类</strong>
          <span>按你创建的资源分类快速浏览文件</span>
        </div>
        <a-button type="link" size="small" @click="emit('manage-categories')">新建文件夹</a-button>
      </div>
      <div v-if="visibleCustomFolders.length" class="media-folder-browser__folder-grid">
        <MediaFolderCard v-for="folder in visibleCustomFolders" :key="folder.id || `${folder.owner || 'system'}-${folder.name}`" :folder="folder" @open="openFolder" />
      </div>
      <a-empty v-else class="media-folder-browser__empty" :description="keyword ? '没有匹配的自定义文件夹' : '还没有自定义分类'" />

      <div class="media-folder-browser__section-heading media-folder-browser__section-heading--system">
        <div>
          <strong>系统资源</strong>
          <span>文章图片、原始文档和历史登记资源仍由媒体治理流程维护</span>
        </div>
      </div>
      <div class="media-folder-browser__folder-grid">
        <MediaFolderCard v-for="folder in visibleSystemFolders" :key="folder.id || `${folder.owner || 'system'}-${folder.name}`" :folder="folder" @open="openFolder" />
      </div>
      <a-empty v-if="keyword && !visibleSystemFolders.length" class="media-folder-browser__empty" description="没有匹配的系统文件夹" />
    </div>

    <template v-else>
      <div class="media-folder-layout">
        <aside v-if="visibleChildFolders.length" class="media-folder-sidebar" :class="{ 'is-collapsed': sidebarCollapsed }">
          <div class="media-folder-sidebar__header">
            <template v-if="!sidebarCollapsed">
              <FolderOutlined aria-hidden="true" />
              <strong>子文件夹</strong>
              <span>{{ visibleChildFolders.length }}</span>
            </template>
            <a-tooltip :title="sidebarCollapsed ? '展开子文件夹' : '收起子文件夹'">
              <a-button
                type="text"
                size="small"
                :aria-label="sidebarCollapsed ? '展开子文件夹' : '收起子文件夹'"
                @click="sidebarCollapsed = !sidebarCollapsed"
              >
                <template #icon>
                  <MenuUnfoldOutlined v-if="sidebarCollapsed" />
                  <MenuFoldOutlined v-else />
                </template>
              </a-button>
            </a-tooltip>
          </div>
          <nav class="media-folder-sidebar__list" :aria-label="`子文件夹，共 ${visibleChildFolders.length} 个`">
            <a-tooltip
              v-for="folder in visibleChildFolders"
              :key="folder.id"
              :title="sidebarCollapsed ? `${folder.name} · ${folder.count || 0} 个资源` : ''"
              placement="right"
            >
              <button
                type="button"
                class="media-folder-sidebar__item"
                :class="{ 'is-collapsed': sidebarCollapsed }"
                :aria-label="`打开子文件夹 ${folder.name}，${folder.count || 0} 个资源`"
                @click="openFolder(folder)"
              >
                <FolderOpenOutlined aria-hidden="true" />
                <span v-if="!sidebarCollapsed" class="media-folder-sidebar__item-text">
                  <strong :title="folder.name">{{ folder.name }}</strong>
                  <small>{{ folder.count || 0 }} 个资源</small>
                </span>
              </button>
            </a-tooltip>
          </nav>
        </aside>

        <div class="media-folder-content">
          <div v-if="selectedKeys.length" class="media-folder-browser__selection-heading">
            <div class="media-folder-browser__selection-scope">
              <a-button
                v-if="items.length"
                size="small"
                type="default"
                @click="toggleSelectAll"
              >
                <template #icon><CheckSquareOutlined /></template>
                {{ allItemsSelected ? '取消全选' : '全选当前页' }}
              </a-button>
            </div>
            <MediaBatchActions
              :count="selectedKeys.length"
              :share-disabled="selectedItems.some((item) => ['private', 'vault'].includes(item.accessScope))"
              :can-manage-shares="canManageShares"
              :move-disabled="moveBlocked"
              :delete-disabled="deleteBlocked"
              @download="emit('batch-download')"
              @move="emit('batch-move')"
              @share="emit('batch-share')"
              @delete="emit('batch-delete')"
              @clear="emit('clear-selection')"
            />
          </div>
          <MediaFileGrid
            v-if="items.length || loading || !visibleChildFolders.length"
            :items="items"
            :loading="loading"
            :total="total"
            :page="page"
            :page-size="pageSize"
            :selected-keys="selectedKeys"
            :vault-details-visible="true"
            @page-change="emit('page-change', $event)"
            @selection-change="handleSelectionChange"
            @view="emit('view', $event)"
            @download="emit('download', $event)"
            @rename="emit('rename', $event)"
            @move="emit('move', $event)"
            @references="emit('references', $event)"
            @delete="emit('delete', $event)"
          />
          <a-empty v-else class="media-folder-content__empty" :description="activeFolder.origin === 'builtin' ? '没有匹配的内置资源，请更换关键词' : '当前文件夹暂无资源，请从左侧选择子文件夹或上传资源'" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { CheckSquareOutlined, FolderAddOutlined, FolderOpenOutlined, FolderOutlined, MenuFoldOutlined, MenuUnfoldOutlined, RightOutlined, UploadOutlined } from '@ant-design/icons-vue'
import { getMediaActionRestrictions, getMediaCategoryPath } from './mediaCategoryOptions'
import MediaBatchActions from './MediaBatchActions.vue'
import MediaFileGrid from './MediaFileGrid.vue'
import MediaFolderCard from './MediaFolderCard.vue'

const props = defineProps({
  categories: { type: Array, default: () => [] },
  activeFolderId: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  total: { type: Number, default: 0 },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 24 },
  keyword: { type: String, default: '' },
  builtinType: { type: String, default: '' },
  selectedKeys: { type: Array, default: () => [] },
  canManageShares: { type: Boolean, default: false },
  currentUserId: { type: String, default: '' }
})

const emit = defineEmits([
  'open-folder',
  'back',
  'upload',
  'manage-categories',
  'search',
  'filter-type',
  'page-change',
  'selection-change',
  'view',
  'download',
  'rename',
  'move',
  'references',
  'delete',
  'batch-download',
  'batch-move',
  'batch-share',
  'batch-delete',
  'clear-selection'
])

const builtinTypes = [
  { label: '图片', value: 'image' }, { label: '视频', value: 'video' }, { label: '字体', value: 'font' }
]
const keywordDraft = ref(props.keyword)
const sidebarCollapsed = ref(false)
let sidebarMediaQuery = null
const activeFolder = computed(() => props.categories.find((item) => (
  (item.id && String(item.id) === String(props.activeFolderId)) ||
  (item.name === props.activeFolderId)
)) || null)
const isVaultCategory = (item) => item?.accessMode === 'vault' || item?.builtinKey === 'vault'
const customFolders = computed(() => props.categories.filter((item) => !item.system && item.id && !isVaultCategory(item)))
// 密码箱与内置资源各有独立权限，其他系统目录仍使用后端排序。
const folderRank = item => isVaultCategory(item) ? 0 : item.origin === 'builtin' ? 1 : 2
const systemFolders = computed(() => props.categories
  .filter((item) => item.system || !item.id || isVaultCategory(item))
  .sort((left, right) => folderRank(left) - folderRank(right)))
const activeFolderPath = computed(() => {
  if (!activeFolder.value) return []
  const categoryById = new Map(props.categories.filter((item) => item.id).map((item) => [String(item.id), item]))
  const path = []
  const visited = new Set()
  let current = activeFolder.value
  while (current && !visited.has(String(current.id || current.name))) {
    visited.add(String(current.id || current.name))
    path.unshift(current)
    current = current.parentId ? categoryById.get(String(current.parentId)) : null
  }
  return path
})
const currentTree = computed(() => activeFolder.value?.origin === 'builtin'
  ? props.categories.filter(item => item.origin === 'builtin')
  : customFolders.value)
const childFolders = computed(() => currentTree.value.filter((item) => (
  String(item.parentId || '') === String(activeFolder.value?.id || '') && Boolean(activeFolder.value)
)))
const canManageCurrentFolder = computed(() => Boolean(activeFolder.value &&
  !activeFolder.value.virtual && !activeFolder.value.system && !isVaultCategory(activeFolder.value) &&
  String(activeFolder.value.owner || '') === String(props.currentUserId || '')))
const selectedItems = computed(() => props.items.filter((item) => props.selectedKeys.map(String).includes(String(item.id))))
const moveBlocked = computed(() => selectedItems.value.some((item) => getMediaActionRestrictions(item).moveReason))
const deleteBlocked = computed(() => selectedItems.value.some((item) => getMediaActionRestrictions(item).deleteReason))
const selectedKeys = computed(() => props.selectedKeys.map(String))
const itemKeys = computed(() => props.items.filter(item => item.origin !== 'builtin').map((item) => String(item.id)))
const allItemsSelected = computed(() => itemKeys.value.length > 0 && itemKeys.value.every((id) => selectedKeys.value.includes(id)))
const canUploadCurrentFolder = computed(() => (
  !activeFolder.value || (
    !activeFolder.value.virtual && (
      !activeFolder.value.system && String(activeFolder.value.owner || '') === String(props.currentUserId || '')
    )
  )
))
const folderMatchesKeyword = (item) => !props.keyword || getMediaCategoryPath(item, props.categories).toLowerCase().includes(props.keyword.toLowerCase())
const visibleCustomFolders = computed(() => customFolders.value
  .filter((item) => props.keyword || !item.parentId)
  .filter(folderMatchesKeyword)
  .map((item) => ({ ...item, path: getMediaCategoryPath(item, props.categories) })))
const visibleSystemFolders = computed(() => systemFolders.value
  .filter((item) => !item.parentId)
  .filter(item => folderMatchesKeyword(item) || (item.origin === 'builtin' && systemFolders.value.some(child => child.origin === 'builtin' && folderMatchesKeyword(child)))))
const visibleChildFolders = computed(() => childFolders.value
  .filter(item => item.origin === 'builtin' || folderMatchesKeyword(item))
  .map((item) => ({ ...item, path: getMediaCategoryPath(item, props.categories) })))

watch(() => props.keyword, (value) => {
  keywordDraft.value = value
})

onMounted(() => {
  if (typeof window === 'undefined' || !window.matchMedia) return
  sidebarMediaQuery = window.matchMedia('(max-width: 900px)')
  sidebarCollapsed.value = sidebarMediaQuery.matches
  sidebarMediaQuery.addEventListener('change', handleSidebarViewportChange)
})

onUnmounted(() => {
  sidebarMediaQuery?.removeEventListener('change', handleSidebarViewportChange)
})

function handleSidebarViewportChange(event) {
  sidebarCollapsed.value = event.matches
}

function submitKeyword() {
  emit('search', keywordDraft.value.trim())
}

function handleSelectionChange(keys, rows) {
  emit('selection-change', keys, rows)
}

function toggleSelectAll() {
  const nextKeys = allItemsSelected.value ? [] : itemKeys.value
  const rows = allItemsSelected.value ? [] : props.items.filter(item => item.origin !== 'builtin')
  emit('selection-change', nextKeys, rows)
}

function openFolder(folder) {
  emit('open-folder', folder)
}
</script>

<style scoped>
.media-folder-browser {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  overflow: hidden;
}

.media-folder-browser__toolbar,
.media-folder-browser__section-heading,
.media-folder-browser__selection-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex: 0 0 auto;
}

.media-folder-browser__toolbar {
  min-height: 42px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--console-border);
}

.media-folder-browser__path,
.media-folder-browser__tools {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.media-folder-browser__path {
  flex: 1 1 auto;
  overflow: hidden;
  white-space: nowrap;
}

.media-folder-browser__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.media-folder-browser__current-folder {
  display: grid;
  gap: 1px;
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
}

.media-folder-browser__current-folder strong {
  max-width: min(38vw, 360px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-folder-browser__current-folder span {
  overflow: hidden;
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
}

.media-folder-browser__crumb span {
  display: block;
  max-width: min(18vw, 180px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-folder-browser__path strong,
.media-folder-browser__section-heading strong {
  color: var(--console-text);
  font-size: 15px;
  font-weight: 600;
}

.media-folder-browser__crumb {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  color: var(--console-primary-strong);
  background: transparent;
  cursor: pointer;
  font-size: 13px;
}

button.media-folder-browser__crumb:hover {
  color: var(--console-primary-strong);
  text-decoration: underline;
}

.media-folder-browser__separator {
  color: var(--console-text-secondary);
  font-size: 11px;
}

.media-folder-browser__tools :deep(.ant-input-search) {
  width: 240px;
  flex: 0 1 240px;
  min-width: 120px;
}

.media-folder-browser__root {
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}

.media-folder-browser__search-results {
  display: flex;
  height: min(60vh, 600px);
  min-height: 280px;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 10px;
  padding: 2px;
  border-bottom: 1px solid var(--console-border);
}

.media-folder-browser__root {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  padding: 2px;
  overflow-y: auto;
}

.media-folder-browser__section-heading {
  align-items: flex-start;
}

.media-folder-browser__section-heading > div {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.media-folder-browser__section-heading span {
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.media-folder-browser__section-heading--system {
  margin-top: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--console-border);
}

.media-folder-browser__folder-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.media-folder-layout {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  gap: 12px;
  overflow: hidden;
}

.media-folder-sidebar {
  display: flex;
  width: 236px;
  min-width: 0;
  min-height: 0;
  flex: 0 0 236px;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
  transition: width 0.16s ease, flex-basis 0.16s ease;
}

.media-folder-sidebar.is-collapsed {
  width: 46px;
  flex-basis: 46px;
}

.media-folder-sidebar__header {
  display: flex;
  min-height: 42px;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  padding: 4px 6px 4px 10px;
  border-bottom: 1px solid var(--console-border);
}

.media-folder-sidebar.is-collapsed .media-folder-sidebar__header {
  justify-content: center;
  padding-inline: 2px;
}

.media-folder-sidebar__header > .anticon {
  color: var(--console-primary-strong);
}

.media-folder-sidebar__header strong {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  color: var(--console-text);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-folder-sidebar__header > span {
  color: var(--console-text-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.media-folder-sidebar__list {
  display: flex;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 6px;
  scrollbar-width: thin;
}

.media-folder-sidebar__item {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 54px;
  flex: 0 0 auto;
  align-items: center;
  gap: 9px;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--console-text);
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.media-folder-sidebar__item:hover,
.media-folder-sidebar__item:focus-visible {
  border-color: var(--console-border);
  background: var(--console-surface-hover);
  outline: none;
}

.media-folder-sidebar__item > .anticon {
  flex: 0 0 18px;
  color: var(--console-primary-strong);
  font-size: 16px;
}

.media-folder-sidebar__item-text {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.media-folder-sidebar__item-text strong {
  display: -webkit-box;
  overflow: hidden;
  color: var(--console-text);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.media-folder-sidebar__item-text small {
  color: var(--console-text-secondary);
  font-size: 11px;
  line-height: 1.3;
}

.media-folder-sidebar__item.is-collapsed {
  width: 34px;
  height: 38px;
  min-height: 38px;
  justify-content: center;
  margin-inline: auto;
  padding: 0;
}

.media-folder-content {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
  overflow: hidden;
}

.media-folder-content__empty {
  display: flex;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.media-folder-browser__empty {
  padding: 20px 0;
  border: 1px dashed var(--console-border);
  border-radius: 8px;
}

.media-folder-browser__selection-heading {
  min-height: 34px;
  padding: 0 2px;
}

.media-folder-browser__selection-scope {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.media-folder-browser__selection-heading :deep(.media-batch-actions) {
  margin-left: auto;
}

@media (max-width: 900px) {
  .media-folder-sidebar {
    max-height: min(52vh, 460px);
  }

  .media-folder-browser__path {
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .media-folder-browser__current-folder {
    flex: 0 0 auto;
  }

  .media-folder-browser__toolbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .media-folder-browser__tools {
    width: 100%;
    flex-wrap: wrap;
  }

  .media-folder-browser__path {
    width: 100%;
  }

  .media-folder-browser__tools :deep(.ant-input-search) {
    width: auto;
    flex: 1;
  }

  .media-folder-browser__folder-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .media-folder-card {
    min-height: 100px;
    padding: 12px;
  }

  .media-folder-card__icon {
    width: 32px;
    height: 32px;
    flex-basis: 32px;
    font-size: 17px;
  }

  .media-folder-card__arrow {
    display: none;
  }

  .media-folder-browser__selection-heading {
    align-items: stretch;
    flex-wrap: wrap;
    gap: 6px;
  }

  .media-folder-browser__selection-scope {
    justify-content: space-between;
  }

  .media-folder-browser__selection-heading :deep(.media-batch-actions) {
    width: 100%;
    margin-left: 0;
  }
}

@media (max-width: 420px) {
  .media-folder-browser__new-folder-label,
  .media-folder-browser__upload-label {
    display: none;
  }

  .media-folder-browser__actions :deep(.ant-btn) {
    width: 34px;
    padding-inline: 0;
  }

  .media-folder-browser__folder-grid {
    grid-template-columns: 1fr;
  }

}
</style>
