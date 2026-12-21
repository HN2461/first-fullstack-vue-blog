<template>
  <a-tooltip title="管理个人标签">
    <a-button type="text" size="small" aria-label="管理个人标签" @click="load">
      <template #icon><TagsOutlined /></template>
    </a-button>
  </a-tooltip>
  <a-modal v-model:open="visible" title="个人资源标签" :footer="null" width="590px" :body-style="{ maxHeight: '62vh', overflowY: 'auto' }">
    <a-spin v-if="loading" tip="正在加载标签" />
    <a-alert v-else-if="error" :message="error" type="error" show-icon>
      <template #action><a-button @click="load">重试</a-button></template>
    </a-alert>
    <div v-else-if="!rows.length" role="status"><TagsOutlined /> 暂无标签，请在媒体资产的文件操作中添加个人标签。</div>
    <template v-else>
      <a-input v-model:value="keyword" placeholder="搜索个人标签" allow-clear />
      <p v-if="!filtered.length">没有匹配的标签，请清空搜索条件。</p>
      <div v-for="row in filtered" :key="row.name" class="tag-row">
        <a-input v-model:value="row.next" :maxlength="24" :aria-label="'修改标签 ' + row.name" />
        <span>{{ row.count }} 个文件</span>
        <a-popconfirm title="应用到使用该标签的本人公开文件，同名标签将合并。" @confirm="update(row, row.next.trim())">
          <a-button size="small" type="link" :disabled="busy || !row.next.trim() || row.next.trim() === row.name">保存</a-button>
        </a-popconfirm>
        <a-popconfirm :title="'从 ' + row.count + ' 个文件移除标签「' + row.name + '」？文件仍保留。'" @confirm="update(row, '')">
          <a-button size="small" danger type="link" :disabled="busy">移除</a-button>
        </a-popconfirm>
      </div>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, ref } from 'vue'
import { TagsOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import http from '@/services/http'

const visible = ref(false)
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const keyword = ref('')
const rows = ref([])
const filtered = computed(() => rows.value.filter((row) => row.name.toLowerCase().includes(keyword.value.trim().toLowerCase())))

async function load() {
  visible.value = true
  loading.value = true
  error.value = ''
  try {
    const records = await http.get('/api/admin/media-library/marks')
    const counts = new Map()
    for (const record of records) for (const tag of record.tags) counts.set(tag, (counts.get(tag) || 0) + 1)
    rows.value = [...counts].map(([name, count]) => ({ name, count, next: name }))
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}

async function update(row, to) {
  if (busy.value) return
  busy.value = true
  try {
    const result = await http.patch('/api/admin/media-library/tags', { from: row.name, to })
    message.success('已更新 ' + result.count + ' 个文件的标签')
    if (visible.value) await load()
  } catch (cause) {
    message.error(cause.message)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.tag-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; align-items: center; gap: 6px; padding-block: 10px; border-bottom: 1px solid var(--console-border); }
.tag-row span { color: var(--console-text-secondary); font-size: 12px; }
</style>
