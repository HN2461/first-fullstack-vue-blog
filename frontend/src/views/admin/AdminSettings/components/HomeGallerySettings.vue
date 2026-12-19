<template>
  <section class="home-gallery-settings">
    <div class="home-gallery-settings__intro">
      <strong>公开首页作品</strong>
      <a-button @click="openSettings">管理作品与播放</a-button>
    </div>

    <a-modal
      :open="visible" title="公开首页作品" :width="850" :body-style="bodyStyle"
      :mask-closable="false" :closable="!saving" :keyboard="!saving" destroy-on-close
      @cancel="requestClose"
    >
      <a-spin v-if="loading" tip="正在读取作品配置"><div class="gallery-loading"></div></a-spin>
      <a-alert v-else-if="loadError" type="error" :message="loadError" show-icon>
        <template #action><a-button size="small" @click="load">重试</a-button></template>
      </a-alert>
      <a-tabs v-else v-model:activeKey="tab" class="gallery-settings-tabs" size="small" :inert="saving || undefined">
        <a-tab-pane key="play" tab="播放设置">
          <a-form layout="vertical">
            <a-form-item label="首页展示">
              <a-radio-group v-model:value="config.mode">
                <a-radio-button value="classic">经典首页</a-radio-button>
                <a-radio-button value="fixed">固定作品</a-radio-button>
                <a-radio-button value="shuffle">随机轮播</a-radio-button>
              </a-radio-group>
            </a-form-item>
            <a-form-item v-if="config.mode === 'shuffle'" label="天气参考城市" extra="仅用已有天气调整轮播顺序，访客看不到城市，也不会触发查询。清空即可关闭。">
              <CityPicker v-model="config.weatherCity" placeholder="按天气优先播放匹配的作品（可选）" />
            </a-form-item>
            <a-form-item v-if="config.mode === 'fixed'" label="指定作品" required>
              <a-select v-model:value="config.fixedId" show-search option-filter-prop="label" placeholder="按名称或分类搜索作品" :options="workOptions" />
            </a-form-item>
            <template v-if="config.mode === 'shuffle'">
              <a-form-item label="停留期间的切换间隔">
                <a-space wrap>
                  <a-input-number v-model:value="config.intervalMinutes" :min="0" :max="1440" :precision="0" addon-after="分钟" aria-label="切换间隔分钟数" />
                  <a-button size="small" @click="config.intervalMinutes = 0">仅打开时</a-button>
                  <a-button size="small" @click="config.intervalMinutes = 15">15 分钟</a-button>
                  <a-button size="small" @click="config.intervalMinutes = 30">30 分钟</a-button>
                </a-space>
              </a-form-item>
              <a-form-item label="默认轮播作品" extra="未命中时段时使用。留空则展示经典首页。">
                <a-select v-model:value="config.selectedIds" mode="multiple" show-search option-filter-prop="label" placeholder="选择作品，或在作品库按分类批量加入" :options="workOptions" :max-tag-count="4" allow-clear />
              </a-form-item>
              <div class="gallery-row">
                <strong>播放时段（北京时间）</strong>
                <a-button size="small" :disabled="config.schedules.length >= 24" @click="addPeriod">添加时段</a-button>
              </div>
              <div v-for="(period, index) in config.schedules" :key="index" class="gallery-period">
                <div class="gallery-period__clock">
                  <a-input v-model:value="period.start" type="time" aria-label="开始时间（北京时间）" />
                  <span>至</span>
                  <a-input v-model:value="period.end" type="time" aria-label="结束时间（北京时间）" />
                  <small v-if="period.end && period.end < period.start">次日</small>
                </div>
                <a-select v-model:value="period.selectedIds" mode="multiple" show-search option-filter-prop="label" :options="workOptions" placeholder="时段内的作品" allow-clear :max-tag-count="2" />
                <a-button danger size="small" @click="config.schedules.splice(index, 1)">移除时段</a-button>
              </div>
            </template>
            <div class="gallery-play-preview">
              <a-input v-if="config.mode === 'shuffle'" v-model:value="previewTime" type="time" aria-label="预览用的北京时间" />
              <a-button @click="previewSelection">{{ config.mode === 'shuffle' ? '预览该时刻' : '预览当前选择' }}</a-button>
            </div>
          </a-form>
        </a-tab-pane>
        <a-tab-pane key="works" :tab="'作品库（' + allWorks.length + '）'">
          <HomeGalleryLibrary :config="config" :works="allWorks" @update="Object.assign(config, $event)" @preview="showPreview" />
        </a-tab-pane>
        <a-tab-pane key="sources" tab="作品来源">
          <form v-if="searchProviders.length" class="gallery-source-search" @submit.prevent="openSourceSearch">
            <a-select v-model:value="providerUrl" show-search option-filter-prop="label" :options="searchProviders" aria-label="作品搜索网站" />
            <a-input v-model:value="workKeyword" placeholder="搜索站外作品，例如星云、海浪" aria-label="站外作品关键词" allow-clear />
            <a-button html-type="submit" :disabled="!workKeyword.trim() || !providerUrl">搜索作品 ↗</a-button>
          </form>
          <a-input v-model:value="sourceQuery" placeholder="筛选下方来源网站或分类" aria-label="筛选作品来源" allow-clear />
          <ul class="gallery-sources">
            <li v-for="source in sources" :key="source.url">
              <div><a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }} ↗</a><small>{{ source.category }}</small></div>
              <a-button size="small" :disabled="config.works.length >= 100" @click="addFromSource(source)">收录链接</a-button>
            </li>
          </ul>
          <a-empty v-if="!sources.length" description="没有匹配的来源"><a-button @click="sourceQuery = ''">清除筛选</a-button></a-empty>
        </a-tab-pane>
      </a-tabs>
      <a-alert v-if="saveError" class="gallery-error" type="error" :message="saveError" show-icon />
      <template #footer>
        <a-button :disabled="saving" @click="requestClose">取消</a-button>
        <a-button type="primary" :disabled="loading || !!loadError || !dirty" :loading="saving" @click="save">保存首页配置</a-button>
      </template>
    </a-modal>

    <HomeGalleryWorkEditor v-model:open="sourceEditorOpen" :work="sourceWork" :categories="categories" @accept="acceptSource" />
    <a-modal v-model:open="previewOpen" title="首页预览" :width="900" :body-style="bodyStyle" :footer="null" destroy-on-close>
      <div class="gallery-preview-scroll">
        <GalleryScene v-if="previewWork && previewOpen" :work="previewWork" :site-title="siteStore.siteTitle"
                      :author-name="siteStore.profile.authorName" :paused="previewPaused" preview>
          <template #actions><span class="scene-primary">登录知识库</span></template>
          <template v-if="previewWork.sceneKey || previewWork.videoUrl" #controls>
            <button type="button" :aria-pressed="previewPaused" @click="previewPaused = !previewPaused">
              {{ previewPaused ? '继续播放' : '暂停播放' }}
            </button>
          </template>
        </GalleryScene>
        <p v-else class="gallery-classic-preview">此设置展示经典首页，可浏览最近发布和推荐文章。</p>
      </div>
    </a-modal>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { message, Modal } from 'ant-design-vue'
