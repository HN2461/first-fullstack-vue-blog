<template>
  <div class="media-trash">
    <BlogTable
      ref="tableRef"
      :api-fn="loadTrash"
      :columns="columns"
      :auto-load="open"
      :page-size="10"
      :page-sizes="['10', '20', '50']"
      :scroll="{ x: 950 }"
      :row-selection="trashRowSelection"
      height="100%"
      :params="filters"
      empty-text="回收站暂无媒体资源"
      @selection-change="handleSelectionChange"
    >
      <template #toolbar>
        <div class="media-trash__toolbar">
          <div class="media-trash__context">
            <strong>资源回收站</strong>
            <a-tooltip title="仅展示有权恢复的资源。密码箱需先在媒体资产验证，验证到期自动隐藏。清空仅处理普通范围。">
              <QuestionCircleOutlined aria-label="查看回收站规则" />
            </a-tooltip>
            <span>{{ trashTotal }} 个 · {{ formatFileSize(bytes) }}</span>
            <a-tag v-if="vaultUnlocked" color="orange">含本人密码箱</a-tag>
            <a-tag v-if="selectedTrashKeys.length" :bordered="false" color="blue">
              已选择 {{ selectedTrashKeys.length }} 个
            </a-tag>
          </div>
          <a-space wrap>
            <a-button
              size="small"
              :disabled="selectedTrashKeys.length === 0"
              @click="handleBatchRestoreTrash"
            >
              <template #icon><ReloadOutlined /></template>
              批量恢复
            </a-button>
            <a-button
              size="small"
              danger
              :disabled="selectedTrashKeys.length === 0"
              @click="handleBatchPermanentDelete"
            >
              <template #icon><DeleteOutlined /></template>
              批量彻底删除
            </a-button>
            <a-button v-if="!filtered" size="small" danger :disabled="trashTotal === 0" @click="handleEmptyTrash">
              <template #icon><DeleteOutlined /></template>
              清空普通资源
            </a-button>
          </a-space>
        </div>
        <div class="trash-filters">
          <a-input-search v-model:value="keyword" allow-clear placeholder="搜索文件名或分类" />
          <a-input v-model:value="category" allow-clear placeholder="原分类名称" />
          <a-select v-model:value="fileClass" show-search option-filter-prop="label" allow-clear placeholder="文件类型" :options="types" />
          <ResponsiveDateRange v-model:value="range" :placeholder="['删除开始日期','结束日期']" />
          <a-select v-model:value="sort" show-search option-filter-prop="label" :options="sorts" />
          <a-button v-if="filtered" type="link" @click="reset">重置全部</a-button>
        </div>
      </template>
      <template #empty>
        <div role="status">
          <DeleteOutlined />
          <p>{{ filtered ? '没有匹配结果，请调整筛选条件' : '回收站为空，删除的资源可在此恢复' }}</p>
          <a-button v-if="filtered" @click="reset">清除筛选</a-button>
        </div>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'asset'">
          <div class="media-trash-file">
            <a-button type="link" size="small" :title="record.originalName" @click="detail = record">{{ record.originalName }}</a-button>
            <a-tag v-if="record.missingFolder" color="orange">原分类已移除</a-tag>
            <span>{{ record.categoryPath || record.category || '未分类' }} · {{ formatFileSize(record.size) }}</span>
          </div>
        </template>
        <template v-else-if="column.key === 'deletedAt'">
          <span class="media-time">{{ formatDate(record.deletedAt) }}</span>
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space size="small">
            <a-button type="link" size="small" @click="handleRestoreTrash(record)">
              <template #icon><ReloadOutlined /></template>
              恢复
            </a-button>
            <a-button type="link" size="small" danger @click="handlePermanentDelete(record)">
              <template #icon><DeleteOutlined /></template>
              彻底删除
            </a-button>
          </a-space>
        </template>
      </template>
    </BlogTable>
  </div>
  <a-modal :open="Boolean(detail)" title="已删除资源详情" :footer="null" :body-style="{ maxHeight: '62vh', overflowY: 'auto', overflowWrap: 'anywhere' }" @cancel="detail = null">
    <template v-if="detail">
      <p>{{ detail.originalName }} · {{ formatFileSize(detail.size) }}</p>
      <p>原分类　{{ detail.categoryPath }}</p>
      <p>删除人　{{ detail.deletedByName }}　{{ formatDate(detail.deletedAt) }}</p>
      <p>删除原因　{{ detail.deletionReason }}</p>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import ResponsiveDateRange from '@/components/ResponsiveDateRange.vue'
