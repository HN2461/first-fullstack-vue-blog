<template>
  <section class="inventory-panel">
    <div class="media-inventory__modal-title">
      <span>扫描未登记资源</span>
      <a-tooltip title="查看扫描规则">
        <a-button type="text" size="small" aria-label="查看扫描未登记资源说明" @click="guideVisible = true">
          <template #icon><QuestionCircleOutlined /></template>
        </a-button>
      </a-tooltip>
    </div>
    <div class="media-inventory">
      <div class="media-inventory__toolbar">
        <a-input-search
          v-model:value="keyword"
          allow-clear
          placeholder="搜索路径或文件名"
          class="media-inventory__search"
          @search="reload"
        />
        <a-select
          v-model:value="fileClass"
          allow-clear
          show-search
          placeholder="类型"
          class="media-inventory__type"
          :options="fileClassOptions"
          option-filter-prop="label"
          @change="reload"
        />
        <a-select v-model:value="source" show-search option-filter-prop="label" allow-clear class="media-inventory__type" placeholder="来源目录" :options="sources" @change="reload" />
        <a-select v-model:value="protection" show-search option-filter-prop="label" allow-clear class="media-inventory__type" placeholder="保护状态"
          :options="[{ value: 'protected', label: '受保护' }, { value: 'registerable', label: '可登记' }]" @change="reload" />
        <a-checkbox v-model:checked="suspectOnly" @change="reload">
          只看疑似测试资源
        </a-checkbox>
        <a-button :loading="loading" @click="reload">
          <template #icon><ReloadOutlined /></template>
          重新扫描
        </a-button>
        <a-button v-if="filtered" type="link" @click="resetFilters">重置全部</a-button>
      </div>

      <div class="media-inventory__summary">
        <span>未登记 {{ pageState.total }} 个</span>
        <span>可登记 {{ pageState.registerableCount }} 个</span>
        <span>受保护 {{ pageState.protectedCount }} 个</span>
        <span>可清理旧头像 {{ pageState.unreferencedAvatarCount }} 个</span>
        <span>合计 {{ formatFileSize(totalSize) }}</span>
        <span class="media-inventory__path">扫描范围：上传存储目录</span>
      </div>

      <div v-if="selectedRowKeys.length > 0" class="media-inventory__batch">
        <span>已选择 {{ selectedRowKeys.length }} 个资源</span>
        <a-space>
          <a-button size="small" @click="clearSelection">取消选择</a-button>
          <a-popconfirm title="仅登记已确认由本人上传的文件，归属未知或属于其他成员时请取消。" ok-text="确认属于本人并登记" @confirm="registerSelected">
            <a-button type="primary" size="small" :loading="registering">登记选中</a-button>
          </a-popconfirm>
        </a-space>
      </div>

      <a-alert v-if="scanError" type="error" :message="scanError" show-icon>
        <template #action><a-button size="small" @click="reload">重试</a-button></template>
      </a-alert>
      <div v-else-if="!loading && !items.length" class="report-empty" role="status">
        <FolderOpenOutlined />
        <strong>{{ filtered ? '没有匹配结果' : '未发现未登记资源' }}</strong>
        <span>{{ filtered ? '请更换目录、名称或状态。' : '需要核对新文件时可重新扫描。' }}</span>
        <a-button v-if="filtered" @click="resetFilters">清除筛选</a-button>
      </div>
      <MediaInventoryList v-else
        :items="items"
        :loading="loading"
        :selected-keys="selectedRowKeys"
        @selection-change="handleSelectionChange"
        @select-all="handleSelectAll"
        @open-detail="openDetail"
      />

      <a-pagination
        v-if="pageState.total > 10"
        class="media-inventory__pagination"
        responsive
        :current="pageState.current"
        :page-size="pageState.pageSize"
        :total="pageState.total"
        :show-total="(total) => `共 ${total} 个`"
        show-size-changer
        :page-size-options="['10', '20', '50', '100']"
        @change="handlePageChange"
      />
    </div>

    <div class="media-inventory__footer">
      <a-popconfirm
        title="清理当前筛选范围内疑似测试且未登记的上传文件？受保护文件会跳过，此操作无法恢复。"
        ok-text="确认清空"
        cancel-text="取消"
        ok-type="danger"
        @confirm="clearSuspected"
      >
        <a-button danger :disabled="!canAct || suspectedCount === 0" :loading="clearing">
          清空疑似测试资源
        </a-button>
      </a-popconfirm>
      <a-popconfirm
        title="只会清理 avatars/ 目录中未登记且当前没有任何业务引用的头像；仍被账号资料使用的头像会跳过。此操作不可恢复。"
        ok-text="清理旧头像"
        cancel-text="取消"
        ok-type="danger"
        @confirm="clearUnreferencedAvatars"
      >
        <a-button danger :disabled="!canAct || pageState.unreferencedAvatarCount === 0" :loading="clearingAvatars">
          清理未引用旧头像
        </a-button>
      </a-popconfirm>
      <a-popconfirm
        title="将当前筛选下可登记文件全部登记到本人名下？有任何未知归属或他人文件时请取消，改用逐项确认。"
        ok-text="确认全部属于本人"
        cancel-text="取消"
        @confirm="registerAll"
      >
        <a-button type="primary" :disabled="!canAct || pageState.registerableCount === 0" :loading="registering">
          登记当前全部
        </a-button>
      </a-popconfirm>
    </div>
  </section>

  <MediaInventoryDetailModal v-model:open="detailVisible" :record="detailRecord" />
  <MediaGuideModal v-model:open="guideVisible" topic="inventory" />
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { FolderOpenOutlined, QuestionCircleOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { clearSuspectedUntrackedAdminMedia, clearUnreferencedAvatarAdminMedia, listUnregisteredAdminMedia, registerUntrackedAdminMedia } from '@/services/admin'
import MediaInventoryDetailModal from './MediaInventoryDetailModal.vue'
import MediaGuideModal from './MediaGuideModal.vue'
import MediaInventoryList from './MediaInventoryList.vue'

const props = defineProps({
  open: { type: Boolean, default: false }
})

const emit = defineEmits(['update:open', 'changed'])

const loading = ref(false)
const scanError = ref('')
const registering = ref(false)
const clearing = ref(false)
const clearingAvatars = ref(false)
const keyword = ref('')
const fileClass = ref(undefined)
const suspectOnly = ref(false)
const protection = ref()
const source = ref()
const sources = Object.entries({
  avatar: '用户头像', resume: '简历照片', discussion: '讨论附件', articleSnapshot: '文章快照',
  media: '媒体上传', test: '测试目录', upload: '其他目录', protectedFeedback: '意见反馈', protectedVault: '历史受保护目录'
}).map(([value, label]) => ({ value, label }))
const items = ref([])
const selectedRowKeys = ref([])
let scanVersion = 0
const totalSize = ref(0)
const detailVisible = ref(false)
const detailRecord = ref(null)
const guideVisible = ref(false)
const pageState = ref({
  current: 1,
  pageSize: 20,
  total: 0,
  registerableCount: 0,
  protectedCount: 0,
  suspectedTestCount: 0,
  unreferencedAvatarCount: 0
})

const suspectedCount = computed(() => pageState.value.suspectedTestCount)
// 输入框内的关键词可能还没有提交，批量操作只能作用于屏幕上已核对的搜索范围。
const scannedKeyword = ref('')
const canAct = computed(() => !loading.value && !scanError.value && !registering.value && !clearing.value &&
  !clearingAvatars.value && keyword.value === scannedKeyword.value)
const filtered = computed(() => Boolean(source.value || protection.value || keyword.value || fileClass.value || suspectOnly.value))

function resetFilters() {
  keyword.value = ''
  fileClass.value = undefined
  suspectOnly.value = false
  protection.value = undefined
  source.value = undefined
  reload()
}

const fileClassOptions = [
  { label: '图片', value: 'image' },
  { label: '代码', value: 'code' },
  { label: '文档', value: 'document' },
  { label: '压缩包', value: 'archive' },
  { label: '其他', value: 'other' }
]

watch(
  () => props.open,
  (visible) => {
    if (visible) {
      reload()
    } else {
      scanVersion += 1
      loading.value = false
      clearSelection()
    }
  },
  { immediate: true }
)

async function reload() {
  pageState.value.current = 1
  await loadItems()
}

async function loadItems() {
  // 批量登记只处理当前页，翻页或重新筛选后不能保留上一页的选择和迟到结果。
  scanError.value = ''
  const current = ++scanVersion
  const submittedKeyword = keyword.value
  clearSelection()
  loading.value = true
  try {
    const result = await listUnregisteredAdminMedia({
      source: source.value, protection: protection.value,
      page: pageState.value.current,
      pageSize: pageState.value.pageSize,
      keyword: keyword.value || undefined,
      fileClass: fileClass.value || undefined,
      suspectOnly: suspectOnly.value || undefined
    })
    if (current !== scanVersion || !props.open) return
    scannedKeyword.value = submittedKeyword
    const lastPage = Math.max(1, Math.ceil(result.total / pageState.value.pageSize))
    if (pageState.value.current > lastPage) {
      pageState.value.current = lastPage
      return loadItems()
    }
    items.value = result.items
    pageState.value.total = result.total
    pageState.value.registerableCount = result.registerableCount || 0
    pageState.value.protectedCount = result.protectedCount || 0
    pageState.value.suspectedTestCount = result.suspectedTestCount || 0
    pageState.value.unreferencedAvatarCount = result.unreferencedAvatarCount || 0
    totalSize.value = result.totalSize || 0
  } catch (error) {
    if (current !== scanVersion || !props.open) return
    scanError.value = error.message || '未登记资源扫描失败'
    items.value = []
    Object.assign(pageState.value, { total: 0, registerableCount: 0, unreferencedAvatarCount: 0, suspectedTestCount: 0, protectedCount: 0 })
    totalSize.value = 0
  } finally {
    if (current === scanVersion) loading.value = false
  }
}

function handlePageChange(page, pageSize) {
  pageState.value.current = page || 1
  pageState.value.pageSize = pageSize || 20
  loadItems()
}

function handleSelectionChange({ id, checked }) {
  const nextKeys = new Set(selectedRowKeys.value)
  if (checked) {
    nextKeys.add(id)
  } else {
    nextKeys.delete(id)
  }
  selectedRowKeys.value = [...nextKeys]
}

function handleSelectAll(checked) {
  const selectableIds = items.value
    .filter((item) => item.registerable)
    .map((item) => item.id)
  const nextKeys = new Set(selectedRowKeys.value)
  selectableIds.forEach((id) => {
    if (checked) {
      nextKeys.add(id)
    } else {
      nextKeys.delete(id)
    }
  })
  selectedRowKeys.value = [...nextKeys]
}

function clearSelection() {
  selectedRowKeys.value = []
}

function openDetail(record) {
  detailRecord.value = record
  detailVisible.value = true
}

function getSelectedItems() {
  const selectedSet = new Set(selectedRowKeys.value)
  return items.value.filter((item) => (
    selectedSet.has(item.id) && item.registerable
  ))
}

async function registerSelected() {
  const selectedItems = getSelectedItems()
  if (selectedItems.length === 0) {
    message.warning('请选择要登记的资源')
    return
  }

  await registerResources({
    mode: 'selected',
    items: selectedItems.map((item) => ({ relativePath: item.relativePath }))
  })
}

async function registerAll() {
  if (!canAct.value) return
  await registerResources({
    mode: 'all',
    source: source.value, protection: protection.value,
    keyword: keyword.value || undefined,
    fileClass: fileClass.value || undefined,
    suspectOnly: suspectOnly.value || undefined
  })
}

async function registerResources(payload) {
  registering.value = true
  try {
    const result = await registerUntrackedAdminMedia(payload)
    message.success(`已登记 ${result.createdCount} 个资源`)
    if (result.skippedCount > 0) {
      message.info(`另有 ${result.skippedCount} 个资源未登记，请查看业务专用目录或已登记提示`)
    }
    clearSelection()
    emit('changed')
    await loadItems()
  } catch (error) {
    message.error(error.message || '资源登记失败')
  } finally {
    registering.value = false
  }
}

async function clearSuspected() {
  if (!canAct.value) return
  clearing.value = true
  try {
    const result = await clearSuspectedUntrackedAdminMedia({
      source: source.value, protection: protection.value,
      keyword: keyword.value || undefined,
      fileClass: fileClass.value || undefined
    })
    message.success(`已清理 ${result.deletedCount} 个疑似测试资源`)
    clearSelection()
    emit('changed')
    await reload()
  } catch (error) {
    message.error(error.message || '疑似测试资源清理失败')
  } finally {
    clearing.value = false
  }
}

async function clearUnreferencedAvatars() {
  if (!canAct.value) return
  clearingAvatars.value = true
  try {
    const result = await clearUnreferencedAvatarAdminMedia({
      source: source.value, protection: protection.value,
      keyword: keyword.value || undefined,
      fileClass: fileClass.value || undefined,
      suspectOnly: suspectOnly.value || undefined
    })
    message.success(`已清理 ${result.deletedCount} 个未引用旧头像`)
    if (result.skippedCount > 0) {
      message.info(`另有 ${result.skippedCount} 个头像因仍有业务引用而跳过`)
    }
    clearSelection()
    emit('changed')
    await reload()
  } catch (error) {
    message.error(error.message || '旧头像清理失败')
  } finally {
    clearingAvatars.value = false
  }
}

function formatFileSize(size = 0) {
  if (size >= 1024 * 1024) {
    return `${(size / 1024 / 1024).toFixed(1)} MB`
  }
  if (size >= 1024) {
    return `${(size / 1024).toFixed(1)} KB`
  }
  return `${size} B`
}

</script>

<style scoped>
.inventory-panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: 12px;
  height: 100%;
  min-height: 280px;
}
.media-inventory {
  display: grid;
  /* 限定隐式列的最小宽度，防止统计、分页或长文件名把整个工作区横向撑开。 */
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  gap: 12px;
  min-width: 0;
  min-height: 0;
  max-height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
  scrollbar-width: thin;
}

