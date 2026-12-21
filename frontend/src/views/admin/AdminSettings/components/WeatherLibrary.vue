<template>
  <section class="library">
    <div class="tools">
      <a-input v-model:value="query" placeholder="风景、地点、分类或文件名" allow-clear aria-label="搜索风景" />
      <a-select v-model:value="group" :options="groupOptions" placeholder="天气分组" show-search option-filter-prop="label" allow-clear />
      <a-select v-model:value="source" :options="sources" placeholder="全部来源" show-search option-filter-prop="label" allow-clear />
      <a-select v-model:value="state" :options="states" placeholder="全部状态" show-search option-filter-prop="label" allow-clear />
      <a-button v-if="query || group || source || state" @click="resetFilters">重置筛选</a-button>
      <a-button type="primary" @click="$emit('edit', null)">添加风景</a-button>
    </div>
    <div class="tools batch">
      <a-radio-group v-model:value="view" size="small">
        <a-radio-button value="grid">图片</a-radio-button>
        <a-radio-button value="list">列表</a-radio-button>
      </a-radio-group>
      <a-checkbox :checked="allSelected" :indeterminate="selected.length > 0 && !allSelected" @change="selectAll">已选 {{ selected.length }} / {{ rows.length }}</a-checkbox>
      <a-button size="small" :disabled="!selected.length" @click="toggle(true)">批量启用</a-button>
      <a-button size="small" :disabled="!selected.length" @click="toggle(false)">批量停用</a-button>
      <a-select v-model:value="batchKey" :disabled="!selected.length" :options="groupOptions" size="small" placeholder="批量加入天气" show-search option-filter-prop="label" @change="assign" />
      <a-button type="link" size="small" @click="$emit('restore')">恢复系统默认</a-button>
    </div>
    <a-empty v-if="!rows.length" description="没有匹配的风景"><a-button @click="resetFilters">清除筛选</a-button></a-empty>
    <div v-else-if="view === 'grid'" class="grid">
      <article v-for="item in rows" :key="item.id">
        <button type="button" class="image" :aria-label="'查看 ' + item.title" @click="$emit('edit', item)">
          <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.title" loading="lazy" />
          <span v-else>原图不可用，请替换</span>
        </button>
        <div class="title">
          <a-checkbox :checked="selected.includes(item.id)" :aria-label="'选择 ' + item.title" @change="mark(item.id, $event.target.checked)" />
          <strong :title="item.title">{{ item.title }}</strong>
          <a-switch size="small" v-model:checked="item.enabled" :aria-label="item.title + '启用状态'" />
        </div>
        <small :title="placeName(item)">{{ placeName(item) }}</small>
        <small>{{ item.imageMediaId ? '媒体资产' : '系统内置' }} · {{ matches(item) }}</small>
        <div class="actions">
          <a-button type="link" size="small" @click="$emit('edit', item)">查看与编辑</a-button>
          <a-button type="link" size="small" :disabled="!item.enabled" @click="fix(item)">固定</a-button>
          <a-button v-if="item.imageMediaId" type="link" size="small" danger @click="remove(item)">移除</a-button>
        </div>
      </article>
    </div>
    <BlogTable v-else ref="table" :columns="columns" :api-fn="loadRows" :params="{ ids: rows.map(item => item.id).join(',') }"
      :page-size="10" :scroll="{ x: 820 }" height="min(43dvh, 450px)" :row-selection="selection">
      <template #bodyCell="{ column, record }">
        <img v-if="column.key === 'preview'" class="thumb" :src="record.imageUrl" :alt="record.title">
        <span v-else-if="column.key === 'location'">{{ placeName(record) }}</span>
        <span v-else-if="column.key === 'group'">{{ matches(record) }}</span>
        <a-switch v-else-if="column.key === 'enabled'" size="small" v-model:checked="record.enabled" />
        <a-space v-else-if="column.key === 'action'" :size="0">
          <a-button type="link" size="small" @click="$emit('edit', record)">查看与编辑</a-button>
          <a-button type="link" size="small" :disabled="!record.enabled" @click="fix(record)">固定</a-button>
          <a-button v-if="record.imageMediaId" type="link" size="small" danger @click="remove(record)">移除</a-button>
        </a-space>
      </template>
    </BlogTable>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import BlogTable from '@/components/BlogTable.vue'
