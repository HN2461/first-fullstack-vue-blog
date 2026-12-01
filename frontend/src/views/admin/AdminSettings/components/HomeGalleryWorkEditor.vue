<template>
  <a-modal
    :open="open" :title="work?.id ? '编辑首页作品' : '添加首页作品'"
    :width="580" :body-style="bodyStyle" :ok-text="work?.id ? '更新作品' : '加入作品库'" cancel-text="取消"
    destroy-on-close @ok="accept" @cancel="close"
  >
    <a-form layout="vertical" class="gallery-work-form">
      <a-form-item label="类型">
        <a-radio-group v-model:value="draft.kind">
          <a-radio-button value="image">图片作品</a-radio-button>
          <a-radio-button value="link">外部作品链接</a-radio-button>
        </a-radio-group>
      </a-form-item>
      <div class="gallery-work-form__pair">
        <a-form-item label="作品名称" required>
          <a-input v-model:value="draft.title" :maxlength="100" placeholder="例如：午夜的书桌" />
        </a-form-item>
        <a-form-item label="分类" required>
          <a-auto-complete v-model:value="draft.category" :options="categoryOptions" placeholder="选择或输入分类" :filter-option="matchesCategory" />
        </a-form-item>
      </div>
      <a-form-item v-if="draft.kind === 'link'" label="作品网址" required>
        <a-input v-model:value="draft.linkUrl" :maxlength="2048" placeholder="https://…" />
      </a-form-item>
      <a-form-item :label="draft.kind === 'link' ? '封面（可选）' : '作品图片'" :required="draft.kind === 'image'">
        <div v-if="draft.imageMediaId" class="gallery-work-form__cover">
          <img v-if="draft.imageUrl" :src="draft.imageUrl" alt="已选作品图片">
          <span v-else>原图片暂不可用</span>
          <a-button size="small" @click="clearImage">移除图片</a-button>
        </div>
        <a-space wrap>
          <a-button @click="pickerOpen = true">选择公开图片</a-button>
          <ResourceUpload scene="home-gallery-image" accept="image/jpeg,image/png,image/webp,image/gif" :show-list="false" button-text="上传图片" @uploaded="selectImage" />
        </a-space>
      </a-form-item>
      <a-form-item label="署名或说明">
        <a-input v-model:value="draft.credit" :maxlength="120" placeholder="作者、作品出处或一行说明" />
      </a-form-item>
    </a-form>
  </a-modal>
  <ResourcePicker v-model:open="pickerOpen" scene="home-gallery-image" :selected-ids="draft.imageMediaId ? [draft.imageMediaId] : []" @select="selectImage" />
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import ResourceUpload from '@/components/resources/ResourceUpload.vue'
import ResourcePicker from '@/components/resources/ResourcePicker.vue'

const props = defineProps({ open: Boolean, work: { type: Object, default: null }, categories: { type: Array, default: () => [] } })
const emit = defineEmits(['update:open', 'accept'])
const pickerOpen = ref(false)
const bodyStyle = { maxHeight: '68vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
const draft = reactive({})
const categoryOptions = computed(() => props.categories.map((category) => ({ value: category })))

watch(() => props.open, (open) => {
  pickerOpen.value = false
  if (open) Object.assign(draft, { id: '', title: '', kind: 'image', category: '', credit: '', linkUrl: '', imageMediaId: '', imageUrl: '' }, props.work)
}, { immediate: true })

function matchesCategory(input, option) {
  return option.value.toLowerCase().includes(input.trim().toLowerCase())
}

function selectImage(resource) {
  draft.imageMediaId = resource.mediaId || resource.id
  draft.imageUrl = resource.url
}

function clearImage() {
  draft.imageMediaId = ''
  draft.imageUrl = ''
}

function close() {
  emit('update:open', false)
}

function accept() {
  const title = draft.title.trim()
  const category = draft.category.trim()
  if (!title || !category) return message.warning('请填写作品名称和分类')
  if (category.length > 40) return message.warning('分类名称最多 40 个字符')
  if (draft.kind === 'image' && !draft.imageMediaId) return message.warning('请选择或上传图片')
  const linkUrl = draft.linkUrl?.trim() || ''
  if (draft.kind === 'link') {
    try {
      const url = new URL(linkUrl)
      if (!/^https?:\/\//i.test(linkUrl) || /[\s\\]/u.test(linkUrl) || !url.hostname || url.username || url.password) throw new Error()
    } catch {
      return message.warning('请填写有效的 HTTP 或 HTTPS 作品网址')
    }
  }
  const work = {
    id: draft.id || 'work-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (part) => part.toString(36)).join('-'),
    title, category, kind: draft.kind, credit: draft.credit.trim()
  }
  if (work.kind === 'link') work.linkUrl = linkUrl
  if (draft.imageMediaId) Object.assign(work, { imageMediaId: draft.imageMediaId, imageUrl: draft.imageUrl })
  emit('accept', work)
  close()
}
</script>

<style scoped>
.gallery-work-form { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.gallery-work-form__pair { display: grid; grid-template-columns: 1.4fr 1fr; gap: 12px; }
.gallery-work-form__cover { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.gallery-work-form__cover img { width: 104px; height: 68px; object-fit: cover; border-radius: 4px; }
.gallery-work-form :deep(.ant-form-item:last-child) { margin-bottom: 0; }
@media (max-width: 560px) { .gallery-work-form__pair { grid-template-columns: 1fr; gap: 0; } }
</style>
