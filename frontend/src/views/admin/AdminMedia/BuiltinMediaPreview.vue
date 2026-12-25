<template>
  <a-modal :open="true" :title="record.title" :width="948" :footer="null" destroy-on-close
    :body-style="{ maxHeight: 'min(70vh, 720px)', overflowY: 'auto' }" @cancel="emit('close')">
    <section class="builtin-detail">
      <div class="builtin-view">
        <div v-if="work" class="builtin-preview-tools">
          <a-radio-group v-model:value="effect" size="small" button-style="solid">
            <a-radio-button :value="false">原始文件</a-radio-button>
            <a-radio-button :value="true">首页效果</a-radio-button>
          </a-radio-group>
          <a-button v-if="effect && record.motion" size="small" @click="paused = !paused">{{ paused ? '继续播放' : '暂停' }}</a-button>
        </div>
        <div class="builtin-frame" :class="{ icon: record.mimeType === 'image/svg+xml', scene: effect }">
          <GalleryScene v-if="effect && work" :work="work" :paused="paused" :site-title="site.siteTitle" :author-name="site.profile?.authorName" preview />
          <a-result v-else-if="failed" status="warning" title="原件暂时无法读取，请刷新目录" />
          <img v-else-if="record.sampleOnly" class="font-sample server-font" :src="url" :alt="record.title + '样张'" @error="failed = true">
          <img v-else-if="record.kind === 'image'" :src="url" :alt="record.title" @error="failed = true">
          <video v-else-if="record.kind === 'video'" controls playsinline :src="url" @error="failed = true" />
          <a-spin v-else-if="!fontReady" />
          <div v-else class="font-sample" :style="{ fontFamily: family }">
            <div>{{ latin ? 'The quick brown fox' : '春风又绿江南岸' }}</div>
            <small>{{ latin ? 'Aa Bb Cc · 0123456789' : '知识库 · 文章与笔记' }}</small>
          </div>
        </div>
      </div>
      <aside>
        <div class="builtin-labels">
          <a-tag color="cyan" :bordered="false">内置 · 只读</a-tag>
          <a-tag :bordered="false">{{ record.status }}</a-tag>
        </div>
        <dl>
          <div><dt>文件名</dt><dd>{{ record.filename }}</dd></div>
          <div><dt>目录</dt><dd>{{ record.categoryPath }}</dd></div>
          <div><dt>文件</dt><dd>{{ record.mimeType }} · {{ size(record.size) }}</dd></div>
          <div v-if="record.dimensions"><dt>{{ record.mimeType === 'image/svg+xml' ? '画布' : '尺寸' }}</dt><dd>{{ record.dimensions }}</dd></div>
          <div><dt>使用位置</dt><dd>{{ record.usageText }}</dd></div>
          <div v-if="record.groups?.length"><dt>天气分组</dt><dd>{{ record.groups.join('、') }}</dd></div>
          <div v-if="record.keywords?.length"><dt>关联信息</dt><dd>{{ record.keywords.join(' · ') }}</dd></div>
          <div v-if="variants.length"><dt>同一作品</dt><dd>{{ variants.join('、') }}</dd></div>
          <div><dt>来源</dt><dd>
            <a v-if="record.sourceUrl" :href="record.sourceUrl" target="_blank" rel="noopener noreferrer">{{ record.credit }}</a>
            <template v-else>{{ record.credit || '项目内置' }}</template>
          </dd></div>
          <div v-if="record.license"><dt>许可</dt><dd>
            <a v-if="record.licenseUrl" :href="record.licenseUrl" target="_blank" rel="noopener noreferrer">{{ record.license }}</a>
            <template v-else>{{ record.license }}</template>
          </dd></div>
          <div><dt>资源编号</dt><dd>{{ record.id }}</dd></div>
        </dl>
        <a-space wrap>
          <a-button v-if="record.downloadable" type="primary" :href="url + '&download=1'" :download="record.filename">下载原件</a-button>
          <a-tag v-else :bordered="false">仅供预览</a-tag>
          <a-button v-if="canConfigure" @click="configure">前往{{ work ? '首页展览' : siteIcon ? '站点图标设置' : '天气设置' }}</a-button>
        </a-space>
      </aside>
    </section>
  </a-modal>