.media-inventory__modal-title {
  display: flex;
  align-items: center;
  gap: 2px;
}

.media-inventory__toolbar,
.media-inventory__batch,
.media-inventory__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  min-width: 0;
  gap: 12px;
}

.media-inventory__toolbar {
  justify-content: flex-start;
}

.media-inventory__search {
  width: 240px;
}

.media-inventory__type {
  width: 132px;
}

.media-inventory__summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 14px;
  min-width: 0;
  color: var(--console-text-secondary);
  font-size: 13px;
}

.media-inventory__path {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
}

.media-inventory__batch {
  min-height: 42px;
  padding: 8px 12px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
  color: var(--console-text);
}

.media-inventory__footer {
  justify-content: flex-end;
  padding-top: 2px;
}

.media-inventory__footer :deep(.ant-btn) {
  margin-inline-start: 0;
}

.media-inventory__pagination {
  justify-self: end;
  display: flex;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
  row-gap: 6px;
}

@media (max-width: 760px) {
  .media-inventory {
    gap: 10px;
    max-height: 70dvh;
  }

  .media-inventory__toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 108px;
    gap: 8px;
  }

  .media-inventory__search,
  .media-inventory__type {
    width: 100%;
    min-width: 0;
  }

  .media-inventory__summary {
    font-size: 12px;
    column-gap: 10px;
  }

  .media-inventory__path {
    flex: 0 0 100%;
    text-align: left;
  }

  .media-inventory__batch {
    gap: 6px;
    padding: 6px 8px;
    font-size: 12px;
  }

  .media-inventory__pagination {
    justify-content: center;
    justify-self: center;
  }

  .media-inventory__pagination :deep(.ant-pagination-options) {
    display: inline-block;
    margin-inline-start: 0;
  }
}

@media (max-width: 640px) {
  .media-inventory__footer {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .media-inventory__footer :deep(.ant-btn) {
    width: 100%;
    min-height: 34px;
    height: auto;
    white-space: normal;
    padding-inline: 4px;
    font-size: 13px;
  }
}

@media (max-width: 360px) {
  .media-inventory__toolbar {
    grid-template-columns: minmax(0, 1fr) 92px;
  }

  .media-inventory__toolbar :deep(.ant-btn) {
    padding-inline: 4px;
  }

  .media-inventory__toolbar :deep(.ant-checkbox-wrapper) {
    font-size: 12px;
  }
}
</style>