import { DeleteOutlined, ReloadOutlined, QuestionCircleOutlined } from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import {
  batchPermanentDeleteAdminMedia,
  batchRestoreAdminMedia,
  emptyMediaTrash,
  listTrashMedia,
  permanentDeleteAdminMedia,
  restoreAdminMedia
} from '@/services/admin'
import { useAdminActions } from '@/composables/useAdminUi'
import { useMediaConfirm } from './useMediaConfirm'

const props = defineProps({
  open: { type: Boolean, default: false },
  vaultUnlocked: { type: Boolean, default: false }
})

const emit = defineEmits(['update:open', 'changed'])

const tableRef = ref(null)
const selectedTrashKeys = ref([])
const trashTotal = ref(0)
const bytes = ref(0)
const detail = ref(null)
const keyword = ref('')
const category = ref('')
const range = ref()
const fileClass = ref()
const sort = ref('time')
const types = Object.entries({ image: '图片', code: '代码', document: '文档', archive: '压缩包', other: '其他' }).map(([value, label]) => ({ value, label }))
const sorts = [{ label: '最近删除', value: 'time' }, { label: '最大文件', value: 'size' }]
const filtered = computed(() => Boolean(keyword.value || category.value || range.value?.length || fileClass.value))
const filters = computed(() => ({
  keyword: keyword.value.trim() || undefined, category: category.value.trim() || undefined,
  start: range.value?.[0]?.startOf('day').toISOString(), end: range.value?.[1]?.endOf('day').toISOString(),
  fileClass: fileClass.value, sort: sort.value
}))

function reset() {
  keyword.value = ''
  category.value = ''
  range.value = undefined
  fileClass.value = undefined
  sort.value = 'time'
}
let requestVersion = 0
let latestTask = Promise.resolve({ items: [], total: 0 })
let disposed = false
const { runAction } = useAdminActions()
const { confirmAction, cancelConfirmations } = useMediaConfirm()

const columns = [
  {
    title: '文件',
    key: 'asset',
    width: 300,
    ellipsis: true
  },
  {
    title: '删除人', dataIndex: 'deletedByName', key: 'deletedByName', width: 125, ellipsis: true
  },
  {
    title: '删除原因', dataIndex: 'deletionReason', key: 'deletionReason', width: 160, ellipsis: true
  },
  {
    title: '删除时间',
    key: 'deletedAt',
    width: 180,
    align: 'center'
  },
  {
    title: '操作',
    key: 'action',
    width: 180,
    align: 'center',
    fixed: 'right'
  }
]

const trashRowSelection = computed(() => ({
  fixed: true,
  selectedRowKeys: selectedTrashKeys.value
}))

watch(
  () => props.open,
  (visible) => {
    cancelConfirmations()
    requestVersion += 1
    latestTask = Promise.resolve({ items: [], total: 0 })
    selectedTrashKeys.value = []
    if (!visible) return
    tableRef.value?.reload?.()
  }
)

function loadTrash(params = {}) {
  selectedTrashKeys.value = []
  const current = ++requestVersion
  // 未验证时不把密码箱占位项混进可恢复、可删除的回收站选择范围。
  const task = listTrashMedia({ ...params, workspace: props.vaultUnlocked ? 'all' : 'folders' }).then((result) => {
    if (disposed || !props.open) return { items: [], total: 0 }
    if (current !== requestVersion) return latestTask
    bytes.value = result.bytes || 0
    trashTotal.value = result.total || 0
    return result
  }).catch((error) => {
    if (disposed || !props.open) return { items: [], total: 0 }
    if (current !== requestVersion) return latestTask
    throw error
  })
  latestTask = task
  return task
}

onUnmounted(() => {
  cancelConfirmations()
  disposed = true
  requestVersion += 1
})

function handleSelectionChange(keys) {
  selectedTrashKeys.value = keys
}

function refreshTrash(resetPage = false) {
  if (resetPage) {
    tableRef.value?.reload?.()
    return
  }
  tableRef.value?.refresh?.()
}

function notifyChanged(resetPage = false) {
  emit('changed')
  refreshTrash(resetPage)
}

function handleTrashConflict(error) {
  if (disposed || !props.open || !['MEDIA_NOT_IN_TRASH', 'MEDIA_BATCH_CHANGED', 'MEDIA_NOT_FOUND'].includes(error.code)) return
  // 其他窗口已恢复或清理文件，旧的确认框和选择不能继续使用。
  cancelConfirmations()
  selectedTrashKeys.value = []
  notifyChanged(true)
}

