<template>
  <div class="media-file-grid-wrap">
    <div v-if="loading" class="media-file-grid__state">
      <a-spin tip="正在加载资源" />
    </div>
    <a-empty v-else-if="items.length === 0" class="media-file-grid__state" :description="emptyText" />
    <div v-else class="media-file-grid" :class="{ 'is-selecting': selectedKeys.length > 0 }">
      <article
        v-for="record in items"
        :key="record.id"
        class="media-file-card"
        :class="{ 'is-selected': selectedKeys.includes(record.id) }"
        @click="toggleSelection(record)"
      >
        <div v-if="record.origin !== 'builtin'" class="media-file-card__select">
          <a-checkbox
            :checked="selectedKeys.includes(record.id)"
            :disabled="isMaskedVaultRecord(record)"
            :aria-label="isVaultRecord(record) && !vaultDetailsVisible ? '选择密码箱文件' : `选择 ${record.originalName}`"
            @click.stop
            @change="toggleSelection(record)"
          />
        </div>
        <button
          type="button"
          class="media-file-card__preview"
          :aria-label="isVaultRecord(record) && !vaultDetailsVisible ? '密码箱文件已隐藏' : `预览 ${record.originalName}`"
          @click.stop="isMaskedVaultRecord(record) ? emit('reveal-vault') : emit('view', record)"
        >
          <template v-if="isMaskedVaultRecord(record)">
            <LockOutlined class="media-file-card__vault-icon" />
            <span class="media-file-card__vault-label">已隐藏</span>
          </template>
          <img
            v-else-if="record.kind === 'image'"
            :class="{ 'builtin-icon': record.origin === 'builtin' && record.mimeType === 'image/svg+xml' }"
            :src="getMediaThumbnailUrl(record)"
            :alt="record.originalName"
            loading="lazy"
            decoding="async"
            fetchpriority="low"
            @error="hideFailedThumbnail"
          >
          <span v-else class="media-file-card__badge" :class="`is-${record.fileClass || 'other'}`">
            {{ getFileBadge(record) }}
          </span>
        </button>
        <div class="media-file-card__info" @click.stop="toggleSelection(record)">
          <template v-if="isMaskedVaultRecord(record)">
            <strong>密码箱文件</strong>
            <span>点击上方“显示文件信息”后查看</span>
            <span>文件内容仍受密码箱会话保护</span>
          </template>
          <template v-else-if="record.origin === 'builtin'">
            <strong :title="record.title">{{ record.title }}</strong>
            <span :title="record.filename">{{ record.filename }} · {{ formatFileSize(record.size) }}</span>
            <span>{{ record.category }} · {{ record.status }}</span>
          </template>
          <template v-else>
            <strong :title="record.originalName">
              <StarFilled v-if="personal?.byId.value.get(record.id)?.favorite" aria-label="已收藏" style="color: var(--accent-color)" />
              {{ record.originalName }}
            </strong>
            <span>{{ formatFileSize(record.size) }} · {{ getFileClassLabel(record.fileClass) }}{{ record.accessScope === 'private' ? ' · 私有' : '' }}</span>
            <a-badge
              :status="record.usage?.referenceCount > 0 ? 'success' : 'warning'"
              :text="`${record.usage?.usageStatusLabel || '待扫描'} · ${record.usage?.referenceCount || 0}`"
            />
          </template>
        </div>
        <div v-if="!isMaskedVaultRecord(record)" class="media-file-card__actions-wrap" @click.stop>
          <MediaRowActions
            :record="record"
            class="media-file-card__actions"
            @view="emit('view', record)"
            @download="emit('download', record)"
            @rename="emit('rename', record)"
            @move="emit('move', record)"
            @references="emit('references', record)"
            @delete="emit('delete', record)"
          />
        </div>
      </article>
    </div>

    <div v-if="total > 0" class="media-file-grid__footer">
      <a-pagination
        v-model:current="currentPage"
        v-model:page-size="currentPageSize"
        size="small"
        :total="total"
        :page-size-options="['20', '40', '80']"
        show-size-changer
        :show-total="(value) => `共 ${value} 条`"
        @change="handlePageChange"
        @show-size-change="handlePageSizeChange"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, inject, ref, watch } from 'vue'
import { LockOutlined, StarFilled } from '@ant-design/icons-vue'
import MediaRowActions from './MediaRowActions.vue'
import { getMediaThumbnailUrl, hideFailedThumbnail } from './mediaThumbnailUrl'

const props = defineProps({
  items: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  total: { type: Number, default: 0 },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 24 },
  emptyText: { type: String, default: '当前文件夹暂无资源' },
  selectedKeys: { type: Array, default: () => [] },
  vaultDetailsVisible: { type: Boolean, default: false }
})

const emit = defineEmits([
  'page-change',
  'selection-change',
  'view',
  'download',
  'rename',
  'move',
  'references',
  'delete',
  'reveal-vault'
])

const currentPage = ref(props.page)
const personal = inject('mediaPersonal', null)
const currentPageSize = ref(props.pageSize)

const selectedKeys = computed(() => props.selectedKeys.map(String))

