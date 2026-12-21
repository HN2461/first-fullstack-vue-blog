<template>
  <div class="media-download-indicator__panel">
    <div class="media-download-indicator__heading">
      <strong>下载任务</strong>
      <span v-if="store.running">{{ store.queuedCount }} 个排队中</span>
      <span v-else>{{ store.tasks.length }} 条记录</span>
    </div>
    <a-alert v-if="notice" :type="notice.type" :message="notice.message" :description="notice.description" show-icon role="status" />
    <TransferProgressPanel
      :title="store.currentTask?.label || store.latestTask?.label || store.statusText"
      :subtitle="downloadSubtitle"
      v-bind="store.progress"
      :status="store.running ? 'active' : store.state"
      :status-text="store.statusText"
    />
    <ul class="media-download-indicator__tasks" aria-label="下载任务列表">
      <li v-for="task in store.tasks" :key="task.id" :data-status="task.status">
        <div class="media-download-indicator__task-info">
          <span :title="task.fileName">{{ task.fileName }}</span>
          <span :class="`media-download-indicator__state--${task.status}`">{{ DOWNLOAD_STATE_LABELS[task.status] }}</span>
          <span v-if="task.error" class="media-download-indicator__state--error">{{ task.error }}</span>
        </div>
        <a-button v-if="['queued', 'downloading', 'cancelling'].includes(task.status)" danger type="link" size="small" :disabled="task.status === 'cancelling'" :aria-label="`${task.status === 'queued' ? '取消排队' : '终止下载'}：${task.fileName}`" @click="store.cancelTask(task.id)">
          {{ task.status === 'queued' ? '取消排队' : '终止' }}
        </a-button>
      </li>
    </ul>
    <div class="media-download-indicator__actions">
      <a-button v-if="store.successCount || store.errorCount || store.cancelledCount" size="small" @click="store.clearCompleted">清除结束记录</a-button>
      <a-button v-if="store.running" danger size="small" @click="store.cancelAll">终止全部</a-button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import TransferProgressPanel from '@/components/TransferProgressPanel.vue'
import { DOWNLOAD_STATE_LABELS, useMediaDownloadStore } from '@/stores/mediaDownload'

defineProps({ notice: { type: Object, default: null } })
const store = useMediaDownloadStore()
const downloadSubtitle = computed(() => {
  if (store.running) return store.progress.loaded ? '关闭面板后继续下载' : '已触发，正在等待服务器响应'
  if (store.state === 'success') return '已触发浏览器保存，保存结果请查看浏览器下载列表'
  if (store.state === 'cancelled') return '已停止接收，不会保存未完成文件'
  return '失败详情见下方任务记录'
})
</script>

<style scoped>
.media-download-indicator__panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.media-download-indicator__heading { display: flex; justify-content: space-between; gap: 10px; }
.media-download-indicator__heading span { color: var(--console-text-secondary, #667085); font-size: 12px; }
.media-download-indicator__tasks { padding: 0; margin: 0; list-style: none; }
.media-download-indicator__tasks li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--console-border, #d9d9d9); }
.media-download-indicator__task-info { display: grid; min-width: 0; gap: 2px; }
.media-download-indicator__task-info span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.media-download-indicator__task-info span:not(:first-child) { font-size: 12px; overflow-wrap: anywhere; color: var(--console-text-secondary, #667085); }
.media-download-indicator__task-info .media-download-indicator__state--success { color: var(--console-success, #52c41a); }
.media-download-indicator__task-info .media-download-indicator__state--error { color: var(--console-danger, #ff4d4f); }
.media-download-indicator__tasks :deep(.ant-btn) { flex: none; }
.media-download-indicator__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
</style>
