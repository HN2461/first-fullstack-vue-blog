<template>
  <a-select
    ref="selectRef"
    :value="value"
    :options="choices"
    :title="selectedName"
    :bordered="bordered"
    :allow-clear="allowClear"
    class="ledger-book-select"
    popup-class-name="ledger-book-select-popup"
    :dropdown-match-select-width="false"
    :dropdown-style="{ width: '360px', maxWidth: 'calc(100vw - 32px)' }"
    :virtual="false"
    show-search
    option-filter-prop="label"
    @dropdown-visible-change="onDropdownVisible"
    @change="handleChange"
  >
    <template #option="{ label, preferred }">
      {{ label }}
      <a-tag v-if="preferred" color="blue" :bordered="false">首选</a-tag>
    </template>
  </a-select>
</template>

<script setup>
import { computed, ref } from 'vue'
import { getBookChoices } from './ledgerBooks'

// 下拉选项允许多行名称，关闭固定行高的虚拟列表以保持滚动与键盘选择准确。
const props = defineProps({
  value: { type: String, default: undefined },
  options: { type: Array, default: () => [] },
  bordered: { type: Boolean, default: true },
  allowClear: { type: Boolean, default: false },
  includeAll: { type: Boolean, default: false }
})

const emit = defineEmits(['update:value', 'change'])
const selectRef = ref(null)
const choices = computed(() => getBookChoices(props.options, props.includeAll))
const selectedName = computed(() => props.value === 'all'
  ? '全部账本'
  : props.options.find((item) => item.value === props.value)?.label || '')

function onDropdownVisible(open) {
  // 单选组件会自动滚到当前选项。列表较长时也要让首选账本在展开时可见。
  if (open) requestAnimationFrame(() => selectRef.value?.scrollTo({ index: 0, align: 'top' }))
}

function handleChange(value) {
  const next = value ?? (props.includeAll ? 'all' : undefined)
  emit('update:value', next)
  emit('change', next)
}
</script>

<style scoped>
.ledger-book-select {
  width: 280px;
  max-width: 100%;
  min-width: 0;
}

.ledger-book-select--form {
  width: 100%;
}

@media (max-width: 760px) {
  .ledger-book-select {
    width: 100% !important;
  }
}

:global(.ledger-book-select-popup .ant-select-item-option-content) {
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.6;
}
</style>
