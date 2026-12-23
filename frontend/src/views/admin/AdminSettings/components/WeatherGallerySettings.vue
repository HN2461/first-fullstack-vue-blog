<template>
  <section class="weather-admin">
    <div class="heading">
      <strong>工作台天气背景</strong>
      <a-button @click="show()">管理风景与展示</a-button>
    </div>
    <a-modal :open="open" title="工作台天气背景" :width="950" :body-style="bodyStyle"
      :mask-closable="false" :keyboard="!saving" :closable="!saving" destroy-on-close @cancel="close">
      <a-spin v-if="loading" tip="正在读取风景图库"><div style="height: 180px"></div></a-spin>
      <a-alert v-else-if="loadError" type="error" :message="loadError" show-icon>
        <template #action><a-button size="small" @click="show()">重试</a-button></template>
      </a-alert>
      <a-tabs v-else v-model:activeKey="tab" class="gallery-tabs" size="small" :inert="saving || undefined">
        <a-tab-pane key="display" tab="展示设置">
          <SceneryPlayback :rules="config.playback" :photos="config.works" />
          <SceneryPreview v-if="tab === 'display'" :gallery="config" :prefs="previewPrefs" />
        </a-tab-pane>
        <a-tab-pane key="library" :tab="'风景图库（' + config.works.length + '）'">
          <WeatherLibrary :config="config" @edit="edit" @restore="restore" />
        </a-tab-pane>
        <a-tab-pane key="matching" tab="天气匹配">
          <WeatherMatching v-if="tab === 'matching'" :config="config" />
        </a-tab-pane>
        <a-tab-pane key="sources" tab="图片来源">
          <div class="source-search">
            <a-input v-model:value="keyword" aria-label="搜索摄影作品" placeholder="例如：杭州西湖雨景" allow-clear />
            <a-button @click="edit(null)">收录图片</a-button>
          </div>
          <div v-for="site in sources" :key="site.name" class="source">
            <span>{{ site.name }}</span>
            <a :href="site.url + encodeURIComponent(keyword.trim() || '中国风景')" target="_blank" rel="noopener noreferrer">搜索照片 ↗</a>
          </div>
          <p>选择有使用权的图片，下载后通过「收录图片」上传或从媒体资产选择，并填写原始链接、作者和许可。请逐张核实授权。</p>
          <a href="https://www.goodfreephotos.com/" target="_blank" rel="noopener noreferrer">内置照片来源 · Good Free Photos ↗</a>
        </a-tab-pane>
      </a-tabs>
      <a-alert v-if="saveError" type="error" :message="saveError" show-icon />
      <template #footer>
        <a-button :disabled="saving" @click="close">取消</a-button>
        <a-button type="primary" :loading="saving" :disabled="loading || !!loadError || !dirty" @click="save">保存背景配置</a-button>
      </template>
    </a-modal>
    <WeatherPhotoEditor v-if="editing" :photo="editing" :groups="config.groups" @cancel="editing = null" @accept="accept" />
  </section>
</template>
<script setup>
import { computed, ref, watch, onDeactivated } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import http from '@/services/http'
import SceneryPlayback from '@/components/weather/SceneryPlayback.vue'
import SceneryPreview from '@/components/weather/SceneryPreview.vue'
import { builtinPhotos, galleryFrom, galleryPayload, emptyPhoto } from '@/components/weather/weatherGallery'
import { galleryChanged } from '@/components/weather/useWeatherScenery'
import WeatherLibrary from './WeatherLibrary.vue'
import WeatherMatching from './WeatherMatching.vue'
import WeatherPhotoEditor from './WeatherPhotoEditor.vue'

