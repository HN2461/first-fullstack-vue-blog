<template>
  <div class="media-category-manager">
    <MediaCategoryTree
      ref="categoryTree"
      :categories="categories"
      :current-user-id="currentUserId"
      :selected-id="selectedCategoryId"
      :can-create-child="canCreateChild"
      @select="selectCategory"
      @create="startCreate"
      @guide="emit('guide')"
    >
      <template #tools><slot name="tools" /></template>
    </MediaCategoryTree>

    <section
      ref="detailPane"
      class="media-category-manager__detail-pane"
      :class="{ 'is-form': formMode }"
      aria-label="文件夹详情"
      tabindex="0"
    >
      <template v-if="formMode">
        <div class="media-category-manager__detail-header">
          <div>
            <strong>{{ formMode === 'edit' ? '编辑文件夹' : (draft.parentId ? '新建子文件夹' : '新建顶层文件夹') }}</strong>
            <span v-if="draft.parentId">位置：{{ draftParentPath }} · 最多三级</span>
            <span v-else>{{ formMode === 'edit' ? '位置：根目录' : '将在根目录新建文件夹' }}</span>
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
          <div class="media-category-manager__selected-title" :class="'is-' + selectedKind">
            <LockOutlined v-if="selectedKind === 'vault'" aria-hidden="true" />
            <SettingOutlined v-else-if="selectedKind === 'system'" aria-hidden="true" />
            <FolderOpenOutlined v-else aria-hidden="true" />
            <div>
              <strong>{{ selectedCategory.name }}</strong>
              <span v-if="selectedCategory.parentId">{{ getMediaCategoryPath(selectedCategory, categories) }}</span>
            </div>
          </div>
          <a-tag v-if="selectedKind === 'vault'" class="media-category-manager__vault-badge" :bordered="false">密码保护</a-tag>
          <a-tag v-else-if="selectedCategory.virtual" :bordered="false" color="orange">待归档</a-tag>
          <a-tag v-else-if="selectedKind === 'builtin'" :bordered="false" color="cyan">内置 · 只读</a-tag>
          <a-tag v-else-if="selectedKind === 'system'" :bordered="false">系统分类 · 只读</a-tag>
          <a-tag v-else :bordered="false" color="blue">自定义分类</a-tag>
        </div>
        <p class="media-category-manager__description">
          {{ selectedCategory.description || defaultDescription[selectedKind] }}
        </p>
        <dl class="media-category-manager__stats">
          <div><dt>资源</dt><dd>{{ selectedCategory.count || 0 }}</dd></div>
          <div v-if="['custom', 'builtin'].includes(selectedKind)"><dt>子文件夹</dt><dd>{{ selectedCategory.childCount || 0 }}</dd></div>
          <div v-if="selectedCategory.ownerName"><dt>所属用户</dt><dd>{{ selectedCategory.ownerName }}</dd></div>
        </dl>
        <div class="media-category-manager__detail-actions">
          <a-button v-if="canView && !selectedCategory.virtual && selectedKind !== 'vault'" @click="emit('browse', selectedCategory)">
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
        <span>选择文件夹查看详情，或新建顶层文件夹。</span>
        <a-button type="primary" @click="startCreate()">
          <template #icon><PlusOutlined /></template>
          新建顶层文件夹
        </a-button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  DeleteOutlined,
  EditOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  LockOutlined,
  PlusOutlined,
  SettingOutlined
} from '@ant-design/icons-vue'
import MediaCategoryTree from './MediaCategoryTree.vue'
import {
  getMediaCategoryKind,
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
const categoryTree = ref(null)
const detailPane = ref(null)
const formMode = ref('')
const editingCategoryId = ref('')
const draft = ref({ name: '', description: '', parentId: null })
const pendingSave = ref(null)
const defaultDescription = {
  custom: '个人资源文件夹。',
  builtin: '随项目版本发布的只读原件。',
  system: '由对应业务上传和维护。',
  vault: '需要本人验证密码后才能访问的私有资源空间。'
}

const children = computed(() => props.categories.filter((item) => String(item.parentId || '') === selectedCategoryId.value && item.parentId))
const selectedCategory = computed(() => props.categories.find((item) => String(item.id) === selectedCategoryId.value) || null)
const selectedKind = computed(() => getMediaCategoryKind(selectedCategory.value))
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

// 从很长的子目录列表切换到新详情或表单时，避免沿用上一个目录的滚动位置。
watch([selectedCategoryId, formMode], () => {
  if (detailPane.value) detailPane.value.scrollTop = 0
})

function selectChild(id) {
  selectCategory(id)
  categoryTree.value?.reveal(id)
}

watch(() => props.initialParentId, (parentId) => {
  selectedCategoryId.value = String(parentId || '')
  if (parentId) startCreate(parentId)
  else cancelForm()
}, { immediate: true })

watch(() => props.saveVersion, (value, previous) => {
  if (value === previous || !pendingSave.value) return
  const saved = pendingSave.value
  const category = saved.id
    ? props.categories.find((item) => String(item.id) === saved.id)
    : props.categories.find((item) => item.name === saved.name &&
      String(item.parentId || '') === String(saved.parentId || '') &&
      String(item.owner || '') === String(props.currentUserId))
  selectedCategoryId.value = String(category?.id || saved.parentId || '')
  categoryTree.value?.reveal(selectedCategoryId.value)
  pendingSave.value = null
  cancelForm()
})

watch(() => props.categories, () => {
  if (selectedCategoryId.value && !selectedCategory.value && !formMode.value) selectedCategoryId.value = ''
})

function hasChildren(category) {
  return props.categories.some((item) => String(item.parentId || '') === String(category.id))
}

function canEdit(category) {
  return Boolean(category?.id) && !category.virtual && getMediaCategoryKind(category) === 'custom' &&
    String(category.owner || '') === String(props.currentUserId)
}

function canCreateChild(category) {
  return canEdit(category) && parentOptions.value.some((item) => String(item.value) === String(category.id))
}

function canDelete(category) {
  return canEdit(category) && !hasChildren(category)
}

function selectCategory(id) {
  if (formMode.value || props.submitting) return
  selectedCategoryId.value = String(id || '')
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
  if (nextParentId) categoryTree.value?.reveal(nextParentId)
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
  if (value) categoryTree.value?.reveal(value)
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
  /* 浅色主题的强调色用于图标时偏亮，混入当前主题正文色保证密码箱标记清晰。 */
  --category-vault-ink: color-mix(in srgb, var(--accent-color) 45%, var(--console-text));
  --category-vault-bg: color-mix(in srgb, var(--accent-color) 12%, transparent);
  display: grid;
  height: 100%;
  min-height: 0;
  grid-template-columns: clamp(280px, 34%, 420px) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
}

.media-category-manager__detail-pane {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  padding: 20px 24px;
  background: var(--console-surface);
  scrollbar-width: thin;
}

.media-category-manager__detail-pane:focus-visible {
  outline: 2px solid var(--console-primary);
  outline-offset: -2px;
}

.media-category-manager__detail-pane > * {
  flex-shrink: 0;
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

.media-category-manager__selected-title.is-system > .anticon {
  color: var(--console-text-secondary);
}

.media-category-manager__selected-title.is-vault > .anticon {
  color: var(--category-vault-ink);
}

.media-category-manager__detail-header > .ant-tag {
  flex: none;
  margin-inline-end: 0;
}

.media-category-manager__detail-header > .media-category-manager__vault-badge {
  color: var(--category-vault-ink);
  background: var(--category-vault-bg);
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

.media-category-manager__detail-header > div > span:not(.anticon),
.media-category-manager__selected-title > div > span {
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
  min-width: min(100%, 100px);
  max-width: 100%;
  overflow-wrap: anywhere;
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
  flex-wrap: wrap;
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
  flex: 1 0 auto;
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

@media (max-width: 768px) {
  .media-category-manager {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: clamp(144px, 40%, 320px) minmax(0, 1fr);
  }

  .media-category-manager__detail-pane {
    padding: 16px;
  }

  .media-category-manager__stats > div {
    min-width: 84px;
    padding-inline: 10px;
  }
}
</style>
