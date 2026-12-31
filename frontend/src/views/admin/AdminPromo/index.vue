<template>
  <section class="promo-admin">
    <BlogTable ref="table" :api-fn="list" :columns="columns" :scroll="{ x: 1150 }" :page-size="10"
               empty-text="暂无宣传片，上传影片后可预览并发布">
      <template #toolbar>
        <div class="promo-toolbar">
          <a-button type="primary" @click="adding = true"><PlusOutlined />上传新版本</a-button>
          <a-button :disabled="!current" @click="copyPromoLink"><CopyOutlined />复制链接</a-button>
          <a-button href="/promo" target="_blank" rel="noopener" :disabled="!current">查看公开页</a-button>
          <a-tooltip :title="current?.title">
            <span class="promo-now">{{ current ? '正在展示 · ' + current.title : '暂未公开' }}</span>
          </a-tooltip>
        </div>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'title'">
          <a-tooltip :title="record.description || record.title">{{ record.title }}</a-tooltip>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag :color="current?.id === record.id ? 'green' : undefined">{{ current?.id === record.id ? '公开中' : record.publishedAt ? '历史版本' : '草稿' }}</a-tag>
        </template>
        <template v-else-if="['portrait', 'landscape'].includes(column.key)">{{ fileInfo(record[column.key]) }}</template>
        <template v-else-if="column.key === 'captions'">{{ record.captions ? '已上传' : '未上传' }}</template>
        <template v-else-if="column.key === 'createdAt'">{{ time(record.createdAt) }}</template>
        <template v-else-if="column.key === 'publishedAt'">{{ time(record.publishedAt) }} {{ record.publisher }}</template>
        <template v-else-if="column.key === 'action'">
          <a-space :size="12">
            <a @click="preview = record">预览</a>
            <a-button type="link" size="small" :disabled="busy" @click="confirmChange(record)">
              {{ current?.id === record.id ? '停止公开' : record.publishedAt ? '恢复发布' : '发布' }}
            </a-button>
            <a-tooltip title="删除版本">
              <a-button type="text" danger size="small" :disabled="busy || current?.id === record.id" aria-label="删除版本" @click="confirmChange(record, true)">
                <DeleteOutlined />
              </a-button>
            </a-tooltip>
          </a-space>
        </template>
      </template>
    </BlogTable>
    <PromoUpload v-if="adding" @close="adding = false" @saved="saved" />
    <PromoPreview v-if="preview" :item="preview" @close="preview = null" />
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { message, Modal } from 'ant-design-vue'
import { CopyOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import http from '@/services/http'
import { adminPromoUrl, copyPromoLink } from '@/services/promo'
import PromoUpload from './PromoUpload.vue'
import PromoPreview from './PromoPreview.vue'

const table = ref()
const current = ref(null)
const adding = ref(false)
const preview = ref(null)
const busy = ref(false)
let revision = 0
const columns = [
  { title: '版本名称', key: 'title', width: 220, ellipsis: true },
  { title: '状态', key: 'status', width: 108 },
  { title: '横屏', key: 'landscape', width: 165 },
  { title: '竖屏', key: 'portrait', width: 165 },
  { title: '字幕', key: 'captions', width: 90 },
  { title: '创建时间', key: 'createdAt', width: 170 },
  { title: '最近发布 / 操作人', key: 'publishedAt', width: 248 },
  { title: '操作', key: 'action', fixed: 'right', width: 206 }
]
const time = value => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—'

function fileInfo(file) {
  if (!file) return '—'
  const seconds = Math.round(file.seconds)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' · ' + (file.size / 1048576).toFixed(1) + ' MB'
}

async function list(params) {
  const data = await http.get(adminPromoUrl, { params })
  revision = data.revision
  current.value = data.current
  return data
}

async function saved() {
  adding.value = false
  message.success('草稿已保存，预览后可发布')
  await table.value.reload()
}

function confirmChange(row, remove = false) {
  const active = current.value?.id === row.id
  const version = revision
  const action = remove ? '删除' : active ? '停止公开' : row.publishedAt ? '恢复发布' : '发布'
  Modal.confirm({
    title: action + '《' + row.title + '》？',
    content: remove ? '版本将从列表移除，不会删除其他版本引用的原件。'
      : active ? '固定链接将暂停播放。' : '持有链接的访客无需登录即可观看此版本，原链接保持不变。',
    okText: action, cancelText: '取消', okType: remove ? 'danger' : 'primary',
    async onOk() {
      busy.value = true
      try {
        if (remove) await http.delete(adminPromoUrl + '/' + row.id, { data: { revision: version } })
        else await http.put(adminPromoUrl + '/current', { id: active ? null : row.id, revision: version })
        message.success(action + '成功')
      } catch (error) {
        message.error(error.message)
      } finally {
        busy.value = false
        await table.value.reload()
      }
    }
  })
}
</script>

<style scoped>
.promo-admin { min-width: 0; height: 100%; }
.promo-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-width: 0; }
.promo-now { max-width: min(38vw, 360px); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--console-text-secondary); }
@media (max-width: 760px) {
  .promo-now { max-width: 78vw; }
  .promo-toolbar { gap: 6px; }
}
</style>