function handleRestoreTrash(record) {
  confirmAction({
    title: '恢复媒体文件',
    content: `确认恢复「${record.originalName}」到媒体库？${record.missingFolder ? '原目录不存在，自建素材将归入上传人的未分类。' : ''}`,
    okText: '恢复',
    async onOk() {
      await runAction(() => restoreAdminMedia(record.id), {
        successMessage: '媒体文件已恢复',
        errorMessage: '恢复失败',
        onSuccess: () => {
          selectedTrashKeys.value = selectedTrashKeys.value.filter((id) => id !== record.id)
          notifyChanged()
        }
      })
    }
  }).catch(() => {})
}

function handlePermanentDelete(record) {
  confirmAction({
    title: '彻底删除媒体文件',
    content: `彻底删除「${record.originalName}」会同步删除数据库记录和服务器磁盘文件，无法恢复。`,
    okText: '彻底删除',
    okType: 'danger',
    async onOk() {
      await runAction(() => permanentDeleteAdminMedia(record.id), {
        successMessage: '媒体文件已彻底删除',
        errorMessage: '彻底删除失败',
        onError: handleTrashConflict,
        onSuccess: () => {
          selectedTrashKeys.value = selectedTrashKeys.value.filter((id) => id !== record.id)
          notifyChanged()
        }
      })
    }
  }).catch(() => {})
}

function handleBatchRestoreTrash() {
  const ids = [...selectedTrashKeys.value]
  if (!ids.length) return

  confirmAction({
    title: '批量恢复媒体文件',
    content: `确认恢复选中的 ${ids.length} 个媒体文件到媒体库？`,
    okText: '批量恢复',
    async onOk() {
      await runAction(() => batchRestoreAdminMedia(ids), {
        successMessage: `已恢复 ${ids.length} 个媒体文件`,
        errorMessage: '批量恢复失败',
        onSuccess: () => {
          selectedTrashKeys.value = []
          notifyChanged(true)
        }
      })
    }
  }).catch(() => {})
}

function handleBatchPermanentDelete() {
  const ids = [...selectedTrashKeys.value]
  if (!ids.length) return

  confirmAction({
    title: '批量彻底删除媒体文件',
    content: `彻底删除选中的 ${ids.length} 个媒体文件会同步删除数据库记录和服务器磁盘文件，无法恢复。`,
    okText: '批量彻底删除',
    okType: 'danger',
    async onOk() {
      await runAction(() => batchPermanentDeleteAdminMedia(ids), {
        successMessage: `已彻底删除 ${ids.length} 个媒体文件`,
        errorMessage: '批量彻底删除失败',
        onError: handleTrashConflict,
        onSuccess: () => {
          selectedTrashKeys.value = []
          notifyChanged(true)
        }
      })
    }
  }).catch(() => {})
}

function handleEmptyTrash() {
  confirmAction({
    title: '清空媒体回收站',
    content: '清空当前账号可管理的普通回收站资源将永久删除文件，无法恢复。密码箱未包含在内。',
    okText: '清空回收站',
    okType: 'danger',
    async onOk() {
      await runAction(() => emptyMediaTrash(), {
        successMessage: '普通资源已清空',
        errorMessage: '清空回收站失败',
        onError: handleTrashConflict,
        onSuccess: () => {
          selectedTrashKeys.value = []
          notifyChanged(true)
        }
      })
    }
  }).catch(() => {})
}

function formatFileSize(size = 0) {
  if (size >= 1024 * 1024) {
    return `${(size / 1024 / 1024).toFixed(1)} MB`
  }
  return `${Math.ceil(size / 1024)} KB`
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-'
}
</script>

<style scoped>
.media-trash { height: 100%; min-height: 0; overflow: hidden; }
.trash-filters { display: flex; gap: 8px; flex-wrap: wrap; width: 100%; margin-top: 8px; }
.trash-filters > * { width: 145px; max-width: 100%; }
.trash-filters > :first-child { width: 210px; }
.trash-filters > :nth-child(4) { width: 265px; }
.media-trash-file .ant-btn { height: auto; padding: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere; text-align: left; }
.media-trash :deep(.blog-table__toolbar-left) { flex-wrap: wrap; }
.media-trash :deep(.blog-table__toolbar) { max-height: 40%; overflow-y: auto; }

.media-trash__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  width: 100%;
  color: var(--text-secondary);
}

.media-trash__context {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  min-width: 240px;
  flex: 1;
}

.media-trash__context > div {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.media-trash__context strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}

.media-trash__context span {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.media-trash-file {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.media-trash-file strong {
  overflow: hidden;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-trash-file span {
  color: var(--text-secondary);
  font-size: 12px;
}

.media-time {
  color: var(--text-secondary);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .media-trash__toolbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .media-trash__context {
    align-items: flex-start;
    flex-direction: column;
    min-width: 0;
  }
}
</style>
