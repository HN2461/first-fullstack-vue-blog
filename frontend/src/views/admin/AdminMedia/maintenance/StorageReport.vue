<template>
  <div class="report">
    <div class="report-bar">
      <strong>磁盘文件占用　{{ size(data?.storage.totalBytes) }}</strong>
      <span>剩余 {{ size(data?.free) }} / {{ size(data?.capacity) }}</span>
      <a-tag v-if="data?.capacity && data.free / data.capacity < 0.15" color="orange">剩余空间低于 15%</a-tag>
      <span v-if="data">{{ new Date(data.storage.scannedAt).toLocaleString('zh-CN') }}</span>
      <a-tooltip title="刷新存储占用">
        <a-button type="text" aria-label="刷新存储占用" :loading="loading" @click="load(true)"><template #icon><ReloadOutlined /></template></a-button>
      </a-tooltip>
    </div>
    <a-alert v-if="error" type="error" :message="error" show-icon>
      <template #action><a-button @click="load(true)">重试</a-button></template>
    </a-alert>
    <a-spin v-else-if="!data" tip="正在统计存储占用" />
    <template v-else>
      <a-alert v-if="data.storage.status === 'partial'" type="warning" message="部分目录不可读，统计结果不完整" show-icon />
      <div class="report-bar">
        <span v-for="row in data.recent" :key="row.days">近 {{ row.days }} 天上传并保留 {{ row.count }} 个 · {{ size(row.bytes) }}</span>
        <span>普通回收站 {{ data.trash.count }} 个 · {{ size(data.trash.bytes) }}</span>
        <a-button type="link" size="small" @click="emit('switch', 'cache')">管理缓存</a-button>
        <a-popconfirm title="仅清理过期的临时上传内容，清理后无法续传这些任务。确认继续？" @confirm="clean">
          <a-button size="small" :loading="clearing">清理过期上传</a-button>
        </a-popconfirm>
      </div>
      <div class="report-bar">
        <a-select v-model:value="dimension" show-search option-filter-prop="label" :options="dimensions" @change="target = ''" />
        <template v-if="target">
          <strong>{{ target }}</strong>
          <a-button size="small" @click="target = ''">返回汇总</a-button>
        </template>
        <span v-else-if="dimension === 'areas'">物理占用含缓存，与登记原件分开统计</span>
        <span v-else-if="dimension === 'history'">最近 30 个有统计的日期，每日保留最后一次完整统计</span>
        <span v-else>已登记的在库原件，不含密码箱</span>
      </div>
      <div class="report-table">
        <BlogTable :key="dimension + target + data.storage.scannedAt" :columns="columns" :api-fn="pageRows" :scroll="{ x: 700 }" height="100%">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'bytes'">{{ size(record.bytes) }}</template>
            <template v-if="column.key === 'ratio'">
              {{ percent(record) }}%
              <div class="metric-track"><div :style="{ width: percent(record) + '%' }" /></div>
            </template>
            <template v-if="column.key === 'action'">
              <a-button v-if="canExpand" type="link" size="small" @click="target = record.name">查看明细</a-button>
              <a-button v-else type="link" size="small" @click="selected = record">查看引用</a-button>
            </template>
          </template>
          <template #empty>
            <div class="report-empty"><DatabaseOutlined /><strong>暂无统计数据</strong><span>上传文件后刷新查看占用。</span></div>
          </template>
        </BlogTable>
      </div>
    </template>
    <MediaReferenceModal :open="Boolean(selected)" :record="selected" @update:open="selected = null" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { DatabaseOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import BlogTable from '@/components/BlogTable.vue'
import MediaReferenceModal from '../MediaReferenceModal.vue'
import http from '@/services/http'
import { size } from './format'

const emit = defineEmits(['switch'])
const data = ref(null)
const loading = ref(false)
const clearing = ref(false)
const error = ref('')
const selected = ref(null)
const dimension = ref('byType')
const target = ref('')
const dimensions = Object.entries({
  byType: '文件类型', byScene: '业务来源', byOwner: '上传用户', areas: '物理目录', largest: '大文件前 20', history: '占用变化'
}).map(([value, label]) => ({ value, label }))
const fields = { byType: 'type', byOwner: 'owner', byScene: 'scene' }
const canExpand = computed(() => !target.value && Boolean(fields[dimension.value]))
const rows = computed(() => {
  const info = data.value
  if (!info) return []
  if (target.value) return info.entries.filter((row) => row[fields[dimension.value]] === target.value)
  if (dimension.value === 'largest') return info.entries.slice(0, 20)
  if (dimension.value === 'history') return info.snapshots.map((row) => ({ ...row, id: row._id, name: row._id }))
  if (dimension.value === 'areas') return info.storage.areas.map((row) => ({
    id: row.label, name: row.label + (row.status === 'unavailable' ? '（不可读）' : ''), count: row.fileCount, bytes: row.bytes
  }))
  return info[dimension.value]
})
const totalBytes = computed(() => rows.value.reduce((n, row) => n + row.bytes, 0))
const columns = computed(() => {
  const detail = target.value || dimension.value === 'largest'
  const result = [['name', detail ? '文件名称' : '统计项目', 225], ['bytes', '占用空间', 120]]
  if (detail) result.push(['owner', '上传人', 125], ['scene', '来源', 130])
  else result.push(['count', '文件数量', 100])
  if (!detail && dimension.value !== 'history') result.push(['ratio', '占比', 170])
  if (detail || canExpand.value) result.push(['action', '操作', 100])
  return result.map(([key, title, width]) => ({ title, key, dataIndex: key, width, ellipsis: true }))
})

function percent(row) {
  return (100 * row.bytes / (totalBytes.value || 1)).toFixed(1)
}

async function pageRows({ page, pageSize }) {
  return { items: rows.value.slice((page - 1) * pageSize, page * pageSize), total: rows.value.length }
}

async function load(refresh = false) {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    data.value = await http.get('/api/admin/media-maintenance/storage', { params: { refresh } })
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}

async function clean() {
  clearing.value = true
  try {
    const result = await http.post('/api/admin/media-maintenance/expired-uploads')
    message.success('已清理 ' + result.removed + ' 项过期上传')
    await load(true)
  } catch (cause) {
    message.error(cause.message)
  } finally {
    clearing.value = false
  }
}
onMounted(() => load())
</script>
