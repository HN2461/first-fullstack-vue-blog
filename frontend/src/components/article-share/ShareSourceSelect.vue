<template>
  <a-select
    v-if="category" :value="value" :options="options" :loading="loading" show-search
    option-filter-prop="label" placeholder="搜索文章目录" @change="change"
  />
  <a-select
    v-else :value="selection" :options="options" :mode="multiple ? 'multiple' : undefined"
    label-in-value show-search allow-clear :filter-option="false" :max-tag-count="3"
    :loading="loading" :disabled="!ready && selectedIds().length > 0"
    :search-value="searchText" :auto-clear-search-value="false"
    :placeholder="multiple ? '按标题搜索并选择 2 至 100 篇文章' : '搜索已发布文章'"
    :not-found-content="loading ? '正在查询…' : error ? '加载失败' : '没有匹配的已发布文章'"
    @search="search" @popup-scroll="scroll" @change="change"
  />
  <a-alert v-if="error" type="error" :message="error" show-icon>
    <template #action><a-button size="small" :loading="loading" @click="load">重试</a-button></template>
  </a-alert>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { message } from 'ant-design-vue'
import { useShareSources } from './useShareSources'

const props = defineProps({ value: [String, Array], multiple: Boolean, category: Boolean })
const emit = defineEmits(['update:value', 'change'])
const selectedIds = () => Array.isArray(props.value) ? props.value : props.value ? [props.value] : []
const { options, labels, searchText, loading, ready, error, load, search, scroll, stop } =
  useShareSources({ category: props.category, selectedIds })

const selection = computed(() => {
  const items = selectedIds().map(value => ({ value, label: labels.value.get(value) || '读取文章标题…' }))
  return props.multiple ? items : items[0]
})

function change(input) {
  if (props.multiple && input?.length > 100) {
    message.warning('一次最多分享 100 篇文章')
    return
  }
  const value = props.category ? input : props.multiple ? (input || []).map(item => item.value) : input?.value
  emit('update:value', value)
  emit('change', value)
  if (!props.multiple && !props.category && searchText.value) search('')
}

// 外部链接带入的文章可能已下架。只有成功查询后才移除失效项，网络失败不改选择。
watch(ready, loaded => {
  if (!loaded || props.category) return
  const valid = selectedIds().filter(id => labels.value.get(id))
  if (valid.length === selectedIds().length) return
  emit('update:value', props.multiple ? valid : valid[0])
  emit('change')
  message.warning('部分文章已不可分享，请重新选择')
})

onMounted(load)
onBeforeUnmount(stop)
</script>