import http from '@/services/http'
import { useSiteStore } from '@/stores/site'
import { BUILTIN_HOME_WORKS, HOME_GALLERY_SOURCES, drawHomeGalleryWork, resolveHomeGalleryPool } from '@/utils/homeGalleryCatalog'
import GalleryScene from '@/views/public/HomePage/GalleryScene.vue'
import CityPicker from '@/components/weather/CityPicker.vue'
import HomeGalleryLibrary from './HomeGalleryLibrary.vue'
import HomeGalleryWorkEditor from './HomeGalleryWorkEditor.vue'

const endpoint = '/api/admin/settings/home-gallery'
// 保留固定标签栏和底部操作，滚动只发生在当前标签面板内。
const bodyStyle = { maxHeight: '70vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
const siteStore = useSiteStore()
const visible = ref(false)
const config = ref({ mode: 'shuffle', fixedId: BUILTIN_HOME_WORKS[0].id, intervalMinutes: 15, selectedIds: BUILTIN_HOME_WORKS.map((work) => work.id), works: [], schedules: [] })
const baseline = ref('')
const dirty = computed(() => !!baseline.value && baseline.value !== JSON.stringify(config.value))
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const tab = ref('play')
const sourceQuery = ref('')
const searchProviders = HOME_GALLERY_SOURCES.filter((source) => source.searchUrl?.includes('{query}')).map((source) => ({ label: source.title, value: source.searchUrl }))
const providerUrl = ref(searchProviders[0]?.value)
const workKeyword = ref('')
const sourceWork = ref(null)
const sourceEditorOpen = ref(false)
const previewOpen = ref(false)
const previewWork = ref(null)
const previewPaused = ref(false)
const previewTime = ref('')
const allWorks = computed(() => [...BUILTIN_HOME_WORKS, ...config.value.works])
const categories = computed(() => [...new Set(allWorks.value.map((work) => work.category))])
const workOptions = computed(() => allWorks.value.map((work) => ({ value: work.id, label: work.title + ' · ' + work.category })))
const sources = computed(() => {
  const query = sourceQuery.value.trim().toLowerCase()
  return HOME_GALLERY_SOURCES.filter((source) => [source.title, source.category, source.url].some((field) => field.toLowerCase().includes(query)))
})
let loadSequence = 0
let previousDraw = null

function openSettings() {
  tab.value = 'play'
  sourceQuery.value = ''
  workKeyword.value = ''
  previousDraw = null
  previewTime.value = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' })
  visible.value = true
  load()
}

async function load() {
  const sequence = ++loadSequence
  loading.value = true
  loadError.value = ''
  saveError.value = ''
  baseline.value = ''
  try {
    const result = await http.get(endpoint)
    if (sequence !== loadSequence) return
    config.value = result
    baseline.value = JSON.stringify(result)
  } catch (error) {
    if (sequence === loadSequence) loadError.value = error.message || '无法读取首页配置'
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

function requestClose() {
  if (saving.value) return
  if (!dirty.value) return close()
  Modal.confirm({ title: '放弃尚未保存的首页配置？', okText: '放弃修改', cancelText: '继续编辑', onOk: close })
}

function close() {
  loadSequence++
  visible.value = false
  previewOpen.value = false
  sourceEditorOpen.value = false
}

function addPeriod() {
  const start = config.value.schedules.at(-1)?.end || '18:00'
  const endHour = (Number(start.slice(0, 2)) + 1) % 24
  config.value.schedules.push({ start, end: String(endHour).padStart(2, '0') + start.slice(2), selectedIds: [] })
}

function addFromSource(source) {
  sourceWork.value = { title: source.title, category: source.category, kind: 'link', linkUrl: source.url }
  sourceEditorOpen.value = true
}

function openSourceSearch() {
  const keyword = workKeyword.value.trim()
  if (!keyword || !providerUrl.value) return
  const target = providerUrl.value.replace('{query}', encodeURIComponent(keyword))
  window.open(target, '_blank', 'noopener,noreferrer')
}

function acceptSource(work) {
  config.value.works.push(work)
  tab.value = 'works'
}

function showPreview(work) {
  previewPaused.value = false
  previewWork.value = work
  previewOpen.value = true
}

function previewSelection() {
  const isShuffle = config.value.mode === 'shuffle'
  if (config.value.mode === 'fixed' && !config.value.fixedId) return message.warning('请先选择固定作品')
  if (isShuffle && !previewTime.value) return message.warning('请先指定预览时间')
  const scheduleError = isShuffle && getScheduleError(config.value.schedules)
  if (scheduleError) return message.warning(scheduleError)
  // 播放计划按北京时间每日循环，用固定业务日期即可预演跨午夜规则。
  const instant = isShuffle ? new Date('2000-01-01T' + previewTime.value + ':00+08:00') : new Date()
  const pool = resolveHomeGalleryPool(config.value, instant)
  const categoryOf = (id) => allWorks.value.find((work) => work.id === id)?.category
  const result = drawHomeGalleryWork(pool, previousDraw, Math.random, categoryOf)
  previousDraw = result.state
  showPreview(allWorks.value.find((work) => work.id === result.id) || null)
}

function getScheduleError(periods) {
  const spans = []
  for (const [index, { start, end, selectedIds }] of periods.entries()) {
    const label = '第 ' + (index + 1) + ' 个时段'
    if (!start || !end || !selectedIds.length) return '请为' + label + '填齐起止时间并选择作品'
    if (start === end) return label + '的起止时间不能相同'
    // 排期边界与服务端一致，跨午夜的时段在零点拆开，相邻时段允许首尾相接。
    if (start < end) spans.push({ start, end, label })
    else {
      spans.push({ start, end: '24:00', label })
      if (end > '00:00') spans.push({ start: '00:00', end, label })
    }
  }
  spans.sort((a, b) => a.start.localeCompare(b.start))
  const overlap = spans.findIndex((span, index) => index > 0 && span.start < spans[index - 1].end)
  return overlap < 0 ? '' : spans[overlap - 1].label + '与' + spans[overlap].label + '重叠，请调整起止时间'
}

async function save() {
  if (saving.value || loading.value || loadError.value) return
  const data = config.value
  if (data.mode === 'fixed' && !data.fixedId) return message.warning('请选择固定展示的作品')
  if (!Number.isInteger(data.intervalMinutes) || data.intervalMinutes < 0 || data.intervalMinutes > 1440) return message.warning('切换间隔须为 0 到 1440 的整数分钟')
  const scheduleError = getScheduleError(data.schedules)
  if (scheduleError) {
    tab.value = 'play'
    return message.warning(scheduleError)
  }
  saving.value = true
  saveError.value = ''
  try {
    // imageUrl 由资源服务解析；写入只携带图片身份，以便统一核对和维护引用。
    const works = data.works.map(({ imageUrl, ...work }) => work)
    const saved = await http.put(endpoint, { ...data, works })
    config.value = saved
    baseline.value = JSON.stringify(saved)
    siteStore.setProfile({ ...siteStore.profile, homeGalleryEnabled: saved.mode !== 'classic' })
    message.success('首页作品配置已保存')
    close()
  } catch (error) {
    saveError.value = error.message || '保存失败，请重试'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.home-gallery-settings__intro, .gallery-row, .gallery-play-preview, .gallery-period__clock { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.home-gallery-settings__intro, .gallery-row { justify-content: space-between; }
.gallery-loading { min-height: 120px; }
.gallery-settings-tabs { flex: 1 1 auto; min-height: 0; }
.gallery-settings-tabs :deep(.ant-tabs-content-holder) { overflow-y: auto; overscroll-behavior: contain; }
.gallery-preview-scroll { min-height: 0; overflow-y: auto; }
.gallery-period { display: grid; grid-template-columns: minmax(230px, auto) minmax(120px, 1fr) auto; align-items: center; gap: 8px; padding-top: 10px; }
.gallery-period__clock .ant-input, .gallery-play-preview .ant-input { width: 107px; }
.gallery-period__clock small, .gallery-sources small { color: var(--console-text-secondary); }
.gallery-play-preview { padding-top: 14px; }
.gallery-sources { list-style: none; margin: 8px 0 0; padding: 0; }
.gallery-source-search { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.gallery-source-search > .ant-select { flex: 1 1 180px; min-width: 0; }
.gallery-source-search > .ant-input-affix-wrapper { flex: 2 1 200px; }
.gallery-sources li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--console-border); }
.gallery-sources li div { display: grid; gap: 4px; }
.gallery-classic-preview { margin: 0; }
.gallery-error { margin-top: 12px; }
@media (max-width: 660px) {
  .gallery-period { grid-template-columns: minmax(0, 1fr) auto; }
  .gallery-period__clock { grid-column: 1 / -1; }
}
</style>