const endpoint = '/api/admin/settings/weather-gallery'
// 内置照片随版本增加，始终为自定义风景预留 100 张容量。
const galleryLimit = builtinPhotos.size + 100
const bodyStyle = { maxHeight: '70dvh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
const route = useRoute()
const router = useRouter()
const config = ref(galleryFrom())
const previewPrefs = { motion: true, tint: true, mode: 'temperature', sceneryChange: true }
const open = ref(false)
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const tab = ref('display')
const editing = ref(null)
const baseline = ref('')
const keyword = ref('')
const dirty = computed(() => baseline.value && baseline.value !== JSON.stringify(config.value))
const sources = [
  { name: 'Unsplash', url: 'https://unsplash.com/s/photos/' },
  { name: 'Pexels', url: 'https://www.pexels.com/search/' },
  { name: 'Pixabay', url: 'https://pixabay.com/images/search/' },
  { name: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=' }
]
let sequence = 0
async function show(photoId) {
  const id = ++sequence
  open.value = true
  tab.value = photoId ? 'library' : 'display'
  baseline.value = loadError.value = saveError.value = ''
  loading.value = true
  try {
    const saved = await http.get(endpoint)
    if (id !== sequence) return
    config.value = galleryFrom(saved)
    baseline.value = JSON.stringify(config.value)
    if (photoId) {
      const row = config.value.works.find(item => item.id === photoId)
      if (row) edit(row)
      else message.warning('这张风景已从图库移除')
    }
  } catch (cause) {
    if (id === sequence) loadError.value = cause.message || '读取天气风景失败'
  } finally {
    if (id === sequence) loading.value = false
  }
}
// 从工作台直达单张风景。消费照片参数后，用户下次打开系统设置不再重复弹窗。
watch(() => route.query.photo, id => {
  if (typeof id !== 'string' || route.query.settingKey !== 'weatherGallery') return
  show(id)
  const { photo, ...query } = route.query
  router.replace({ query })
}, { immediate: true })
onDeactivated(() => {
  sequence++
  open.value = false
  editing.value = null
})
function close() {
  if (saving.value) return
  if (dirty.value) {
    open.value = true
    Modal.confirm({ title: '放弃未保存的风景设置？', okText: '放弃修改', cancelText: '继续编辑', onOk: discard })
  } else discard()
}
function discard() {
  sequence++
  open.value = false
  editing.value = null
}
function edit(row) {
  if (!row && config.value.works.length >= galleryLimit) return message.warning('图库已满，请先移除不再使用的风景')
  editing.value = row || emptyPhoto('photo-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-'))
}
function accept(row, keys) {
  const gallery = config.value
  const index = gallery.works.findIndex(item => item.id === row.id)
  if (index >= 0) gallery.works[index] = row
  else gallery.works.push(row)
  for (const [key, list] of Object.entries(gallery.groups)) {
    if (!keys.includes(key)) gallery.groups[key] = list.filter(id => id !== row.id)
    else if (!list.includes(row.id)) list.push(row.id)
  }
  tab.value = 'library'
  editing.value = null
}
function restore() {
  Modal.confirm({
    title: '恢复内置风景和默认展示规则？',
    content: '自定义照片保留，需重新分配天气。内置照片的替换图会解除天气引用。保存后才会生效。',
    okText: '恢复默认', cancelText: '取消',
    onOk() {
      const next = galleryFrom()
      next.works.push(...config.value.works.filter(row => row.id.startsWith('photo-')))
      config.value = next
    }
  })
}
async function save() {
  if (saving.value || !dirty.value) return
  saving.value = true
  saveError.value = ''
  try {
    const result = await http.put(endpoint, galleryPayload(config.value))
    config.value = galleryFrom(result)
    baseline.value = JSON.stringify(config.value)
    window.dispatchEvent(new Event(galleryChanged))
    message.success('天气背景配置已保存')
    discard()
  } catch (cause) {
    saveError.value = cause.message || '保存失败，请检查照片和展示规则'
  } finally {
    saving.value = false
  }
}
</script>
<style scoped>
.heading, .source, .source-search { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.gallery-tabs { min-height: 0; flex: 1 1 auto; }
.gallery-tabs :deep(.ant-tabs-content-holder) {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-gutter: stable;
  padding: 2px 8px 4px 2px;
}
.source-search > :first-child { flex: 1 1 200px; }
.source { padding-block: 12px; border-bottom: 1px solid var(--console-border); }
p { margin: 14px 0 6px; font-size: 13px; color: var(--console-text-secondary); }
</style>
