<template>
  <a-modal
    :open="store.modalOpen"
    title="上传资源"
    width="680px"
    wrap-class-name="media-upload-modal-wrap"
    :mask-closable="false"
    :body-style="{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }"
    @cancel="closeUpload"
  >
    <div class="media-upload-modal">
      <div class="media-upload-modal__destination">
        <label for="media-upload-category">上传到</label>
        <a-select
          id="media-upload-category"
          :value="store.categoryId"
          :options="store.categoryOptions"
          :disabled="store.started || store.clearing"
          show-search
          option-filter-prop="label"
          placeholder="选择资源分类"
          @change="store.updateCategory"
        />
        <a-tooltip title="查看上传与下载说明">
          <a-button type="text" size="small" aria-label="查看上传与下载说明" @click="helpOpen = true">
            <template #icon><QuestionCircleOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>

      <div
        v-if="!store.started"
        class="media-upload-modal__dropzone"
        :class="{ 'is-dragging': dragging }"
        @dragover.prevent="dragging = true"
        @dragleave="dragging = false"
        @drop.prevent="handleDrop"
      >
        <!-- 图片入口仅声明图像类型，避免手机把混合扩展名列表交给通用文件选择器。 -->
        <input v-if="allowPhotos" ref="photoInput" type="file" accept="image/*" multiple hidden @change="handleSelection">
        <input ref="fileInput" type="file" :accept="uploadAccept" multiple hidden @change="handleSelection">
        <div class="media-upload-modal__pickers">
          <a-button v-if="allowPhotos" aria-label="选择照片" :disabled="selectionFull || store.clearing" @click="photoInput.click()">
            <template #icon><PictureOutlined /></template>
            选择照片
          </a-button>
          <a-button aria-label="选择文件" :disabled="selectionFull || store.clearing" @click="fileInput.click()">
            <template #icon><FolderOpenOutlined /></template>
            选择文件
          </a-button>
        </div>
        <span class="media-upload-modal__limits">
          <template v-if="selectionFull">已达本批上限，移除文件后可继续选择</template>
          <template v-else>
            <span class="media-upload-modal__drag-hint">可拖放到这里 · </span>
            最多 {{ store.rules.maxFiles }} 个 · 单个不超过 {{ store.rules.maxFileSizeMB }} MB
          </template>
        </span>
      </div>

      <TransferProgressPanel
        v-if="store.started"
        :title="store.currentTask ? `正在上传：${store.currentTask.file.name}` : store.statusText"
        :subtitle="progressSubtitle"
        v-bind="store.progress"
        :status="store.state"
        :status-text="store.statusText"
      />

      <a-alert v-if="store.errorMessage" class="media-upload-modal__notice" type="warning" show-icon :message="store.errorMessage" />

      <div class="media-upload-modal__queue-heading">
        <span aria-live="polite">已选 <strong>{{ store.tasks.length }}</strong> 个<small>{{ formatTransferSize(store.totalSize) }}</small></span>
        <a-button v-if="store.tasks.length && !store.started" type="link" size="small" :disabled="store.clearing" @click="store.clear">清空</a-button>
        <span v-else-if="store.started" class="media-upload-modal__summary">已完成 {{ store.successCount }} / {{ store.tasks.length }}</span>
      </div>

      <div class="media-upload-modal__files" tabindex="0" aria-label="上传文件清单">
        <div v-if="!store.tasks.length" class="media-upload-modal__empty">
          {{ store.rules.maxFiles > 1 ? '支持多选，也可以分次添加后一起上传' : '本次限选 1 个文件' }}
        </div>
        <div v-for="task in store.tasks" :key="task.id" class="media-upload-modal__file">
          <FileOutlined class="media-upload-modal__file-icon" />
          <div class="media-upload-modal__file-info">
            <a-tooltip :title="task.file.name"><strong>{{ task.file.name }}</strong></a-tooltip>
            <span>{{ formatTransferSize(task.file.size) }}<template v-if="task.loaded && task.status !== 'success'"> · 已传 {{ formatTransferSize(task.loaded) }}</template></span>
            <span v-if="task.error" class="media-upload-modal__file-error">{{ task.error }}</span>
            <span v-else-if="task.note">{{ task.note }}</span>
          </div>
          <a-tag v-if="store.started" :color="tagColor(task.status)">{{ UPLOAD_STATE_LABELS[task.status] }}</a-tag>
          <a-tooltip v-if="!store.running && task.status !== 'success'" title="移除此文件">
            <a-button type="text" size="small" :disabled="store.clearing" :aria-label="`移除 ${task.file.name}`" @click="store.removeFile(task.id)">
              <template #icon><CloseOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="media-upload-modal__footer">
        <span class="media-upload-modal__footer-hint">{{ footerHint }}</span>
        <div class="media-upload-modal__footer-actions">
          <a-button v-if="store.started && store.remainingCount" danger :loading="store.clearing" @click="confirmEnd">
            {{ store.running ? '取消上传' : '结束本批次' }}
          </a-button>
          <template v-if="store.running">
            <a-button :disabled="store.clearing" @click="store.pause">暂停</a-button>
            <a-button type="primary" :disabled="store.clearing" @click="store.modalOpen = false">后台上传</a-button>
          </template>
          <template v-else>
            <a-button v-if="!store.started || store.state === 'paused'" :disabled="store.clearing" @click="closeUpload">
              {{ store.state === 'paused' ? '保留进度' : '取消' }}
            </a-button>
            <a-button type="primary" :disabled="!store.remainingCount || store.clearing" @click="store.start">
              {{ store.state === 'error' ? `重试未完成文件（${store.remainingCount}）` : store.started ? '继续上传' : `开始上传${store.tasks.length ? `（${store.tasks.length}）` : ''}` }}
            </a-button>
          </template>
        </div>
      </div>
    </template>
  </a-modal>
  <MediaGuideModal v-model:open="helpOpen" topic="upload" />
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'
import { CloseOutlined, FileOutlined, FolderOpenOutlined, PictureOutlined, QuestionCircleOutlined } from '@ant-design/icons-vue'
import TransferProgressPanel from '@/components/TransferProgressPanel.vue'
import { UPLOAD_STATE_LABELS, useMediaUploadStore } from '@/stores/mediaUpload'
import { formatTransferSize } from '@/utils/transferProgress'
import { buildMediaUploadAccept, MEDIA_EXTENSION_GROUPS, normalizeAllowedMediaExtensions, getMediaFileExtension } from './mediaUploadConfig'
import MediaGuideModal from './MediaGuideModal.vue'

