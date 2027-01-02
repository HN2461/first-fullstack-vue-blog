<template>
  <a-modal
    :open="open"
    :title="entry?.id ? '编辑流水' : '新增流水'"
    :width="560"
    :confirm-loading="submitting"
    :destroy-on-close="true"
    ok-text="保存"
    cancel-text="取消"
    :body-style="{ maxHeight: '68vh', overflowY: 'auto' }"
    @ok="submit"
    @cancel="$emit('update:open', false)"
  >
    <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
      <a-form-item label="日期" name="occurredAt">
        <a-input v-model:value="form.occurredAt" type="date" />
      </a-form-item>
      <a-form-item v-if="!entry?.id" label="所属账本" name="bookId">
        <LedgerBookSelect
          v-model:value="form.bookId"
          :options="bookOptions"
          class="ledger-book-select--form"
          placeholder="请选择所属账本"
        />
      </a-form-item>
      <div class="ledger-entry-modal__grid">
        <a-form-item label="类型" name="type">
          <a-select v-model:value="form.type" :options="typeOptions" show-search option-filter-prop="label" @change="form.categoryId = undefined" />
        </a-form-item>
        <a-form-item label="分类" name="categoryId">
          <a-select
            v-model:value="form.categoryId"
            :options="categoryOptions"
            :loading="loadingCategories"
            :disabled="!form.bookId || loadingCategories"
            show-search
            option-filter-prop="label"
            placeholder="请选择分类"
          />
        </a-form-item>
      </div>
      <a-form-item label="金额" name="amount">
        <a-input-number v-model:value="form.amount" class="ledger-entry-modal__amount" :min="0.01" :precision="2" />
      </a-form-item>
      <a-form-item label="单笔备注" name="note">
        <a-textarea v-model:value="form.note" :maxlength="500" show-count :auto-size="{ minRows: 3, maxRows: 6 }" />
      </a-form-item>
      <a-form-item label="当日备注" name="dailyNote">
        <a-textarea v-model:value="form.dailyNote" :maxlength="1000" show-count :auto-size="{ minRows: 2, maxRows: 5 }" />
      </a-form-item>
      <a-form-item label="标签" name="tags">
        <a-select
          v-model:value="form.tags"
          mode="tags"
          :token-separators="[',', ' ']"
          placeholder="输入后回车添加标签"
          :max-tag-count="8"
          :options="[]"
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { createLedgerEntry, listLedgerCategories, updateLedgerEntry } from '@/services/ledger'
import { resolveWriteBookId } from './ledgerBooks'
import LedgerBookSelect from './LedgerBookSelect.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  bookId: { type: String, default: '' },
  bookOptions: { type: Array, default: () => [] },
  entry: { type: Object, default: null },
  categories: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:open', 'saved'])

const formRef = ref(null)
const submitting = ref(false)
const form = reactive({
  occurredAt: '',
  bookId: '',
  type: 'expense',
  categoryId: undefined,
  amount: null,
  note: '',
  dailyNote: '',
  tags: []
})

const typeOptions = [
  { label: '支出', value: 'expense' },
  { label: '收入', value: 'income' }
]

const rules = {
  occurredAt: [{ required: true, message: '请选择日期' }],
  bookId: [{ required: true, message: '请选择所属账本' }],
  type: [{ required: true, message: '请选择类型' }],
  categoryId: [{ required: true, message: '请选择分类' }],
  amount: [{ required: true, message: '请输入金额' }]
}

const loadingCategories = ref(false)
const localCategories = ref([])
const categoryOptions = computed(() => localCategories.value
  .filter((item) => item.bookId === form.bookId)
  .filter((item) => item.type === form.type && !item.archived)
  .map((item) => ({ label: item.name, value: item.id })))

function toDateInput(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (num) => String(num).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function resetForm() {
  form.occurredAt = toDateInput(new Date())
  form.bookId = resolveWriteBookId(props.bookId, props.bookOptions)
  form.type = 'expense'
  form.categoryId = undefined
  form.amount = null
  form.note = ''
  form.dailyNote = ''
  form.tags = []
}

watch(
  () => props.open,
  (visible) => {
    if (!visible) return
    if (props.entry?.id) {
      form.occurredAt = toDateInput(props.entry.occurredAt)
      form.bookId = props.entry.bookId || ''
      form.type = props.entry.type || 'expense'
      form.categoryId = props.entry.categoryId
      form.amount = props.entry.amount
      form.note = props.entry.note || ''
      form.dailyNote = props.entry.dailyNote || ''
      form.tags = [...(props.entry.tags || [])]
      return
    }
    resetForm()
  }
)

watch([() => props.open, () => form.bookId], async ([visible, bookId], _, onCleanup) => {
  // 从单本视图切换所属账本时，父页只加载过原账本的分类。过期响应不能覆盖新选择。
  let current = true
  onCleanup(() => { current = false })
  loadingCategories.value = false
  localCategories.value = []
  if (!props.entry?.id) form.categoryId = undefined
  if (!visible || !bookId) return
  const existing = props.categories.filter((item) => item.bookId === bookId)
  try {
    loadingCategories.value = !existing.length
    const items = existing.length ? existing : await listLedgerCategories({ bookId })
    if (!current) return
    localCategories.value = items
    if (!props.entry?.id) form.categoryId = categoryOptions.value[0]?.value
  } catch (error) {
    if (current) message.error(error.message || '分类加载失败')
  } finally {
    if (current) loadingCategories.value = false
  }
})

async function submit() {
  if (loadingCategories.value || submitting.value) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  submitting.value = true
  try {
    const payload = {
      occurredAt: form.occurredAt,
      type: form.type,
      categoryId: form.categoryId,
      amount: form.amount,
      note: form.note,
      dailyNote: form.dailyNote,
      tags: form.tags
    }
    if (props.entry?.id) {
      await updateLedgerEntry(props.entry.id, payload)
      message.success('流水已更新')
    } else {
      await createLedgerEntry({ ...payload, bookId: form.bookId })
      message.success('流水已创建')
    }
    emit('update:open', false)
    emit('saved')
  } catch (error) {
    message.error(error.message || '流水保存失败')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.ledger-entry-modal__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.ledger-entry-modal__amount {
  width: 100%;
}

@media (max-width: 640px) {
  .ledger-entry-modal__grid {
    grid-template-columns: 1fr;
  }
}
</style>
