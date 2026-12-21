<template>
  <section class="matching">
    <nav aria-label="天气分组">
      <button v-for="item in groupOptions" :key="item.value" type="button" :aria-pressed="key === item.value" @click="key = item.value">
        {{ item.label }} <small>{{ config.groups[item.value].length }}</small>
      </button>
    </nav>
    <div class="content">
      <div class="toolbar">
        <a-select v-model:value="selected" :options="options" placeholder="添加风景" show-search option-filter-prop="label" allow-clear @change="insert" />
        <a-popconfirm title="恢复本组的默认照片和顺序？" @confirm="restore"><a-button>恢复本组</a-button></a-popconfirm>
      </div>
      <ol>
        <li v-for="(id, i) in list" :key="id" draggable="true" @dragstart="dragging = id" @dragover.prevent @drop.prevent="drop(i)" @dragend="dragging = ''">
          <span>{{ i + 1 }}</span>
          <img :src="lookup.get(id)?.imageUrl" :alt="lookup.get(id)?.title">
          <div class="name">{{ lookup.get(id)?.title }} <small v-if="!lookup.get(id)?.enabled">已停用</small></div>
          <a-space :size="4">
            <a-button size="small" :disabled="!i" @click="move(i, i - 1)">上移</a-button>
            <a-button size="small" :disabled="i === list.length - 1" @click="move(i, i + 1)">下移</a-button>
            <a-popconfirm title="本组只展示这张照片？" @confirm="config.groups[key] = [id]"><a-button size="small">仅此图</a-button></a-popconfirm>
            <a-button size="small" type="link" @click="list.splice(i, 1)">移出</a-button>
          </a-space>
        </li>
      </ol>
      <small>拖动或上下移动调整顺序。空组仅显示天气文字和图标。可用「恢复本组」重新加入默认风景。</small>
      <SceneryPreview :gallery="preview" :prefs="previewPrefs" :selected="key" :key="key" />
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { groupOptions, sceneryGroups } from '@/components/weather/weatherGallery'
import SceneryPreview from '@/components/weather/SceneryPreview.vue'
const props = defineProps({ config: Object })
const key = ref('sun')
const selected = ref()
const dragging = ref('')
const list = computed(() => props.config.groups[key.value])
const lookup = computed(() => new Map(props.config.works.map(item => [item.id, item])))
const options = computed(() => props.config.works.filter(item => item.enabled && !list.value.includes(item.id))
  .map(item => ({ value: item.id, label: item.title })))
const preview = computed(() => ({ ...props.config, playback: { ...props.config.playback, mode: 'weather', dayNight: true } }))
const previewPrefs = { motion: true, tint: true, mode: 'temperature', sceneryChange: true }
watch(key, () => { selected.value = undefined })
function insert(id) {
  if (id && !list.value.includes(id)) list.value.push(id)
  selected.value = undefined
}
function move(from, to) {
  if (from < 0 || to < 0 || to >= list.value.length || from === to) return
  const [item] = list.value.splice(from, 1)
  list.value.splice(to, 0, item)
}
function drop(to) {
  move(list.value.indexOf(dragging.value), to)
  dragging.value = ''
}
function restore() {
  props.config.groups[key.value] = sceneryGroups[key.value].filter(id => lookup.value.has(id))
}
</script>

<style scoped>
.matching { display: grid; grid-template-columns: 145px minmax(0,1fr); gap: 16px; }
nav { border-right: 1px solid var(--console-border); padding-right: 10px; }
nav button { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 6px; padding: 8px 10px; border: 0; border-radius: 5px; color: var(--console-text); background: transparent; cursor: pointer; }
nav button[aria-pressed=true], nav button:hover { color: var(--console-primary); background: var(--console-primary-soft); }
.content { min-width: 0; }
.toolbar, li { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.toolbar .ant-select { flex: 1 1 150px; }
ol { margin: 10px 0; padding: 0; max-height: 30dvh; overflow-y: auto; }
li { padding: 7px 0; border-bottom: 1px solid var(--console-border); cursor: grab; }
.name { flex: 1 1 110px; overflow-wrap: anywhere; }
img { width: 94px; height: 44px; border-radius: 4px; object-fit: cover; }
small { color: var(--console-text-secondary); }
.preview { margin-top: 14px; }
@media (max-width: 680px) {
  .matching { grid-template-columns: minmax(0,1fr); }
  nav { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); border: 0; padding: 0; }
  nav button { font-size: 12px; padding: 6px 4px; }
}
</style>
