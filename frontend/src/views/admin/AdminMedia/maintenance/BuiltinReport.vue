<template>
  <section class="report">
    <div class="report-bar">
      <a-button type="primary" :loading="loading" @click="scan">{{ report ? '重新检查' : '开始检查' }}</a-button>
      <template v-if="report">
        <strong>{{ report.count }} 份 · {{ size(report.bytes) }}</strong>
        <a-tag :color="report.issues.length ? 'warning' : 'success'">{{ report.issues.length ? report.issues.length + ' 项异常' : '原件及业务编号正常' }}</a-tag>
        <span>前端 {{ report.version.slice(0, 12) }} · 后端 {{ report.fontVersion.slice(0, 12) }}</span>
        <span>{{ new Date(report.scannedAt).toLocaleString('zh-CN') }}</span>
      </template>
    </div>
    <a-alert v-if="error" type="error" show-icon :message="error" />
    <div v-else-if="loading" class="report-empty"><a-spin /><strong>正在核对内置原件</strong></div>
    <div v-else-if="!report" class="report-empty">
      <FileSearchOutlined />
      <strong>核对发布清单、原件摘要和图库编号</strong>
      <span>单独统计内置文件体积，不占用个人上传配额。</span>
    </div>
    <template v-else>
      <div v-if="report.issues.length" class="builtin-issues">
        <div v-for="row in report.issues" :key="row.id + row.problem">{{ row.name }} · {{ row.problem }}</div>
      </div>
      <div class="report-table">
        <BlogTable :api-fn="pageRows" :columns="columns" height="100%" :scroll="{ x: 520 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'bytes'">{{ size(record.bytes) }}</template>
            <a-button v-if="column.key === 'action'" size="small" type="link" @click="browse(record.id)">查看资源</a-button>
          </template>
        </BlogTable>
      </div>
    </template>
  </section>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { FileSearchOutlined } from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import http from '@/services/http'
import { size } from './format'

const router = useRouter()
const loading = ref(false)
const error = ref('')
const report = ref(null)
const columns = [
  { title: '业务模块', dataIndex: 'name', key: 'name' },
  { title: '原件数', dataIndex: 'count', key: 'count', width: 110 },
  { title: '原件大小', key: 'bytes', width: 150 },
  { title: '操作', key: 'action', width: 120, fixed: 'right' }
]
const controller = new AbortController()
onBeforeUnmount(() => controller.abort())
async function scan() {
  if (loading.value) return
  loading.value = true
  report.value = null
  error.value = ''
  try {
    report.value = await http.get('/api/admin/media-maintenance/builtins', { signal: controller.signal })
  } catch (cause) {
    error.value = cause.message || '内置清单读取失败，请检查发布版本'
  } finally { loading.value = false }
}

async function pageRows({ page, pageSize }) {
  const items = report.value?.groups || []
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length }
}

function browse(categoryId) {
  router.push({ path: '/console/manage/media', query: { view: 'folders', categoryId } })
}
</script>

<style scoped>
.builtin-issues { max-height: 132px; overflow: auto; color: var(--console-text-secondary); font-size: 13px; }
</style>
