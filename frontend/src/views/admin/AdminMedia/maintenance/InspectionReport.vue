<template>
  <div class="report">
    <div class="report-bar">
      <a-select v-if="mode === 'duplicates'" v-model:value="type" show-search option-filter-prop="label" :options="modes" :disabled="loading" @change="clearResult" />
      <a-input v-model:value="search" placeholder="文件名、上传人或分类" allow-clear />
      <a-select v-model:value="scene" placeholder="业务来源" show-search allow-clear option-filter-prop="label" :options="choices(rows, 'scene')" />
      <a-select v-model:value="status" placeholder="检查结果" show-search allow-clear option-filter-prop="label" :options="choices(rows, 'status')" />
      <a-button v-if="filtered" type="link" @click="reset">重置全部</a-button>
      <a-button type="primary" :loading="loading" @click="scan">{{ result ? '重新检查' : '开始检查' }}</a-button>
    </div>
    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button @click="scan">重试</a-button></template>
    </a-alert>
    <div v-else-if="loading" class="report-empty" role="status"><a-spin /><strong>正在检查资源</strong><span>完成后显示核对结果。</span></div>
    <div v-else-if="!result" class="report-empty">
      <FileSearchOutlined /><strong>{{ descriptions[type] }}</strong><span>点击开始检查，仅核对普通资源，检查过程不修改文件。</span>
    </div>
    <template v-else>
      <div class="report-bar">
        <strong>{{ visible.length }} 个文件</strong>
        <template v-if="mode === 'duplicates'">
          <span>共 {{ result.groupCount }} 组</span>
          <span v-if="type === 'duplicates'">未引用副本约 {{ size(result.possible) }}，移入回收站后仍占空间</span>
          <span v-else>相似图仅供人工比较，请核对原件</span>
          <a-tag v-if="result.skipped" color="orange">{{ result.skipped }} 个原件无法比对</a-tag>
        </template>
        <span>{{ new Date(result.scannedAt).toLocaleString('zh-CN') }}</span>
      </div>
      <div class="report-table">
        <BlogTable :api-fn="pageRows" :params="{ search, scene, status }" :columns="columns" :scroll="{ x: 1050 }" height="100%">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'bytes'">{{ size(record.bytes) }}</template>
            <template v-if="column.key === 'usage'">
              <a-button type="link" size="small" @click="selected = record">{{ record.usage.referenceCount }} 处</a-button>
            </template>
            <template v-if="column.key === 'status'">
              <a-tag :bordered="false" :color="colors[record.status]">{{ record.status }}</a-tag>
              <a-tag v-if="record.fileStatus && record.fileStatus !== '正常'" color="red">{{ record.fileStatus }}</a-tag>
            </template>
            <template v-if="column.key === 'action'">
              <a-button type="link" size="small" @click="selected = record">查看引用</a-button>
              <a-button v-if="record.group" type="link" size="small" @click="group = record.group">对比</a-button>
            </template>
          </template>
          <template #empty>
            <div class="report-empty">
              <FileSearchOutlined /><strong>{{ filtered ? '没有匹配结果' : '检查已完成' }}</strong>
              <span>{{ filtered ? '请调整筛选条件' : '在已核对的范围内没有符合条件的文件。' }}</span>
              <a-button v-if="filtered" @click="reset">清除筛选</a-button>
            </div>
          </template>
        </BlogTable>
      </div>
    </template>
    <MediaReferenceModal :open="Boolean(selected)" :record="selected" @update:open="selected = null" />
    <a-modal :open="Boolean(group)" :title="'文件对比 · 第 ' + group + ' 组'" width="760px" :footer="null"
      :body-style="{ maxHeight: '65vh', overflowY: 'auto' }" @cancel="group = null">
      <div v-for="item in comparison" :key="item.id" class="comparison">
        <img v-if="item.fileClass === 'image'" :src="getMediaThumbnailUrl(item)" alt="" loading="lazy">
        <FileOutlined v-else />
        <div>
          <strong>{{ item.name }}</strong>
          <div>{{ item.category }} · {{ size(item.bytes) }} · {{ item.usage.referenceCount }} 处引用</div>
          <small>{{ item.owner }} · {{ new Date(item.createdAt).toLocaleString('zh-CN') }}</small>
        </div>
        <a-space wrap>
          <a-button type="link" @click="selected = item">查看引用</a-button>
          <a-button size="small" @click="download(item)">下载原件</a-button>
          <a-popconfirm v-if="type === 'duplicates' && !item.usage.referenceCount && item.collectible && comparison.some((row) => row.id !== item.id && row.collectible)"
            :title="'将「' + item.name + '」移入回收站？其他文件和链接将保留。'" @confirm="recycle(item)">
            <a-button danger size="small" :disabled="removing">移入回收站</a-button>
          </a-popconfirm>
        </a-space>
      </div>
    </a-modal>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { message } from 'ant-design-vue'