const store = useMediaUploadStore()
const helpOpen = ref(false)
const photoInput = ref(null)
const fileInput = ref(null)
const dragging = ref(false)
const selectionFull = computed(() => store.tasks.length >= store.rules.maxFiles)
const imageExtensions = MEDIA_EXTENSION_GROUPS.find((group) => group.key === 'image').extensions
const acceptedTypes = computed(() => new Set(normalizeAllowedMediaExtensions(store.rules.allowedExtensions)))
const allowPhotos = computed(() => imageExtensions.some((ext) => acceptedTypes.value.has(ext)))
const uploadAccept = computed(() => buildMediaUploadAccept(store.rules.allowedExtensions))
const progressSubtitle = computed(() => `${store.categoryLabel} · 已完成 ${store.successCount}/${store.tasks.length}${store.failedCount ? ` · ${store.failedCount} 个失败` : ''}`)
const footerHint = computed(() => {
  if (store.running) return '关闭弹窗后继续上传，可从右上角查看进度'
  if (store.state === 'error') return '结束后保留已上传的文件'
  if (store.started) return '继续上传时，未完成的文件将保存到原目录'
  return `确认后上传到「${store.categoryLabel}」`
})

function confirmEnd() {
  if (store.clearing) return
  const firstId = store.tasks[0]?.id
  Modal.confirm({
    title: '结束本次上传？',
    content: `已入库文件会保留，未完成的 ${store.remainingCount} 个文件将从清单移除。正在确认入库的文件以服务器结果为准。`,
    okText: '确认结束',
    okType: 'danger',
    cancelText: '返回',
    onOk: () => {
      if (firstId && firstId === store.tasks[0]?.id) return store.cancel()
    }
  })
}

function closeUpload() {
  if (store.clearing) return
  if (store.running || store.state === 'paused') store.modalOpen = false
  else if (store.state === 'error') confirmEnd()
  else store.finish()
}

watch(() => store.modalOpen, (open) => {
  if (open) return
  helpOpen.value = false
  dragging.value = false
})

function handleSelection(event) {
  // 先复制系统返回的清单，再复位控件。移除后可重新选取同一张，也允许分次追加。
  const input = event.target
  const files = Array.from(input.files || [])
  input.value = ''
  addSelection(files)
}

function handleDrop(event) {
  dragging.value = false
  addSelection(Array.from(event.dataTransfer.files))
}

/**
 * 合并本次相册、文件选择或拖放结果，保留之前已选的文件和同批被跳过的原因。
 * @param {File[]} files 浏览器返回的文件，按选择顺序入队。
 * @returns {void} 合法文件加入当前清单，只有点击开始上传才会发出请求。
 * @throws {Error} 取消选择或传输中忽略输入，格式、数量和大小超限汇总提示。
 */
function addSelection(files) {
  if (!files.length || store.started || store.clearing) return
  const { maxFiles, maxFileSizeMB } = store.rules
  const previousCount = store.tasks.length
  const unsupported = new Set()
  let tooLarge = 0
  let duplicate = 0
  let overLimit = 0
  for (const file of files) {
    if (store.tasks.length >= maxFiles) overLimit++
    else if (file.size > maxFileSizeMB * 1024 * 1024) tooLarge++
    else if (!acceptedTypes.value.has(getMediaFileExtension(file.name))) {
      unsupported.add(getMediaFileExtension(file.name).slice(0, 12) || '无扩展名')
    } else if (!store.addFile(file)) duplicate++
  }
  const reasons = []
  if (unsupported.size) {
    reasons.push(`不支持或上传设置未启用 ${[...unsupported].slice(0, 3).join('、')}`)
    if ((unsupported.has('.heic') || unsupported.has('.heif')) && acceptedTypes.value.has('.jpg')) reasons.push('请转为 JPG 后添加')
  }
  if (tooLarge) reasons.push(`${tooLarge} 个超过 ${maxFileSizeMB} MB`)
  if (duplicate) reasons.push(`${duplicate} 个已在清单中`)
  if (overLimit) reasons.push(`每批最多 ${maxFiles} 个`)
  const skipped = files.length - (store.tasks.length - previousCount)
  store.errorMessage = skipped ? `跳过 ${skipped} 个文件，${reasons.join('，')}` : ''
}

