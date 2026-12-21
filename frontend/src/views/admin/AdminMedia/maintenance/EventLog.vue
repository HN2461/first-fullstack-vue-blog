<template>
  <BlogTable :api-fn="load" :columns="columns" :params="{ action }" height="100%" :scroll="{ x: 880 }">
    <template #toolbar>
      <div class="report-bar">
        <strong>操作记录</strong>
        <a-select v-model:value="action" placeholder="全部操作" allow-clear show-search option-filter-prop="label" :options="actions" />
      </div>
    </template>
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'date'">{{ new Date(record.date).toLocaleString('zh-CN') }}</template>
      <a-tag v-else-if="column.key === 'status'" :color="record.status < 400 ? 'green' : 'red'">
        {{ record.status < 400 ? '成功' : '失败 ' + record.status }}
      </a-tag>
    </template>
    <template #empty>
      <div class="report-empty"><HistoryOutlined /><strong>还没有操作记录</strong><span>资源操作完成后将在这里显示。</span></div>
    </template>
  </BlogTable>
</template>

<script setup>
import { ref } from 'vue'
import { HistoryOutlined } from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import http from '@/services/http'

const action = ref()
const actions = ref([])
const columns = [
  ['date', '时间', 190], ['actor', '操作人', 140], ['action', '操作', 150], ['subject', '对象或批次', 250], ['status', '结果', 110]
].map(([key, title, width]) => ({ key, dataIndex: key, title, width }))

async function load(params) {
  const data = await http.get('/api/admin/media-maintenance/events', { params })
  actions.value = data.actions.map((value) => ({ value, label: value }))
  return data
}
</script>
