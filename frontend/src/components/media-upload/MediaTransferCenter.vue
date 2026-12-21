<template>
  <a-popover v-if="visible" :open="open" placement="bottomRight" trigger="click" @open-change="handleOpenChange">
    <template #content>
      <div class="transfer-center">
        <a-segmented
          v-if="hasUpload && downloads.hasHistory"
          v-model:value="selected"
          :options="tabs"
          aria-label="传输任务类型"
          block
        />
        <div v-if="showUpload" class="transfer-center__upload">
          <TransferProgressPanel
            :title="uploads.statusText"
            :subtitle="`${uploads.categoryLabel} · 已完成 ${uploads.successCount}/${uploads.tasks.length}`"
            v-bind="uploads.progress"
            :status="uploads.state"
            :status-text="uploads.statusText"
          />
          <span v-if="uploads.currentTask" class="transfer-center__file" :title="uploads.currentTask.file.name">
            {{ uploads.currentTask.file.name }}
          </span>
          <div class="transfer-center__actions">
            <a-button v-if="uploads.running" size="small" @click="uploads.pause">暂停</a-button>
            <a-button v-else size="small" :disabled="uploads.clearing" @click="uploads.start">继续上传</a-button>
            <a-button type="primary" size="small" @click="showUploadDetails">查看详情</a-button>
          </div>
        </div>
        <MediaDownloadPanel v-else-if="downloads.hasHistory" :notice="notice" />
      </div>
    </template>
    <a-tooltip :title="summary">
      <a-button class="enterprise-icon-action transfer-center-trigger" :aria-label="summary" :aria-expanded="open">
        <LoadingOutlined v-if="waiting" class="transfer-center__waiting" />
        <a-progress
          v-else
          type="circle"
          :size="32"
          :stroke-width="7"
          :percent="focus.progress.percent"
          :status="focus.state === 'error' ? 'exception' : focus.state === 'success' ? 'success' : 'normal'"
        >
          <template #format>
            <ExclamationOutlined v-if="focus.state === 'error'" />
            <PauseOutlined v-else-if="focus.state === 'paused'" />
            <CheckOutlined v-else-if="focus.state === 'success'" />
            <StopOutlined v-else-if="focus.state === 'cancelled'" />
            <span v-else-if="focus.running && focus.progress.total" class="transfer-center__percent">{{ focus.progress.percent }}%</span>
            <UploadOutlined v-else-if="showUpload" />
            <DownloadOutlined v-else />
          </template>
        </a-progress>
      </a-button>
    </a-tooltip>
  </a-popover>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  CheckOutlined, DownloadOutlined, ExclamationOutlined, LoadingOutlined,
  PauseOutlined, StopOutlined, UploadOutlined
} from '@ant-design/icons-vue'
import TransferProgressPanel from '@/components/TransferProgressPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useMediaDownloadStore } from '@/stores/mediaDownload'
import { useMediaUploadStore } from '@/stores/mediaUpload'
import MediaDownloadPanel from './MediaDownloadPanel.vue'

const authStore = useAuthStore()
const uploads = useMediaUploadStore()
const downloads = useMediaDownloadStore()
const open = ref(false)
const selected = ref('upload')
const notice = ref(null)
let noticeTimer

// 上传弹窗已展开时由弹窗报告进度。下载记录不能让其他账号或无权限用户看到上传清单。
const hasUpload = computed(() => Boolean(
  !uploads.modalOpen && uploads.hasHistory && uploads.remainingCount &&
  uploads.ownerId === authStore.user?.id && authStore.canAccessPath('/console/manage/media')
))
const visible = computed(() => hasUpload.value || (downloads.hasHistory &&
  (open.value || downloads.running || downloads.errorCount > 0 || Boolean(notice.value))))

// 两个方向各自计量。展开时对应当前页，收起时优先展示正在运行的任务，避免合并出虚假进度。
const showUpload = computed(() => {
  if (!hasUpload.value) return false
  if (!downloads.hasHistory) return true
  return open.value ? selected.value === 'upload' : !downloads.running
})
const focus = computed(() => showUpload.value ? uploads : downloads)
const waiting = computed(() => focus.value.running && !focus.value.progress.total)
const tabs = computed(() => [
  { label: `上传（${uploads.remainingCount}）`, value: 'upload' },
  { label: `下载（${downloads.tasks.length}）`, value: 'download' }
])

function progressText(store) {
  return store.running && store.progress.total ? `${store.statusText} ${store.progress.percent}%` : store.statusText
}

const summary = computed(() => {
  const labels = ['传输中心']
  if (hasUpload.value) labels.push(`上传：${progressText(uploads)}`)
  if (downloads.hasHistory) labels.push(`下载：${progressText(downloads)}`)
  return labels.join('，')
})

function handleOpenChange(value) {
  // 下载结束后可能只剩上传在运行，点击时按当前圆环展示的任务打开。
  if (value) selected.value = showUpload.value ? 'upload' : 'download'
  open.value = value
}

function showUploadDetails() {
  if (!hasUpload.value) return
  open.value = false
  uploads.open()
}

/**
 * 从头像菜单重新打开当前会话的下载记录，不发起新的下载。
 * @returns {void} 无需参数，记录已清空时忽略操作。
 */
function showDownloadHistory() {
  if (!downloads.hasHistory) return
  selected.value = 'download'
  open.value = true
}

defineExpose({ showDownloadHistory })

// 点击下载与重复点击都在同一入口反馈；用户主动收起后不因完成而抢占工作区。
watch(() => downloads.feedback, value => {
  clearTimeout(noticeTimer)
  notice.value = value
  if (!value) return
  if (value.type === 'info' || value.message.includes('请勿重复点击')) showDownloadHistory()
  noticeTimer = setTimeout(() => { notice.value = null }, 2000)
})

watch([hasUpload, () => downloads.hasHistory], ([upload, download]) => {
  if (!download) notice.value = null
  if (!upload && !download) open.value = false
  if (!upload || !download) selected.value = upload ? 'upload' : 'download'
})

onBeforeUnmount(() => clearTimeout(noticeTimer))
</script>

<style scoped>
.transfer-center {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  width: min(360px, calc(100vw - 48px));
  max-height: min(68vh, calc(100dvh - 140px));
  overflow-y: auto;
}

.transfer-center__upload {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}

.transfer-center__file {
  overflow: hidden;
  color: var(--console-text-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.transfer-center__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.transfer-center-trigger :deep(.ant-progress-text),
.transfer-center__waiting {
  color: var(--console-primary);
  font-size: 13px;
}

.transfer-center__percent {
  font-size: 10px;
}

@media (prefers-reduced-motion: reduce) {
  .transfer-center__waiting :deep(svg) {
    animation: none;
  }
}
</style>
