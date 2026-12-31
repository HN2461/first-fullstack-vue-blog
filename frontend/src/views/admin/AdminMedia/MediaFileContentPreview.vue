<template>
  <div class="file-content">
    <div v-if="loading" class="file-state"><a-spin tip="正在读取文件" /></div>
    <div v-else-if="error" class="file-state">
      <strong>暂时无法预览</strong>
      <span>{{ error }}</span>
      <a-button size="small" @click="load">重新加载</a-button>
    </div>
    <div v-else-if="type === 'font' && font" class="font-sample" :style="{ fontFamily: font.family }">
      <p>山川湖海，春夏秋冬。</p>
      <p>Aa Bb Cc &amp; 0123456789</p>
      <p>ABCDEFGHIJKLMNOPQRSTUVWXYZ</p>
      <p>abcdefghijklmnopqrstuvwxyz</p>
    </div>
    <template v-else-if="type === 'archive'">
      <div class="file-hint">压缩包目录 · {{ result.length }} 项{{ result.length >= 3000 ? '（最多显示 3000 项）' : '' }}</div>
      <div v-for="(entry, index) in result" :key="index" class="archive-entry">
        <FolderOutlined v-if="entry.name.endsWith('/')" /><FileOutlined v-else />
        <span>{{ entry.name }}</span>
        <small>{{ entry.size.toLocaleString('zh-CN') }} B</small>
      </div>
    </template>
    <template v-else>
      <div class="file-hint">正文预览 · 完整排版请下载原件查看</div>
      <div class="file-text">{{ result || '文档中没有可提取的文字' }}</div>
    </template>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { FileOutlined, FolderOutlined } from '@ant-design/icons-vue'
import { loadDocumentPreview } from './mediaDocumentPreview'

const props = defineProps({ record: { type: Object, required: true }, type: { type: String, required: true } })
const result = shallowRef('')
const font = shallowRef(null)
const loading = ref(false)
const error = ref('')
let controller

function release() {
  controller?.abort()
  if (font.value) document.fonts.delete(font.value)
  font.value = null
  result.value = ''
  error.value = ''
}

async function load() {
  release()
  controller = new AbortController()
  const { signal } = controller
  const { url, size, originalName: fileName } = props.record
  loading.value = true
  try {
    const value = await loadDocumentPreview({ url, size, fileName, type: props.type, signal })
    if (signal.aborted) return
    if (props.type === 'font') {
      // 仅限当前预览使用，离开文件即移除字体，避免影响控制台正文。
      const face = new FontFace('Preview' + Date.now(), await value.arrayBuffer())
      await face.load()
      if (signal.aborted) return
      document.fonts.add(face)
      font.value = face
    } else {
      result.value = value
    }
  } catch (reason) {
    if (!signal.aborted) error.value = reason.message || '请下载原件查看。'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

watch(() => [props.record.url, props.type], load, { immediate: true })
onBeforeUnmount(release)
</script>

<style scoped>
.file-content {
  width: 100%;
  height: 100%;
  overflow: auto;
  color: var(--console-text);
  background: var(--console-surface);
  overflow-wrap: anywhere;
}
.file-state { display: grid; min-height: 100%; place-content: center; justify-items: center; gap: 12px; padding: 16px; }
.file-hint { position: sticky; top: 0; padding: 10px 16px; color: var(--console-text-secondary); background: var(--console-surface-muted); font-size: 12px; }
.archive-entry { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; padding: 9px 16px; border-bottom: 1px solid var(--console-border); }
.archive-entry small { color: var(--console-text-secondary); }
.file-text { padding: 16px 24px; white-space: pre-wrap; line-height: 1.8; }
.font-sample { padding: 24px; font-size: 28px; line-height: 1.7; }
</style>
