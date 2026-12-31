<template>
  <a-modal open title="上传宣传视频" :width="680" :confirm-loading="saving" :closable="!saving" :keyboard="!saving"
           :mask-closable="false" ok-text="保存草稿" :cancel-button-props="{ disabled: saving }" @ok="save" @cancel="emit('close')">
    <a-form layout="vertical" class="promo-form">
      <a-form-item label="版本名称" required>
        <a-input v-model:value="form.title" maxlength="80" show-count placeholder="例如 浩南驿站 · 两分钟认识我们" />
      </a-form-item>
      <a-form-item label="公开简介">
        <a-textarea v-model:value="form.description" maxlength="240" :rows="2" />
      </a-form-item>
      <div class="assets">
        <label v-for="field in fields" :key="field.key">
          <span>{{ field.name }}</span>
          <input :accept="field.accept" type="file" :disabled="saving" @change="pick($event, field)" />
          <a-button v-if="field.file" type="link" size="small" :disabled="saving" @click.prevent="clear(field)">移除</a-button>
        </label>
      </div>
      <p>至少选择一个方向。MP4 使用 H.264 编码，单片最高 160 MB。两版需使用相同时间轴。</p>
      <a-checkbox v-model:checked="form.allowDownload">在播放页提供下载按钮</a-checkbox>
      <a-progress v-if="saving" :percent="progress" />
      <a-alert v-if="error" type="error" :message="error" show-icon />
    </a-form>
  </a-modal>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { uploadResource } from '@/services/resources'
import http from '@/services/http'
import { adminPromoUrl } from '@/services/promo'

const emit = defineEmits(['close', 'saved'])
const form = reactive({ title: '', description: '', allowDownload: false })
const saving = ref(false)
const error = ref('')
const progress = ref(0)
const fields = reactive([
  { key: 'landscape', name: '横屏影片', accept: '.mp4', scene: 'promo-video' },
  { key: 'portrait', name: '竖屏影片', accept: '.mp4', scene: 'promo-video' },
  { key: 'poster', name: '横屏封面', accept: '.jpg,.jpeg,.webp,.png', scene: 'promo-poster' },
  { key: 'mobilePoster', name: '竖屏封面', accept: '.jpg,.jpeg,.webp,.png', scene: 'promo-poster' },
  { key: 'captions', name: '中文字幕', accept: '.srt,.vtt' }
])

function pick(event, field) {
  field.input = event.target
  field.file = event.target.files[0]
  field.id = null
}
function clear(field) {
  field.input.value = ''
  field.file = field.id = null
}

async function save() {
  if (saving.value) return
  const selected = fields.filter(item => item.file)
  if (!form.title.trim() || !selected.some(f => f.scene === 'promo-video')) {
    error.value = '请填写名称并选择横屏或竖屏影片'
    return
  }
  saving.value = true
  error.value = ''
  progress.value = 0
  try {
    const payload = { ...form }
    for (const [index, item] of selected.entries()) {
      // 按顺序上传以免同时占用两条大文件通道，重试只重传失败或替换的文件。
      if (item.scene) {
        if (!item.id) {
          const file = await uploadResource(item.file, {
            scene: item.scene,
            onProgress: e => { progress.value = Math.floor(99 * (index + e.loaded / (e.total || item.file.size)) / selected.length) }
          })
          item.id = file.mediaId
        }
        payload[item.key] = item.id
      } else {
        if (item.file.size > 96000) throw new Error('字幕文件过大')
        payload.captions = await item.file.text()
      }
    }
    await http.post(adminPromoUrl, payload)
    emit('saved')
  } catch (reason) {
    error.value = reason.message
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.promo-form { max-height: 65dvh; overflow-y: auto; padding-inline: 2px 12px; }
.assets label { display: flex; gap: 10px; align-items: center; min-height: 48px; border-bottom: 1px solid var(--console-border); }
.assets span { flex: none; }
.assets input { min-width: 0; flex: 1; }
.assets input::file-selector-button { color: var(--console-primary); background: var(--console-primary-soft); border: 0; border-radius: 4px; padding: 5px 12px; cursor: pointer; }
p { margin: 14px 0; color: var(--console-text-secondary); }
.promo-form :deep(.ant-alert) { margin-top: 12px; }
</style>