import { FileOutlined, FileSearchOutlined } from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import http from '@/services/http'
import MediaReferenceModal from '../MediaReferenceModal.vue'
import { getMediaThumbnailUrl } from '../mediaThumbnailUrl'
import { useMediaDownloads } from '../useMediaDownloads'
import { choices, size } from './format'

const props = defineProps({ mode: { type: String, required: true } })
const modes = [{ label: '完全相同', value: 'duplicates' }, { label: '相似图片', value: 'similar' }]
const descriptions = { files: '查找缺失、空白和大小异常的原件', references: '核对历史和当前业务引用', duplicates: '按文件内容核对重复副本', similar: '查找构图相似的图片' }
const colors = { 正常引用: 'green', 多处引用: 'blue', 建议保留: 'green', 待核对: 'orange', 原件缺失: 'red', 引用异常: 'red' }
const type = ref(props.mode)
const result = ref(null)
const loading = ref(false)
const error = ref('')
const search = ref('')
const scene = ref()
const status = ref()
const group = ref()
const selected = ref(null)
const removing = ref(false)
const downloads = useMediaDownloads({})
const filtered = computed(() => Boolean(search.value || scene.value || status.value))
const rows = computed(() => result.value?.rows || [])
const comparison = computed(() => rows.value.filter((item) => group.value && item.group === group.value))
const visible = computed(() => rows.value.filter((row) =>
  (!scene.value || row.scene === scene.value) && (!status.value || row.status === status.value) &&
  [row.name, row.owner, row.category].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())
))
const columns = computed(() => {
  const cols = [['name', '文件名称', 220], ['bytes', '大小', 105], ['owner', '上传人', 112], ['scene', '来源', 138], ['category', '分类', 130], ['status', '检查结果', 155]]
  if (props.mode === 'duplicates') cols.unshift(['group', '组号', 68])
  if (props.mode !== 'files') cols.push(['usage', '引用', 75])
  cols.push(['action', '操作', props.mode === 'duplicates' ? 148 : 108])
  return cols.map(([key, title, width]) => ({ title, key, dataIndex: key, width, ellipsis: true, fixed: key === 'action' ? 'right' : undefined }))
})

function reset() {
  search.value = ''
  scene.value = undefined
  status.value = undefined
}

function clearResult() {
  reset()
  result.value = null
  error.value = ''
}

async function pageRows({ page, pageSize }) {
  return { items: visible.value.slice((page - 1) * pageSize, page * pageSize), total: visible.value.length }
}

const controller = new AbortController()
onBeforeUnmount(() => controller.abort())
async function scan() {
  if (loading.value || controller.signal.aborted) return
  loading.value = true
  error.value = ''
  try {
    result.value = await http.get('/api/admin/media-maintenance/inspect/' + type.value, { timeout: 180000, signal: controller.signal })
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}

function download(item) {
  downloads.downloadSingleMedia({ ...item, originalName: item.name, size: item.bytes })
}

async function recycle(item) {
  if (removing.value) return
  removing.value = true
  try {
    await http.post('/api/admin/media-maintenance/duplicates/recycle', {
      id: item.id, keep: comparison.value.find((row) => row.id !== item.id && row.collectible).id
    })
    group.value = null
    message.success('已移入回收站')
    await scan()
  } catch (cause) {
    message.error(cause.message)
  } finally {
    removing.value = false
  }
}
</script>

<style scoped>
.comparison { display: grid; grid-template-columns: 80px 1fr; gap: 12px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--console-border); overflow-wrap: anywhere; }
.comparison img { width: 80px; height: 64px; object-fit: contain; }
.comparison .ant-space { grid-column: 2; }
</style>
