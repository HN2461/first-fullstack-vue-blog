<template>
  <a-modal v-if="record" open width="740px" :title="video ? '提取视频封面' : '处理图片副本'" ok-text="另存为新资源"
    :body-style="{ maxHeight: '67vh', overflowY: 'auto' }" :confirm-loading="saving" :ok-button-props="{ disabled: !ready }"
    @cancel="close" @ok="save">
    <a-spin v-if="loading" tip="正在读取原件" />
    <a-alert v-if="error" type="error" show-icon :message="error" />
    <div class="derivative">
      <video v-if="source && video" ref="videoEl" controls :src="source" preload="auto" @loadeddata="loaded" @seeked="draw" @error="fail" />
      <img v-else-if="source" ref="imageEl" :src="source" hidden alt="" @load="loaded" @error="fail">
      <canvas ref="preview" v-show="ready" aria-label="另存预览" />
    </div>
    <template v-if="ready">
      <p>{{ originalWidth }} × {{ originalHeight }} · {{ record.mimeType }} · {{ size(record.size) }}。另存时移除原始元数据，原文件保留。</p>
      <a-button v-if="video" size="small" @click="capture">使用当前帧</a-button>
      <a-form layout="vertical" class="image-options">
        <a-form-item label="输出宽度（像素）">
          <a-input-number v-model:value="width" :min="1" :max="4096" :precision="0" />
        </a-form-item>
        <a-form-item label="输出格式">
          <a-select v-model:value="format" show-search option-filter-prop="label" :options="formats" />
        </a-form-item>
        <a-form-item label="质量（PNG 无损）">
          <a-input-number v-model:value="quality" :min="10" :max="100" :disabled="format === 'png'" />
        </a-form-item>
        <a-form-item v-for="field in sides" :key="field.key" :label="field.name + '裁剪（%）'">
          <a-input-number v-model:value="crop[field.key]" :min="0" :max="49" :precision="0" />
        </a-form-item>
        <a-form-item label="右下角文字水印">
          <a-input v-model:value="watermark" :maxlength="40" allow-clear />
        </a-form-item>
      </a-form>
      <span>输出 {{ dimensions.w }} × {{ dimensions.h }} 像素，长边不超过 4096。</span>
    </template>
    <a-progress v-if="saving" :percent="progress" />
  </a-modal>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onDeactivated, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { downloadAdminMedia, uploadAdminMedia } from '@/services/admin'
import { size } from './maintenance/format'

const emit = defineEmits(['changed'])
const record = ref(null)
const source = ref()
const imageEl = ref(null)
const videoEl = ref(null)
const preview = ref(null)
const ready = ref(false)
const loading = ref(false)
const saving = ref(false)
const progress = ref(0)
const error = ref('')
const originalWidth = ref(0)
const originalHeight = ref(0)
const width = ref(1024)
const quality = ref(85)
const format = ref('jpg')
const watermark = ref('')
const crop = reactive({ left: 0, right: 0, top: 0, bottom: 0 })
const sides = Object.entries({ left: '左侧', right: '右侧', top: '顶部', bottom: '底部' }).map(([key, name]) => ({ key, name }))
const formats = ['jpg', 'webp', 'png'].map((value) => ({ label: value.toUpperCase(), value }))
const video = computed(() => record.value?.mimeType.startsWith('video/'))
let controller
const dimensions = computed(() => {
  const sw = originalWidth.value * (100 - crop.left - crop.right) / 100
  const sh = originalHeight.value * (100 - crop.top - crop.bottom) / 100
  const ratio = Math.min((width.value || 1) / sw, 4096 / sw, 4096 / sh)
  return { sw, sh, w: Math.max(1, Math.round(sw * ratio)), h: Math.max(1, Math.round(sh * ratio)) }
})

function close() {
  controller?.abort()
  controller = null
  ready.value = false
  record.value = null
  if (source.value) URL.revokeObjectURL(source.value)
  source.value = undefined
}

function fail() {
  loading.value = false
  error.value = '浏览器无法解码此格式，请下载原件后处理。'
}

/**
 * 读取已授权的公开素材到本地临时对象，限制大文件解码开销。
 * @param {object} file 自建目录的图片或视频。
 * @returns {Promise<void>} 加载后展示预览，关闭时撤销临时地址。
 * @throws {Error} 下载失败或浏览器格式不支持时展示错误，不写入原件。
 */
async function open(file) {
  close()
  if (file.accessScope !== 'public' || file.scene !== 'admin-library') return
  if (file.size > 128 * 1024 * 1024) return message.warning('在线处理支持 128 MB 以内的文件')
  error.value = ''
  record.value = file
  loading.value = true
  for (const key of Object.keys(crop)) crop[key] = 0
  watermark.value = ''
  const request = new AbortController()
  controller = request
  try {
    const blob = await downloadAdminMedia(file.id, { signal: request.signal })
    if (request === controller) source.value = URL.createObjectURL(blob)
  } catch (cause) {
    if (request === controller) error.value = cause.message
  } finally {
    if (request === controller) loading.value = false
  }
}

async function loaded() {
  const el = video.value ? videoEl.value : imageEl.value
  if (!el) return
  originalWidth.value = el.videoWidth || el.naturalWidth
  originalHeight.value = el.videoHeight || el.naturalHeight
  width.value = Math.min(originalWidth.value, 4096)
  ready.value = true
  await nextTick()
  draw()
}

function capture() {
  videoEl.value?.pause()
  draw()
}

// 仅输出重新编码的像素。浏览器原件和已有引用不随裁剪、格式、水印设置变化。
function draw() {
  if (!ready.value || !preview.value) return
  const { sw, sh, w, h } = dimensions.value
  const canvas = preview.value
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (format.value === 'jpg') {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(video.value ? videoEl.value : imageEl.value, originalWidth.value * crop.left / 100, originalHeight.value * crop.top / 100, sw, sh, 0, 0, w, h)
  if (watermark.value) {
    const font = Math.max(10, Math.round(w / 32))
    ctx.font = font + 'px sans-serif'
    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(255,255,255,.9)'
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 4
    ctx.fillText(watermark.value, w * 0.97, h * 0.95, w * 0.94)
  }
}

async function save() {
  if (!ready.value || saving.value) return
  const request = controller
  const original = record.value
  saving.value = true
  progress.value = 0
  try {
    const mime = 'image/' + (format.value === 'jpg' ? 'jpeg' : format.value)
    const blob = await new Promise((resolve) => preview.value.toBlob(resolve, mime, quality.value / 100))
    if (controller !== request) return
    if (!blob || blob.type !== mime) throw new Error('浏览器无法导出此格式')
    const name = original.originalName.replace(/\.[^.]+$/, '') + '-副本.' + format.value
    await uploadAdminMedia(new File([blob], name, { type: mime }), {
      categoryId: original.categoryId, category: original.category, signal: request.signal,
      onUploadProgress: (e) => { if (e.total) progress.value = Math.round(100 * e.loaded / e.total) }
    })
    message.success('已另存到原目录')
    emit('changed')
    close()
  } catch (cause) {
    if (!request.signal.aborted) message.error(cause.message)
  } finally {
    saving.value = false
  }
}

watch([width, crop, watermark, format], draw)
defineExpose({ open })
onBeforeUnmount(close)
onDeactivated(close)
</script>

<style scoped>
.derivative { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; justify-content: center; }
.derivative canvas, .derivative video { max-width: 100%; max-height: 220px; object-fit: contain; }
.derivative video { max-height: 152px; }
.image-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 0 12px; }
.image-options .ant-input-number { width: 100%; }
</style>