</template>

<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { BUILTIN_HOME_WORKS } from '@/utils/homeGalleryCatalog'
import { getMediaThumbnailUrl } from './mediaThumbnailUrl'
import { size } from './maintenance/format'

const GalleryScene = defineAsyncComponent(() => import('@/views/public/HomePage/GalleryScene.vue'))
const props = defineProps({ record: { type: Object, required: true } })
const emit = defineEmits(['close'])
const router = useRouter()
const auth = useAuthStore()
const site = useSiteStore()
const url = computed(() => getMediaThumbnailUrl(props.record))
const effect = ref(false)
const paused = ref(false)
const failed = ref(false)
const fontReady = ref(false)
const work = computed(() => props.record.section === 'home' && BUILTIN_HOME_WORKS.find(item => item.id === props.record.workId))
const variants = computed(() => work.value ? ['主图', work.value.portraitImageUrl && '竖屏图', work.value.videoUrl && '视频'].filter(Boolean) : [])
const siteIcon = computed(() => props.record.folder === 'site:logo')
const canConfigure = computed(() => auth.isSuperAdmin && auth.canAccessPath('/console/manage/settings') && (work.value || siteIcon.value || props.record.section === 'weather'))

function configure() {
  const query = siteIcon.value
    ? { section: 'site', settingKey: 'siteIcons' }
    : { section: 'experience', settingKey: work.value ? 'homeGallery' : 'weatherGallery' }
  if (!work.value && props.record.workId) query.photo = props.record.workId
  emit('close')
  router.push({ path: '/console/manage/settings', query })
}

// 字体仅在预览期间注册，避免切换账号后继续使用上一条记录的字形。
const family = 'BuiltinSample' + props.record.sha256.slice(0, 12)
const latin = props.record.key.includes(':latin:')
let font
let closed = false
onMounted(async () => {
  if (props.record.kind !== 'font' || props.record.sampleOnly) return
  try {
    font = new FontFace(family, 'url("' + url.value + '")')
    await font.load()
    if (!closed) {
      document.fonts.add(font)
      fontReady.value = true
    }
  } catch { failed.value = true }
})
onBeforeUnmount(() => {
  closed = true
  if (font) document.fonts.delete(font)
})
</script>

<style scoped>
.builtin-detail { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 32%); gap: 20px; color: var(--console-text); }
.builtin-preview-tools, .builtin-labels { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.builtin-view { min-width: 0; }
.builtin-frame { display: grid; grid-template-rows: minmax(0, 1fr); grid-template-columns: minmax(0, 1fr); place-items: center; height: min(52vh, 440px); overflow: hidden; border-radius: 6px; background: var(--console-surface-muted); border: 1px solid var(--console-border); }
.builtin-frame > img, .builtin-frame > video { width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.builtin-frame.icon { background: #f1f5f9; padding: 32px; }
.builtin-frame.scene { display: block; overflow: auto; }
.builtin-frame :deep(.gallery-scene) { width: 100%; min-height: 100%; }
.font-sample { font-size: clamp(20px, 2.7vw, 38px); text-align: center; padding: 16px; }
.server-font { background: white; }
.font-sample small { font-size: 0.58em; }
dl { display: grid; gap: 10px; font-size: 13px; margin: 14px 0 20px; }
dl > div { display: grid; grid-template-columns: 66px minmax(0, 1fr); gap: 8px; }
dt { color: var(--console-text-secondary); }
dd { margin: 0; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .builtin-detail { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .builtin-frame { height: min(36vh, 290px); }
}
</style>
