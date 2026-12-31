<template>
  <a-modal open :title="item.title" :width="920" :footer="null" @cancel="$emit('close')">
    <div class="preview">
      <a-radio-group v-if="item.landscape && item.portrait" v-model:value="vertical" button-style="solid">
        <a-radio-button :value="false">横屏</a-radio-button>
        <a-radio-button :value="true">竖屏</a-radio-button>
      </a-radio-group>
      <a-alert v-if="error" :message="error" type="error" show-icon />
      <a-spin :spinning="loading">
        <video v-if="url" :src="url" :poster="poster" controls playsinline>
          <track v-if="captions" :src="captions" kind="captions" label="中文" srclang="zh" default />
        </video>
        <div v-else style="height: 240px" />
      </a-spin>
      <p v-if="item.description">{{ item.description }}</p>
    </div>
  </a-modal>
</template>

<script setup>
import { ref, watch } from 'vue'
import { readResourceBlob } from '@/services/resources'
import { selectFilm } from '@/services/promo'
const props = defineProps({ item: { type: Object, required: true } })
defineEmits(['close'])
const vertical = ref(!props.item.landscape)
const url = ref('')
const poster = ref('')
const captions = ref('')
const error = ref('')
const loading = ref(false)

// 管理端预览必须携带登录凭证，换方向或关闭时同时释放视频、封面和字幕。
watch(vertical, async (value, _, cleanup) => {
  const { video, poster: image } = selectFilm(props.item, value)
  const controller = new AbortController()
  const { signal } = controller
  cleanup(() => {
    controller.abort()
    for (const entry of [url, poster, captions]) {
      if (entry.value) URL.revokeObjectURL(entry.value)
      entry.value = ''
    }
  })
  loading.value = true
  error.value = ''
  try {
    const [content, cover] = await Promise.all([
      readResourceBlob(video.url, { signal }),
      image && readResourceBlob(image.url, { signal })
    ])
    if (signal.aborted) return
    if (cover) poster.value = URL.createObjectURL(cover)
    if (props.item.captions) captions.value = URL.createObjectURL(new Blob([props.item.captions], { type: 'text/vtt' }))
    url.value = URL.createObjectURL(content)
  } catch (reason) {
    if (!signal.aborted) error.value = reason.message
  } finally {
    if (!signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>

<style scoped>
.preview { display: grid; gap: 14px; max-height: 72dvh; overflow: auto; }
video { display: block; width: 100%; height: min(57dvh, 520px); object-fit: contain; background: #060e19; }
p { margin: 0; overflow-wrap: anywhere; }
</style>
