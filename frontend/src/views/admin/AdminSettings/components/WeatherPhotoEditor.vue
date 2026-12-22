<template>
  <a-modal :open="true" :title="existing ? '编辑风景' : '添加风景'" :width="820" :body-style="{ maxHeight: '69dvh', overflowY: 'auto' }"
    ok-text="应用到图库" cancel-text="取消" :mask-closable="false" @cancel="$emit('cancel')" @ok="accept">
    <div class="editor">
      <div class="toolbar">
        <a-button @click="picker = true">{{ draft.imageUrl ? '从媒体资产替换' : '从媒体资产选择' }}</a-button>
        <ResourceUpload scene="weather-gallery-image" accept="image/jpeg,image/png,image/webp,image/gif" :show-list="false" button-text="上传公开图片" @uploaded="select" />
        <a v-if="draft.imageUrl" :href="draft.imageUrl" target="_blank" rel="noopener noreferrer">查看图片</a>
        <a v-if="safeSource" :href="safeSource" target="_blank" rel="noopener noreferrer">原始来源 ↗</a>
        <a v-if="draft.title" :href="mapLink(draft)" target="_blank" rel="noopener noreferrer">{{ draft.longitude == null ? '地图搜索' : '地图定位' }}</a>
      </div>
      <small>上传的风景为公开资源，请确认已获授权。应用后需保存背景配置。</small>
      <template v-if="draft.imageUrl">
        <div class="toolbar">
          <a-radio-group v-model:value="target" size="small">
            <a-radio-button value="desktop">桌面横条</a-radio-button>
            <a-radio-button value="mobile">手机横条</a-radio-button>
            <a-radio-button value="dialog">天气弹窗</a-radio-button>
          </a-radio-group>
          <a-button size="small" @click="draft[target] = defaultCrop()">重置取景</a-button>
          <small>拖动照片调整取景，原图不变</small>
        </div>
        <div class="crop" :class="target" @pointerdown="start" @pointermove="move" @pointerup="drag = null" @pointercancel="drag = null" @lostpointercapture="drag = null">
          <img :src="draft.imageUrl" :alt="draft.title" :style="cropStyle(crop)" draggable="false" @load="measure" @error="unavailable = true">
        </div>
        <div class="ranges">
          <label v-for="item in ranges" :key="item.key">{{ item.label }} {{ crop[item.key] }}%
            <a-slider v-model:value="crop[item.key]" :min="item.min" :max="item.max" />
          </label>
        </div>
        <small>{{ draft.imageMediaId ? '媒体资产' : '系统内置' }} · {{ draft.filename }} · {{ dimensions }} · {{ ((draft.size || 0) / 1024).toFixed(1) }} KB</small>
      </template>
      <a-alert v-if="unavailable" message="照片无法读取，请重新选择或替换" type="warning" />
      <div class="toolbar">
        <a-switch v-model:checked="draft.enabled" aria-label="启用风景" />启用风景
        <a-switch v-model:checked="draft.reflection" aria-label="适用水面波光" />适用水面波光
        <a-button v-if="draft.imageMediaId" size="small" :loading="checking" @click="references">查看文件引用</a-button>
      </div>
      <small v-if="usage">{{ usage }}</small>
      <label>适用天气与时段
        <a-select v-model:value="keys" mode="multiple" :options="groupOptions" show-search option-filter-prop="label" allow-clear placeholder="可在天气匹配页继续调整" />
      </label>
      <div class="fields">
        <label v-for="field in fields" :key="field.key">{{ field.label }}
          <a-input v-model:value="draft[field.key]" :maxlength="field.max" :placeholder="field.placeholder || '未核实可留空'" allow-clear />
        </label>
        <label>匹配城市或区县
          <CityPicker v-model="draft.adcode" placeholder="搜索区划以启用同城优先" />
        </label>
        <label>精确位置（高德坐标）
          <div class="coordinates">
            <a-input-number v-model:value="draft.longitude" :min="-180" :max="180" placeholder="经度" />
            <a-input-number v-model:value="draft.latitude" :min="-90" :max="90" placeholder="纬度" />
          </div>
        </label>
      </div>
      <label>原始来源链接<a-input v-model:value="draft.source" :maxlength="1024" placeholder="https://" allow-clear /></label>
      <label>管理备注<a-textarea v-model:value="draft.notes" :maxlength="240" :rows="2" /></label>
    </div>
  </a-modal>
  <ResourcePicker v-model:open="picker" scene="weather-gallery-image" @select="select" />
</template>

<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { getAdminMediaReferences } from '@/services/admin'
import ResourceUpload from '@/components/resources/ResourceUpload.vue'
import ResourcePicker from '@/components/resources/ResourcePicker.vue'
import CityPicker from '@/components/weather/CityPicker.vue'
import { copy, cropStyle, defaultCrop, emptyPhoto, groupOptions, mapLink, photoGroups } from '@/components/weather/weatherGallery'