import { builtinPhotos, copy, labels, groupOptions, photoGroups, placeName } from '@/components/weather/weatherGallery'
const props = defineProps({ config: Object })
defineEmits(['edit', 'restore'])
const view = ref('grid')
const query = ref('')
const group = ref()
const source = ref()
const state = ref()
const selected = ref([])
const batchKey = ref()
const table = ref(null)
const sources = [{ value: 'media', label: '媒体资产' }, { value: 'builtin', label: '系统内置' }]
const states = [{ value: 'on', label: '已启用' }, { value: 'off', label: '已停用' }]
const columns = [
  { key: 'preview', title: '缩略图', width: 105 }, { key: 'title', dataIndex: 'title', title: '名称', width: 150 },
  { key: 'location', title: '地点', width: 180 }, { key: 'group', title: '天气分组', width: 155 },
  { key: 'enabled', title: '启用', width: 70 }, { key: 'action', title: '操作', width: 205, fixed: 'right' }
]
function matches(item) {
  return photoGroups(props.config.groups, item.id).map(key => labels[key]).join('、') || '未分组'
}
const rows = computed(() => props.config.works.filter(row =>
  (!group.value || props.config.groups[group.value].includes(row.id)) &&
  (!source.value || Boolean(row.imageMediaId) === (source.value === 'media')) &&
  (!state.value || row.enabled === (state.value === 'on')) &&
  [row.title, row.category, row.filename, row.author, placeName(row)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const allSelected = computed(() => rows.value.length > 0 && rows.value.length === selected.value.length)
const selection = computed(() => ({
  selectedRowKeys: selected.value, preserveSelectedRowKeys: true, onChange: keys => { selected.value = keys }
}))
watch(rows, items => {
  selected.value = selected.value.filter(id => items.some(row => row.id === id))
  table.value?.refresh()
})
function loadRows({ page, pageSize }) {
  return { items: rows.value.slice((page - 1) * pageSize, page * pageSize), total: rows.value.length, page, pageSize }
}
function resetFilters() {
  query.value = ''
  group.value = source.value = state.value = undefined
}
function selectAll(event) { selected.value = event.target.checked ? rows.value.map(item => item.id) : [] }
function mark(id, checked) {
  selected.value = checked ? [...selected.value, id] : selected.value.filter(key => key !== id)
}
function toggle(enabled) {
  for (const row of rows.value) if (selected.value.includes(row.id)) row.enabled = enabled
}
function assign(key) {
  props.config.groups[key] = [...new Set([...props.config.groups[key], ...selected.value])]
  batchKey.value = undefined
}
function fix(item) {
  Object.assign(props.config.playback, { mode: 'fixed', fixedId: item.id })
  message.info('已选为固定风景，保存背景配置后生效')
}
function remove(item) {
  const original = builtinPhotos.get(item.id)
  Modal.confirm({
    title: original ? '移除替换图并恢复内置照片？' : '从图库移除「' + item.title + '」？',
    content: '保存后解除天气引用，其他业务引用和已有素材按媒体规则保留。',
    okText: '确认移除', cancelText: '取消', okType: 'danger',
    onOk() {
      const config = props.config
      if (original) {
        config.works.splice(config.works.findIndex(row => row.id === item.id), 1, copy(original))
        return
      }
      const keep = id => id !== item.id
      config.works = config.works.filter(row => keep(row.id))
      for (const name of Object.keys(config.groups)) config.groups[name] = config.groups[name].filter(keep)
      config.playback.selectedIds = config.playback.selectedIds.filter(keep)
      if (!keep(config.playback.fixedId)) config.playback.fixedId = ''
      if ((config.playback.mode === 'fixed' && !config.playback.fixedId) ||
        (config.playback.mode === 'selected' && !config.playback.selectedIds.length)) config.playback.mode = 'weather'
    }
  })
}
</script>

<style scoped>
.tools, .title, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.tools { margin-bottom: 12px; }
.tools > :first-child { flex: 1 1 165px; }
.tools .ant-select { min-width: 116px; }
.tools.batch > :first-child { flex: none; }
.grid { display: grid; grid-template-columns: repeat(auto-fill,minmax(min(238px,100%),1fr)); gap: 14px; }
article { min-width: 0; border: 1px solid var(--console-border); border-radius: 6px; overflow: hidden; background: var(--console-surface); }
.image { width: 100%; height: 92px; display: block; background: var(--console-surface-muted); padding: 0; border: none; cursor: pointer; color: var(--console-text); }
.image img { width: 100%; height: 100%; display: block; object-fit: cover; }
.thumb { width: 80px; height: 38px; object-fit: cover; border-radius: 4px; }
.title, small { margin: 8px 10px 0; }
.title strong { flex: 1; font-size: 14px; }
.title strong, small { display: block; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
small { color: var(--console-text-secondary); }
.actions { margin: 6px; gap: 2px; }
</style>