function tagColor(status) {
  if (status === 'success') return 'success'
  if (status === 'error') return 'error'
  if (status === 'paused' || status === 'retrying') return 'warning'
  if (['uploading', 'preparing', 'confirming'].includes(status)) return 'processing'
  return undefined
}
</script>

<style>
.media-upload-modal-wrap .ant-modal-body { padding-top: 16px; }
</style>

<style scoped>
.media-upload-modal { display: flex; flex-direction: column; gap: 14px; max-height: 65dvh; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.media-upload-modal__destination { display: flex; align-items: center; gap: 12px; flex: none; }
.media-upload-modal__destination label { color: var(--console-text); white-space: nowrap; }
.media-upload-modal__destination :deep(.ant-select) { flex: 1; min-width: 0; }
.media-upload-modal__destination > .anticon { color: var(--console-text-secondary); }
.media-upload-modal__dropzone {
  display: grid;
  flex: none;
  gap: 10px;
  padding: 16px 10px;
  border: 1px dashed var(--console-border);
  border-radius: 6px;
  background: var(--console-surface-muted);
  text-align: center;
}
.media-upload-modal__dropzone.is-dragging { border-color: var(--console-primary); }
.media-upload-modal__pickers { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; }
.media-upload-modal__limits { font-size: 12px; color: var(--console-text-secondary); }
.media-upload-modal__notice { flex: none; overflow-wrap: anywhere; }
.media-upload-modal :deep(.transfer-progress) { flex: none; }
.media-upload-modal__queue-heading { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 8px; color: var(--console-text); font-size: 13px; }
.media-upload-modal__queue-heading strong { margin-left: 6px; }
.media-upload-modal__queue-heading small { margin-left: 12px; color: var(--console-text-secondary); }
.media-upload-modal__summary { color: var(--console-text-secondary); font-size: 12px; }
.media-upload-modal__files { min-height: 44px; max-height: 280px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; border-block: 1px solid var(--console-border); }
.media-upload-modal__file { display: flex; align-items: center; gap: 10px; padding: 12px 2px; border-bottom: 1px solid var(--console-border); }
.media-upload-modal__file:last-child { border-bottom: 0; }
.media-upload-modal__file-icon { color: var(--console-text-secondary); font-size: 20px; }
.media-upload-modal__file-info { display: grid; gap: 3px; flex: 1; min-width: 0; }
.media-upload-modal__file-info strong { overflow: hidden; color: var(--console-text); font-size: 13px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.media-upload-modal__file-info span { color: var(--console-text-secondary); font-size: 12px; overflow-wrap: anywhere; }
.media-upload-modal__file-info .media-upload-modal__file-error { color: var(--ant-color-error, #f56c6c); }
.media-upload-modal__file :deep(.ant-tag) { margin: 0; flex: none; }
.media-upload-modal__empty { padding: 24px 12px; color: var(--console-text-secondary); text-align: center; font-size: 13px; }
.media-upload-modal__footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: left; }
.media-upload-modal__footer-hint { max-width: 260px; color: var(--console-text-secondary); font-size: 12px; overflow-wrap: anywhere; }
.media-upload-modal__footer-actions { display: flex; flex: none; align-items: center; gap: 8px; }
.media-upload-modal__footer-actions :deep(.ant-btn + .ant-btn) { margin: 0; }
@media (max-width: 600px) {
  .media-upload-modal { gap: 10px; }
  .media-upload-modal__drag-hint { display: none; }
  .media-upload-modal__pickers :deep(.ant-btn) { min-height: 40px; flex: 1; padding-inline: 6px; }
  .media-upload-modal__file :deep(.ant-btn) { width: 36px; height: 36px; }
  .media-upload-modal__footer { align-items: stretch; flex-direction: column; gap: 8px; }
  .media-upload-modal__footer-hint { max-width: none; }
  .media-upload-modal__footer-actions { justify-content: flex-end; flex-wrap: wrap; }
}
@media (max-height: 600px) {
  /* 极矮视口使用单一内容滚动区，进度置顶吸附，避免固定区域挤掉整个文件清单。 */
  .media-upload-modal { display: block; }
  .media-upload-modal__footer-hint { display: none; }
  .media-upload-modal__footer { justify-content: flex-end; }
  .media-upload-modal > * { margin-bottom: 12px; }
  .media-upload-modal :deep(.transfer-progress) { position: sticky; top: 0; z-index: 1; }
  .media-upload-modal__files { max-height: none; overflow: visible; margin-bottom: 0; }
}
</style>