function isVaultRecord(record) {
  return record?.accessScope === 'vault'
}

function isMaskedVaultRecord(record) {
  return isVaultRecord(record) && !props.vaultDetailsVisible
}

watch(() => props.page, (value) => {
  currentPage.value = value
})

watch(() => props.pageSize, (value) => {
  currentPageSize.value = value
})

function getFileBadge(record) {
  return record.originalName?.split('.').at(-1)?.toUpperCase() || 'FILE'
}

function getFileClassLabel(fileClass) {
  return {
    image: '图片',
    code: '代码',
    document: '文档',
    archive: '压缩包',
    other: '其他'
  }[fileClass] || '其他'
}

function formatFileSize(size = 0) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  if (size >= 1024) return `${Math.ceil(size / 1024)} KB`
  return `${size} B`
}

function toggleSelection(record) {
  if (record.origin === 'builtin') return emit('view', record)
  if (isMaskedVaultRecord(record)) return
  const recordId = String(record.id)
  const next = selectedKeys.value.includes(recordId)
    ? selectedKeys.value.filter((id) => id !== recordId)
    : [...selectedKeys.value, recordId]
  const rows = props.items.filter((item) => next.includes(String(item.id)))
  emit('selection-change', next, rows)
}

function handlePageChange(page, pageSize) {
  emit('page-change', { page, pageSize })
}

function handlePageSizeChange(page, pageSize) {
  emit('page-change', { page: 1, pageSize })
}
</script>

<style scoped>
.media-file-grid-wrap {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
}

.media-file-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
  min-height: 0;
  padding: 2px;
  overflow-y: auto;
  scrollbar-width: thin;
}

.media-file-grid__state {
  display: grid;
  flex: 1;
  min-height: 220px;
  place-items: center;
  color: var(--console-text-secondary);
}

.media-file-card {
  position: relative;
  display: grid;
  min-width: 0;
  min-height: 248px;
  grid-template-rows: 116px minmax(94px, 1fr) 38px;
  overflow: hidden;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.media-file-card:hover,
.media-file-card.is-selected {
  border-color: var(--console-primary-strong);
  box-shadow: 0 3px 12px rgb(15 23 42 / 7%);
}

.media-file-card__select {
  position: absolute;
  z-index: 1;
  top: 8px;
  left: 8px;
}

.media-file-card__preview {
  display: grid;
  width: 100%;
  height: 116px;
  place-items: center;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-bottom: 1px solid var(--console-border);
  background: var(--console-surface-muted);
  cursor: pointer;
}

.media-file-card__vault-icon {
  color: var(--console-text-secondary);
  font-size: 26px;
}

.media-file-card__vault-label {
  margin-left: 6px;
  color: var(--console-text-secondary);
  font-size: 12px;
}

.media-file-card__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.media-file-card__preview img.builtin-icon {
  object-fit: contain;
  padding: 12px;
  background: #f1f5f9;
}

.media-file-card__badge {
  display: grid;
  width: 58px;
  height: 58px;
  place-items: center;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  color: var(--console-text-secondary);
  background: var(--console-surface);
  font-size: 12px;
  font-weight: 700;
}

.media-file-card__badge.is-code { color: #389e0d; }
.media-file-card__badge.is-document { color: #d48806; }
.media-file-card__badge.is-archive { color: #cf1322; }

.media-file-card__info {
  display: grid;
  align-content: start;
  gap: 5px;
  min-width: 0;
  min-height: 0;
  padding: 9px 10px 7px;
}

.media-file-card__info strong {
  display: -webkit-box;
  min-height: 36px;
  overflow: hidden;
  color: var(--console-text);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

.media-file-card__info > span,
.media-file-card__info :deep(.ant-badge-status-text) {
  overflow: hidden;
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-file-card__actions-wrap {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  min-height: 38px;
  padding: 4px 7px;
  border-top: 1px solid var(--console-border);
  background: var(--console-surface-muted);
}

.media-file-card__actions {
  min-width: 0;
}

.media-file-card__actions :deep(.ant-space) {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
}

.media-file-grid__footer {
  display: flex;
  justify-content: center;
  flex: 0 0 auto;
  padding: 10px 0 2px;
}

@media (max-width: 680px) {
  .media-file-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .media-file-card {
    min-height: 226px;
    grid-template-rows: 96px minmax(88px, 1fr) 38px;
  }

  .media-file-card__preview {
    height: 96px;
  }

  .media-file-card__info {
    padding: 8px;
  }

  .media-file-card__actions-wrap {
    min-height: 40px;
    padding: 5px 6px;
  }
}

@media (max-width: 480px) {
  .media-file-grid {
    grid-template-columns: 1fr;
  }

  .media-file-card {
    min-height: 282px;
    grid-template-rows: 142px minmax(96px, 1fr) 42px;
  }

  .media-file-card__preview {
    height: 142px;
  }

  .media-file-card__info {
    padding: 10px 12px 8px;
  }

  .media-file-card__info strong {
    min-height: 38px;
    font-size: 14px;
  }
}
</style>
