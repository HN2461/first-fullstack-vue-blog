<template>
  <a-button @click="open = true">业务观测</a-button>
  <a-modal v-model:open="open" title="业务观测" :width="960" :footer="null" :body-style="{ maxHeight: '68vh', overflowY: 'auto' }">
    <a-tabs v-model:active-key="tab">
      <a-tab-pane key="performance" tab="近五分钟接口">
        <p v-if="requests?.searches?.length">最近一次全文检索检查 {{ requests.searches.at(-1).candidates }} 篇候选，匹配 {{ requests.searches.at(-1).matches }} 篇，用时 {{ requests.searches.at(-1).tookMs }} ms</p>
        <div v-for="row in requests?.endpoints" :key="row.path" class="api-row">
          <strong>{{ row.path }}</strong>
          <span>{{ row.count }} 次</span>
          <span>P50 {{ row.p50 }} ms</span>
          <span>P95 {{ row.p95 }} ms</span>
          <span>失败 {{ row.errors }} 次</span>
        </div>
        <a-empty v-if="!requests?.endpoints?.length" description="暂无请求记录" />
      </a-tab-pane>
      <a-tab-pane v-if="auth.isSuperAdmin" key="history" tab="管理操作历史">
        <BlogTable v-if="open && tab === 'history'" :api-fn="history" :columns="columns" :scroll="{ x: 800 }" :height="350" />
      </a-tab-pane>
    </a-tabs>
  </a-modal>
</template>

<script setup>
import { ref } from 'vue'
import BlogTable from '@/components/BlogTable.vue'
import http from '@/services/http'
import { useAuthStore } from '@/stores/auth'

defineProps({ requests: Object })
const auth = useAuthStore()
const open = ref(false)
const tab = ref('performance')
const history = params => http.get('/api/admin/monitor/operations', { params })
const columns = [
  { title: '时间', dataIndex: 'occurredAt', width: 175, customRender: ({ text }) => new Date(text).toLocaleString('zh-CN') },
  { title: '操作人', dataIndex: 'actor', width: 110 },
  { title: '模块', dataIndex: 'domain', width: 90 },
  { title: '动作', dataIndex: 'action', width: 104 },
  { title: '对象', dataIndex: 'target', width: 220 },
  { title: '字段', dataIndex: 'fields', width: 130, customRender: ({ text }) => text.join('、') || '—' },
  { title: '响应', dataIndex: 'status', width: 70 }
]
</script>

<style scoped>
.api-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
  padding: 10px;
  border-bottom: 1px solid var(--console-border);
  font-variant-numeric: tabular-nums;
}
.api-row strong { flex: 1 1 260px; overflow-wrap: anywhere; }
</style>
