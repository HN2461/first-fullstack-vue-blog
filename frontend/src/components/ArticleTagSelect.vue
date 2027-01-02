<template>
  <a-select mode="multiple" show-search allow-clear :value="value" option-filter-prop="label" placeholder="选择标签"
    :options="options" :loading="loading" :filter-option="false" :max-tag-count="4"
    @update:value="items => emit('update:value', items || [])" @search="search" @popup-scroll="more" />
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { listArticleTagOptions } from '@/services/admin'

const props = defineProps({ value: Array, extraIds: Array, created: Object })
const emit = defineEmits(['update:value', 'loaded'])
const tags = ref([])
const matches = ref([])
const loading = ref(false)
let page = 0
let total = 0
let keyword = ''
let generation = 0
let timer
const options = computed(() => tags.value.filter(item => matches.value.includes(item.id) || props.value?.includes(item.id))
  .map(item => ({ label: item.name, value: item.id })))

function merge(items) {
  const map = new Map(tags.value.map(row => [row.id, row]))
  for (const item of items) map.set(item.id, item)
  tags.value = [...map.values()]
  emit('loaded', tags.value)
}

// 只补齐选中项和发布对比需要的标签，选中过的名称在本次编辑期间保留。
watch(() => [...(props.value || []), ...(props.extraIds || [])], async ids => {
  const missing = [...new Set(ids)].filter(id => !tags.value.some(row => row.id === id))
  if (!missing.length) return
  try {
    const result = await listArticleTagOptions({ ids: missing.join(','), pageSize: 100 })
    merge(result.items)
  } catch (error) {
    message.error(error.message || '读取已选标签失败')
  }
}, { immediate: true })

watch(() => props.created, row => {
  if (row) merge([row])
})

async function fetchPage(token) {
  loading.value = true
  try {
    const result = await listArticleTagOptions({ keyword, page: page + 1, pageSize: 40 })
    if (token !== generation) return
    page += 1
    total = result.items.length ? result.total : matches.value.length
    matches.value.push(...result.items.map(item => item.id))
    merge(result.items)
  } catch (error) {
    if (token === generation) message.error(error.message || '标签加载失败')
  } finally {
    if (token === generation) loading.value = false
  }
}

function search(value) {
  clearTimeout(timer)
  const token = ++generation
  keyword = value.trim()
  page = total = 0
  matches.value = []
  timer = setTimeout(() => fetchPage(token), 220)
}

function more({ target }) {
  if (!loading.value && matches.value.length < total && target.scrollTop + target.clientHeight >= target.scrollHeight - 24) fetchPage(generation)
}

fetchPage(generation)
onBeforeUnmount(() => {
  generation += 1
  clearTimeout(timer)
})
</script>