const props = defineProps({ photo: Object, groups: Object })
const emit = defineEmits(['cancel', 'accept'])
const existing = !!props.photo.title
const draft = ref(copy(props.photo))
const target = ref('desktop')
const crop = computed(() => draft.value[target.value])
const keys = ref(photoGroups(props.groups, draft.value.id))
const picker = ref(false)
const dimensions = ref(draft.value.dimensions || '读取尺寸中')
const checking = ref(false)
const unavailable = ref(existing && !draft.value.imageUrl)
const usage = ref('')
const fields = [
  ['title', '风景名称 *', 80, '请输入名称'], ['category', '分类', 40, '如湖泊、古建筑'],
  ['country', '国家或地区', 40], ['province', '省份', 40], ['city', '城市', 40], ['district', '区县', 40],
  ['spot', '景区名称', 80], ['location', '拍摄地点', 150], ['author', '作者或摄影师', 80], ['license', '授权许可', 80]
].map(([key, label, max, placeholder]) => ({ key, label, max, placeholder }))
const ranges = [
  { key: 'x', label: '水平', min: 0, max: 100 }, { key: 'y', label: '垂直', min: 0, max: 100 },
  { key: 'zoom', label: '缩放', min: 100, max: 250 }
]
const safeSource = computed(() => {
  try {
    const url = new URL(draft.value.source)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch { return '' }
})
let drag = null
let naturalRatio = 1
function measure(event) {
  const { naturalWidth, naturalHeight } = event.target
  naturalRatio = naturalWidth / naturalHeight
  dimensions.value = naturalWidth + ' × ' + naturalHeight
  unavailable.value = false
}
function start(event) {
  const area = event.currentTarget
  area.setPointerCapture(event.pointerId)
  const { width, height } = area.getBoundingClientRect()
  const scale = crop.value.zoom / 100
  // 只在可裁切范围内平移。宽高先按 cover 计算，缩放以相同的焦点为原点。
  drag = {
    left: event.clientX, top: event.clientY, ...crop.value,
    dx: Math.max(width, height * naturalRatio) * scale - width,
    dy: Math.max(height, width / naturalRatio) * scale - height
  }
}
function move(event) {
  if (!drag) return
  const limit = value => Math.round(Math.max(0, Math.min(100, value)))
  if (drag.dx > 1) crop.value.x = limit(drag.x - (event.clientX - drag.left) * 100 / drag.dx)
  if (drag.dy > 1) crop.value.y = limit(drag.y - (event.clientY - drag.top) * 100 / drag.dy)
}
function select(file) {
  const row = draft.value
  if (row.imageUrl || row.imageMediaId) {
    // 换图时保留展示身份和分组，清除只属于旧图的位置、署名和裁切数据。
    Object.assign(row, emptyPhoto(row.id), { enabled: row.enabled })
  }
  Object.assign(row, {
    title: (file.originalName || '新风景').replace(/\.[^.]+$/, '').slice(0, 80),
    imageMediaId: file.mediaId || file.id, imageUrl: file.url, filename: file.originalName, size: file.size
  })
  usage.value = ''
  dimensions.value = '读取尺寸中'
  unavailable.value = false
}
async function references() {
  const id = draft.value.imageMediaId
  checking.value = true
  try {
    const result = await getAdminMediaReferences(id)
    if (draft.value.imageMediaId === id) usage.value = result.references.map(row => row.ownerTitle).join('、') || '暂无已保存的引用'
  } catch (error) {
    message.error(error.message)
  } finally {
    checking.value = false
  }
}
function accept() {
  const row = draft.value
  if (!row.title.trim() || !row.imageUrl || unavailable.value) return message.warning('请选择有效图片并填写风景名称')
  if (row.source && !safeSource.value) return message.warning('请填写正确的来源链接')
  if ((row.longitude == null) !== (row.latitude == null)) return message.warning('经度和纬度需要同时填写')
  emit('accept', copy(row), keys.value)
}
</script>

<style scoped>
.editor { display: grid; gap: 12px; padding-right: 6px; }
.toolbar, .coordinates { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.toolbar :deep(.resource-upload) { display: inline-flex; }
.crop { margin: auto; width: 100%; overflow: hidden; border-radius: 6px; background: var(--console-surface-muted); cursor: grab; touch-action: none; }
.crop:active { cursor: grabbing; }
.desktop { aspect-ratio: 8 / 1; }
.mobile { max-width: 355px; aspect-ratio: 1.92; }
.dialog { max-width: 592px; aspect-ratio: 4.3; }
.crop img { width: 100%; height: 100%; display: block; object-fit: cover; pointer-events: none; }
.fields, .ranges { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px 16px; }
.ranges { grid-template-columns: repeat(3,minmax(0,1fr)); }
/* 取景按钮的根节点也是 label，仅为编辑表单的直属字段设置网格。 */
.editor > label, .fields > label, .ranges > label { display: grid; gap: 4px; min-width: 0; font-size: 13px; }
small { color: var(--console-text-secondary); overflow-wrap: anywhere; }
.coordinates > * { flex: 1 1 75px; }
@media (max-width: 600px) { .fields { grid-template-columns: minmax(0,1fr); } }
</style>
