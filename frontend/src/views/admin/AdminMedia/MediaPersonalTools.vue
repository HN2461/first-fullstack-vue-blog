<template>
  <a-modal v-if="record" open :title="record.originalName" :footer="null" width="720px" :mask-closable="!busy"
    :closable="!busy" :keyboard="!busy" :body-style="{ maxHeight: '66vh', overflowY: 'auto' }" @cancel="close">
    <div class="personal-tools">
      <a-space wrap>
        <a-checkbox v-model:checked="favorite">我的收藏</a-checkbox>
        <span>个人标签</span>
      </a-space>
      <a-select v-model:value="tags" mode="tags" allow-clear show-search option-filter-prop="label" :options="options"
        placeholder="输入标签后回车，每项最多 24 字，最多 15 项" />
      <a-button type="primary" :loading="busy" @click="save">保存收藏和标签</a-button>
      <template v-if="versionable">
        <a-divider orientation="left">文件版本</a-divider>
        <a-alert message="添加版本会将新文件独立保存。设为当前仅切换版本组的首选文件，历史链接和现有业务引用保持原样。" show-icon type="info" />
        <a-spin v-if="loading" tip="读取版本记录" />
        <a-alert v-else-if="error" type="error" :message="error">
          <template #action><a-button @click="load">重试</a-button></template>
        </a-alert>
        <template v-else-if="versions">
          <div v-for="entry in versions.entries" :key="entry.id" class="version">
            <div>
              <strong>V{{ entry.number }}　{{ entry.originalName }}</strong>
              <a-tag v-if="entry.id === versions.current" color="blue">当前</a-tag>
              <div>{{ size(entry.size) }} · {{ new Date(entry.addedAt).toLocaleString('zh-CN') }}</div>
              <small>{{ entry.note }}</small>
            </div>
            <a-space wrap>
              <a-button size="small" @click="downloads.downloadSingleMedia(entry)">下载</a-button>
              <a-button v-if="entry.id !== versions.current" size="small" :disabled="busy" @click="update({ action: 'restore', mediaId: entry.id })">设为当前</a-button>
            </a-space>
          </div>
          <a-input v-model:value="note" placeholder="新版本说明（可选）" :maxlength="120" />
          <a-space wrap>
            <a-upload :before-upload="upload" :show-upload-list="false" :disabled="busy">
              <a-button :loading="busy">上传新版本</a-button>
            </a-upload>
            <a-popconfirm v-if="versions.entries.length > 1" title="解除整个版本组？保留所有文件和业务引用，版本顺序与说明将被移除。" @confirm="update({ action: 'unlink' })">
              <a-button danger :disabled="busy">解除版本组</a-button>
            </a-popconfirm>
            <a-button v-if="controller" @click="controller.abort()">取消上传</a-button>
          </a-space>
          <a-progress v-if="controller" :percent="progress" />
        </template>
      </template>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, ref, shallowRef, onBeforeUnmount, onDeactivated } from 'vue'
import { message } from 'ant-design-vue'
import http from '@/services/http'
import { uploadAdminMedia } from '@/services/admin'
import { useMediaDownloads } from './useMediaDownloads'
import { size } from './maintenance/format'

defineProps({ options: { type: Array, default: () => [] } })
const emit = defineEmits(['changed'])
const record = ref(null)
const favorite = ref(false)
const tags = ref([])
const versions = ref(null)
const note = ref('')
const error = ref('')
const busy = ref(false)
const loading = ref(false)
const progress = ref(0)
const controller = shallowRef(null)
const versionable = computed(() => record.value?.scene === 'admin-library' && !record.value.systemManaged && record.value.lifecycleStatus === 'retained')
const downloads = useMediaDownloads({})
const base = '/api/admin/media-library/'
let generation = 0

/**
 * 打开指定资源的个人整理工具。
 * @param {object} file 当前用户的公开资源。
 * @param {object} mark 已加载的标记，未标记时按空值处理。
 * @returns {void} 版本异步加载；切换资源时丢弃旧请求。
 * @throws {Error} 请求失败展示重试入口。
 */
function open(file, mark) {
  record.value = file
  favorite.value = Boolean(mark?.favorite)
  tags.value = [...(mark?.tags || [])]
  versions.value = null
  note.value = ''
  if (versionable.value) load()
}

function close() {
  generation++
  controller.value?.abort()
  record.value = null
}

async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const result = await http.get(base + 'versions/' + record.value.id)
    if (generation === current) versions.value = result
  } catch (cause) {
    if (generation === current) error.value = cause.message
  } finally {
    if (generation === current) loading.value = false
  }
}

async function save() {
  if (busy.value) return
  busy.value = true
  try {
    await http.patch(base + 'marks/' + record.value.id, { tags: tags.value, favorite: favorite.value })
    emit('changed')
    message.success('个人标记已保存')
    close()
  } catch (cause) {
    message.error(cause.message)
  } finally {
    busy.value = false
  }
}

function upload(file) {
  if (!busy.value) update({ action: 'add', note: note.value }, file)
  return false
}

async function update(input, file) {
  if (busy.value) return
  busy.value = true
  const source = record.value
  let uploaded
  try {
    if (file) {
      progress.value = 0
      controller.value = new AbortController()
      uploaded = await uploadAdminMedia(file, {
        categoryId: source.categoryId, category: source.category, signal: controller.value.signal,
        onUploadProgress: (e) => { if (e.total) progress.value = Math.min(99, Math.round(e.loaded / e.total * 100)) }
      })
      controller.value = null
      input.mediaId = uploaded.id
    }
    const result = await http.post(base + 'versions/' + source.id, input)
    if (record.value?.id === source.id) versions.value = result
    note.value = ''
    message.success('版本记录已更新')
  } catch (cause) {
    message.error((uploaded ? '新文件已保留在原目录，未确认版本关联。' : '') + cause.message)
    if (record.value) await load()
  } finally {
    controller.value = null
    busy.value = false
    emit('changed')
  }
}

defineExpose({ open })
onBeforeUnmount(close)
onDeactivated(close)
</script>

<style scoped>
.personal-tools { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.personal-tools > button { justify-self: start; }
.personal-tools .ant-divider { margin: 4px 0; }
.version { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding-bottom: 12px; border-bottom: 1px solid var(--console-border); overflow-wrap: anywhere; }
.version > div { min-width: 0; }
.version .ant-tag { margin-left: 6px; }
</style>
