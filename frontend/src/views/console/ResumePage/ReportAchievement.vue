<template>
  <a-button v-if="periods.length" @click="show">从报告提取</a-button>
  <a-modal :open="open" title="提取工作成果" :body-style="{ maxHeight: '65vh', overflowY: 'auto' }" ok-text="添加到简历"
    :ok-button-props="{ disabled: !selected || !excerpt.trim() }" @cancel="open = false" @ok="insert">
    <a-form layout="vertical">
      <a-form-item label="已定稿报告">
        <a-select v-model:value="selected" show-search allow-clear option-filter-prop="label" :loading="loading"
          :options="reports.map(row => ({ value: row.id, label: row.company + ' / ' + row.title }))" @change="choose" />
      </a-form-item>
      <div class="achievement-source">{{ source }}</div>
      <a-form-item label="摘录或改写为简历内容">
        <a-textarea v-model:value="excerpt" :maxlength="500" :rows="4" show-count />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { listWorkReports } from '@/services/workJournal'

const emit = defineEmits(['add'])
const auth = useAuthStore()
const periods = computed(() => ['week', 'month'].filter(period => auth.menuPaths.includes('/console/work-journal/' + period + 'ly')))
const reports = ref([])
const selected = ref()
const open = ref(false)
const loading = ref(false)
const excerpt = ref('')
const source = ref('')

function choose(id) {
  source.value = reports.value.find(item => item.id === id)?.contentMarkdown || ''
  excerpt.value = ''
}

async function show() {
  open.value = true
  loading.value = true
  selected.value = undefined
  reports.value = []
  choose()
  try {
    const results = await Promise.all(periods.value.map(period => listWorkReports({ status: 'final', period, pageSize: 30 })))
    reports.value = results.flatMap(row => row.items)
  } catch (error) {
    message.error(error.message || '报告加载失败')
  } finally {
    loading.value = false
  }
}

function insert() {
  if (!selected.value || !excerpt.value.trim()) return
  emit('add', excerpt.value.trim())
  open.value = false
}
</script>

<style scoped>
.achievement-source {
  max-height: 22vh;
  overflow-y: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
