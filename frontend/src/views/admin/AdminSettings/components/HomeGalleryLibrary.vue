<template>
  <div class="gallery-library">
    <div class="gallery-library__tools">
      <a-input v-model:value="query" aria-label="搜索作品" placeholder="作品名称、分类或作者" allow-clear />
      <a-select v-model:value="category" aria-label="筛选作品分类" placeholder="全部分类" allow-clear show-search option-filter-prop="label" :options="categoryOptions" />
      <a-button @click="edit(null)" :disabled="config.works.length >= 100">添加作品</a-button>
    </div>
    <div class="gallery-library__actions">
      <span>默认轮播已选 {{ config.selectedIds.length }} 项</span>
      <a-button type="link" size="small" :disabled="!filtered.some(item => !selected.has(item.id))" @click="changeBatch(true)">加入筛选结果</a-button>
      <a-button type="link" size="small" :disabled="!filtered.some(item => selected.has(item.id))" @click="changeBatch(false)">移出筛选结果</a-button>
    </div>
    <ul v-if="filtered.length" class="gallery-library__list">
      <li v-for="item in filtered" :key="item.id">
        <a-checkbox :checked="selected.has(item.id)" :aria-label="'加入默认轮播：' + item.title" @change="setSelected(item.id, $event.target.checked)" />
        <button type="button" class="gallery-library__name" :title="'预览 ' + item.title" @click="$emit('preview', item)">
          <strong>{{ item.title }}</strong>
          <small>{{ item.category }} · {{ customIds.has(item.id) ? '自定义' : '内置' }}</small>
        </button>
        <a-space size="small">
          <a-button size="small" @click="$emit('preview', item)">预览</a-button>
          <template v-if="customIds.has(item.id)">
            <a-button size="small" @click="edit(item)">编辑</a-button>
            <a-popconfirm :title="'从配置移除「' + item.title + '」及其轮播选择？'" ok-text="移除" cancel-text="取消" @confirm="remove(item.id)">
              <a-button size="small" danger>移除</a-button>
            </a-popconfirm>
          </template>
        </a-space>
      </li>
    </ul>
    <a-empty v-else description="没有匹配的作品"><a-button @click="resetFilters">清除筛选</a-button></a-empty>
    <HomeGalleryWorkEditor v-model:open="editorOpen" :work="editing" :categories="categories" @accept="acceptWork" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import HomeGalleryWorkEditor from './HomeGalleryWorkEditor.vue'

const props = defineProps({ config: { type: Object, required: true }, works: { type: Array, required: true } })
const emit = defineEmits(['preview', 'update'])
const query = ref('')
const category = ref()
const editing = ref(null)
const editorOpen = ref(false)
const customIds = computed(() => new Set(props.config.works.map((item) => item.id)))
const selected = computed(() => new Set(props.config.selectedIds))
const categories = computed(() => [...new Set(props.works.map((work) => work.category))])
const categoryOptions = computed(() => categories.value.map((name) => ({ label: name, value: name })))
const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return props.works.filter((item) => (!category.value || item.category === category.value)
    && [item.title, item.credit, item.category].some((text) => (text || '').toLowerCase().includes(keyword)))
})

function resetFilters() {
  query.value = ''
  category.value = undefined
}

function setSelected(id, checked) {
  const ids = new Set(props.config.selectedIds)
  if (checked) ids.add(id)
  else ids.delete(id)
  emit('update', { selectedIds: [...ids] })
}

function changeBatch(checked) {
  const ids = new Set(props.config.selectedIds)
  for (const item of filtered.value) {
    if (checked) ids.add(item.id)
    else ids.delete(item.id)
  }
  emit('update', { selectedIds: [...ids] })
}

function edit(work) {
  editing.value = work
  editorOpen.value = true
}

function acceptWork(work) {
  const works = customIds.value.has(work.id)
    ? props.config.works.map((item) => item.id === work.id ? work : item)
    : [...props.config.works, work]
  resetFilters()
  emit('update', { works })
}

function remove(id) {
  const config = props.config
  // 作品 ID 同时可能被固定首页、默认池和多个时段引用，随编辑草稿一起解除。
  const schedules = config.schedules.flatMap((period) => {
    if (!period.selectedIds.includes(id)) return [period]
    const selectedIds = period.selectedIds.filter((value) => value !== id)
    return selectedIds.length ? [{ ...period, selectedIds }] : []
  })
  emit('update', {
    works: config.works.filter((item) => item.id !== id),
    fixedId: config.fixedId === id ? '' : config.fixedId,
    selectedIds: config.selectedIds.filter((value) => value !== id),
    schedules
  })
}
</script>

<style scoped>
.gallery-library { display: grid; gap: 10px; }
.gallery-library__tools, .gallery-library__actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.gallery-library__tools > .ant-input-affix-wrapper { flex: 2 1 180px; }
.gallery-library__tools > .ant-select { flex: 1 1 100px; }
.gallery-library__actions { font-size: 13px; color: var(--console-text-secondary); }
.gallery-library__list { max-height: min(40vh, 360px); margin: 0; padding: 0; list-style: none; overflow-y: auto; }
.gallery-library__list li { display: flex; align-items: center; gap: 12px; padding: 8px 2px; border-bottom: 1px solid var(--console-border); }
.gallery-library__name { flex: 1; min-width: 0; display: grid; gap: 2px; text-align: left; padding: 0; border: 0; color: var(--console-text); background: transparent; cursor: pointer; }
.gallery-library__name strong { overflow-wrap: anywhere; }
.gallery-library__name small { color: var(--console-text-secondary); }
@media (max-width: 580px) {
  .gallery-library__list li { flex-wrap: wrap; }
  .gallery-library__name { flex-basis: calc(100% - 45px); }
  .gallery-library__list .ant-space { margin-left: 28px; }
}
</style>
