<template>
  <a-modal
    :open="open" title="新建文件夹" ok-text="创建文件夹" cancel-text="取消"
    :confirm-loading="submitting" :mask-closable="false" :closable="!submitting"
    :body-style="{ maxHeight: '60dvh', overflow: 'hidden' }" @ok="submit" @cancel="close"
  >
    <a-form layout="vertical" class="media-quick-create" @finish="submit">
      <a-form-item label="文件夹名称" required>
        <a-input v-model:value="name" autofocus maxlength="40" placeholder="输入文件夹名称" @press-enter.prevent="submit" />
      </a-form-item>
      <a-form-item label="上级文件夹">
        <a-select
          v-model:value="parent" allow-clear show-search option-filter-prop="label"
          :options="options" placeholder="根目录"
        />
      </a-form-item>
      <a-form-item label="用途说明">
        <a-textarea v-model:value="description" :rows="2" maxlength="200" placeholder="可选" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { getMediaCategoryParentOptions, getMediaCategoryPath } from './mediaCategoryOptions'

const props = defineProps({
  open: Boolean, submitting: Boolean, currentUserId: String, initialParentId: String,
  categories: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:open', 'create'])
const name = ref('')
const description = ref('')
const parent = ref()
const options = computed(() => getMediaCategoryParentOptions(props.categories, props.currentUserId)
  .map((item) => ({ value: item.id, label: getMediaCategoryPath(item, props.categories) })))

watch(() => props.open, (open) => {
  if (!open) return
  name.value = ''
  description.value = ''
  parent.value = props.initialParentId || undefined
}, { immediate: true })

function close() {
  if (!props.submitting) emit('update:open', false)
}

function submit() {
  if (props.submitting) return
  if (!name.value.trim()) return message.warning('请输入文件夹名称')
  if (parent.value && !options.value.some((item) => item.value === parent.value)) return message.warning('上级文件夹已变更，请重新选择')
  emit('create', { name: name.value.trim(), description: description.value.trim(), parentId: parent.value || null })
}
</script>

<style scoped>
.media-quick-create { max-height: 60dvh; overflow-y: auto; padding-inline: 2px; }
.media-quick-create :deep(.ant-form-item:last-child) { margin-bottom: 0; }
</style>
