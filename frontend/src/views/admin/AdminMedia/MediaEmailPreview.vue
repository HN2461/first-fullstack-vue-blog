<template>
  <div class="email-preview">
    <div v-if="loading" class="email-state"><a-spin tip="正在读取邮件" /></div>
    <div v-else-if="error" class="email-state">
      <strong>邮件暂时无法预览</strong>
      <span>{{ error }}</span>
      <a-button size="small" @click="load">重新加载</a-button>
    </div>
    <article v-else-if="mail">
      <header>
        <h3>{{ mail.subject }}</h3>
        <dl>
          <template v-for="field in fields" :key="field.label">
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value }}</dd>
          </template>
        </dl>
      </header>
      <section v-if="mail.attachments.length" class="email-files" aria-label="邮件附件">
        <div v-for="(file, index) in mail.attachments" :key="index" class="email-file">
          <PaperClipOutlined />
          <span>{{ file.name }}</span>
          <small>{{ file.inline ? '内嵌 · ' : '' }}{{ formatSize(file.content.byteLength) }}</small>
          <a-tooltip v-if="file.imageUrl" :title="expanded === index ? '收起图片' : '查看图片'">
            <a-button type="text" size="small" :aria-label="'查看图片 ' + file.name" :aria-expanded="expanded === index" @click="expanded = expanded === index ? null : index">
              <template #icon><EyeInvisibleOutlined v-if="expanded === index" /><EyeOutlined v-else /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip title="下载附件">
            <a-button type="text" size="small" :aria-label="'下载附件 ' + file.name" @click="downloadAttachment(file)">
              <template #icon><DownloadOutlined /></template>
            </a-button>
          </a-tooltip>
          <img v-if="expanded === index && file.imageUrl" :src="file.imageUrl" :alt="file.name" />
        </div>
      </section>
      <div class="email-body">{{ mail.text || '邮件没有可显示的正文' }}</div>
    </article>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { DownloadOutlined, EyeInvisibleOutlined, EyeOutlined, PaperClipOutlined } from '@ant-design/icons-vue'
import { loadDocumentPreview } from './mediaDocumentPreview'

const props = defineProps({ open: Boolean, url: String, size: Number })
const mail = shallowRef(null)
const loading = ref(false)
const error = ref('')
const expanded = ref(null)
let controller

const fields = computed(() => {
  const { from, to, cc, date } = mail.value
  return [
    { label: '发件人', value: from },
    { label: '收件人', value: to },
    { label: '抄送', value: cc },
    { label: '时间', value: date && !Number.isNaN(Date.parse(date)) ? new Date(date).toLocaleString('zh-CN') : date }
  ].filter(field => field.value)
})

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  return bytes < 1048576 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB'
}

function release() {
  controller?.abort()
  for (const file of mail.value?.attachments || []) {
    if (file.imageUrl) URL.revokeObjectURL(file.imageUrl)
  }
  mail.value = null
  expanded.value = null
  loading.value = false
  error.value = ''
}

async function load() {
  release()
  if (!props.open || !props.url) return
  controller = new AbortController()
  const { signal } = controller
  loading.value = true
  try {
    const result = await loadDocumentPreview({ url: props.url, size: props.size, type: 'email', signal })
    if (signal.aborted) return
    mail.value = result
    for (const file of result.attachments) {
      // 只预览邮件自带的栅格图，忽略正文中声明的远程地址和附件 MIME。
      if (file.imageType) file.imageUrl = URL.createObjectURL(new Blob([file.content], { type: file.imageType }))
    }
  } catch (reason) {
    if (!signal.aborted) error.value = reason.message || '邮件读取失败，请下载原件查看。'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function downloadAttachment(file) {
  const url = URL.createObjectURL(new Blob([file.content], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

watch(() => [props.open, props.url], load, { immediate: true })
onBeforeUnmount(release)
</script>

<style scoped>
.email-preview {
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: auto;
  color: var(--console-text);
  background: var(--console-surface);
  overflow-wrap: anywhere;
}

.email-state {
  display: grid;
  min-height: 100%;
  place-content: center;
  justify-items: center;
  gap: 12px;
  padding: 16px;
  color: var(--console-text-secondary);
}

article { padding: 18px clamp(14px, 3%, 32px); }
h3 { margin: 0 0 12px; font-size: 17px; font-weight: 600; color: inherit; }
dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 14px; font-size: 13px; }
dt, small { color: var(--console-text-secondary); }
dd { margin: 0; }
.email-files { border-top: 1px solid var(--console-border); padding: 6px 0; }
.email-file { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 4px 0; font-size: 13px; }
.email-file > span:nth-child(2) { flex: 1; min-width: 60px; }
.email-file img { width: 100%; max-height: 44vh; object-fit: contain; }
.email-body { border-top: 1px solid var(--console-border); padding-top: 16px; line-height: 1.8; white-space: pre-wrap; }
</style>
