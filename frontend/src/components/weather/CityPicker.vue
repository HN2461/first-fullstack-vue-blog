<template>
  <a-select
    :value="modelValue || undefined" :mode="multiple ? 'multiple' : undefined"
    class="city-picker" :options="options" :placeholder="placeholder" :aria-label="placeholder"
    :loading="loading" show-search allow-clear :filter-option="matches"
    :not-found-content="failed ? '加载失败，请重新打开' : loading ? '正在读取区划…' : '未找到匹配地区'"
    @dropdown-visible-change="load" @change="change"
  />
</template>

<script setup>
import { shallowRef, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { getDistricts } from '@/services/location'

const props = defineProps({
  modelValue: [String, Array],
  multiple: Boolean,
  placeholder: { type: String, default: '搜索城市或区县' }
})
const emit = defineEmits(['update:modelValue'])
const options = shallowRef([])
const loading = ref(false)
const failed = ref(false)

function matches(input, item) {
  return item.label.replace(/[ /]/g, '').includes(input.trim()) || item.value.includes(input.trim())
}

function change(value) {
  if (props.multiple && value?.length > 4) {
    message.warning('最多关注 4 个城市')
    return
  }
  emit('update:modelValue', value || (props.multiple ? [] : ''))
}

async function load(open) {
  if (!open || options.value.length || loading.value) return
  loading.value = true
  failed.value = false
  try {
    options.value = await getDistricts()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(() => props.modelValue, value => load(value?.length), { immediate: true })
</script>

<style scoped>
.city-picker { width: 100%; min-width: 0; }
</style>
