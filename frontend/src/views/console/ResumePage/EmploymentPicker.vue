<template>
  <a-button v-if="auth.menuPaths.includes('/console/work-journal/employments')" @click="show">从工作经历添加</a-button>
  <a-modal :open="open" title="添加工作经历" ok-text="添加到简历" :ok-button-props="{ disabled: !selected }"
    :body-style="{ maxHeight: '62vh', overflowY: 'auto' }" @cancel="open = false" @ok="add">
    <a-form layout="vertical">
      <a-form-item label="选择经历">
        <a-select v-model:value="selected" :loading="busy" show-search option-filter-prop="label"
          :options="items.map(item => ({ value: item.id, label: [item.company, item.role, item.startDate].join(' / ') }))" />
      </a-form-item>
      <a-form-item v-if="current" label="工作说明">
        <a-textarea v-model:value="current.description" :rows="5" show-count :maxlength="1200" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { listEmployments } from '@/services/workJournal'

const emit = defineEmits(['add'])
const auth = useAuthStore()
const open = ref(false)
const busy = ref(false)
const selected = ref()
const items = ref([])
const current = computed(() => items.value.find(row => row.id === selected.value))

async function show() {
  open.value = true
  if (busy.value) return
  busy.value = true
  items.value = []
  selected.value = undefined
  try {
    // 只映射简历需要的字段，不能把联系人、地址、考勤或备注随资料带入简历。
    items.value = (await listEmployments()).map(row => ({
      id: row.id, company: row.company.slice(0, 100), role: row.position.slice(0, 100),
      startDate: row.startedOn, endDate: row.endedOn, description: row.workContent.slice(0, 1200)
    }))
  } catch (error) {
    message.error(error.message || '工作经历加载失败')
  } finally {
    busy.value = false
  }
}

function add() {
  if (!current.value) return
  const { company, role, startDate, endDate, description } = current.value
  emit('add', { company, role, startDate, endDate, description })
  open.value = false
}
</script>
