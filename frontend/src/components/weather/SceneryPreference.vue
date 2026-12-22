<template>
  <section class="personal-scenery">
    <div class="line">
      <span>背景配置</span>
      <a-radio-group :value="choice.custom" size="small" @change="setCustom($event.target.value)">
        <a-radio-button :value="false">跟随站点默认</a-radio-button>
        <a-radio-button :value="true">使用个人设置</a-radio-button>
      </a-radio-group>
      <a-button size="small" @click="begin(choice.custom)">自定义风景与切换效果</a-button>
    </div>
    <a-modal :open="visible" title="个人风景与切换效果" :width="800" ok-text="完成" cancel-text="取消" :body-style="{ maxHeight: '68dvh', overflowY: 'auto' }" destroy-on-close @cancel="visible = false" @ok="apply">
      <template v-if="draft">
        <div class="line">
          <a-radio-group v-model:value="draft.custom" size="small">
            <a-radio-button :value="false">跟随站点默认</a-radio-button>
            <a-radio-button :value="true">使用个人设置</a-radio-button>
          </a-radio-group>
          <a-popconfirm title="重置个人切换参数、喜欢和隐藏的照片？" @confirm="reset">
            <a-button size="small">恢复系统默认</a-button>
          </a-popconfirm>
        </div>
        <SceneryPlayback v-if="draft.custom" personal :rules="draft.playback" :photos="available" />
        <small v-else>当前使用站点默认设置。选择「使用个人设置」可调整图片、停留时间和渐显速度。</small>
        <SceneryPreview :gallery="gallery" :prefs="{ ...prefs, scenery: draft, sceneryChange: draft.custom ? draft.playback.rotate : prefs.sceneryChange }" />
        <div class="line">
          <a-input v-model:value="query" placeholder="搜索风景或地点" allow-clear style="width: 200px" />
          <a-radio-group v-model:value="scope" size="small">
            <a-radio-button value="all">全部</a-radio-button>
            <a-radio-button value="liked">喜欢</a-radio-button>
            <a-radio-button value="hidden">已隐藏</a-radio-button>
          </a-radio-group>
        </div>
        <div class="choices">
          <div v-for="row in filtered" :key="row.id" class="choice">
            <img loading="lazy" :src="row.imageUrl" :alt="row.title">
            <div><strong>{{ row.title }}</strong><small>{{ placeName(row) }}</small></div>
            <a-button size="small" type="link" @click="toggle('liked', row.id)">{{ draft.liked.includes(row.id) ? '取消喜欢' : '喜欢' }}</a-button>
            <a-button size="small" @click="toggle('hidden', row.id)">{{ draft.hidden.includes(row.id) ? '恢复显示' : '不再显示' }}</a-button>
          </div>
          <a-empty v-if="!filtered.length" description="没有符合筛选的风景" />
        </div>
        <small>点击完成后，请在“天气与出行”保存偏好。喜欢和隐藏只对当前账号生效。</small>
      </template>
    </a-modal>
  </section>
</template>
<script setup>
import { computed, ref, onDeactivated } from 'vue'
import { message } from 'ant-design-vue'
import { copy, placeName } from './weatherGallery'
import SceneryPlayback from './SceneryPlayback.vue'
import SceneryPreview from './SceneryPreview.vue'

const props = defineProps({ prefs: Object, gallery: Object })
const visible = ref(false)
const draft = ref(null)
const query = ref('')
const scope = ref('all')
const choice = computed(() => props.prefs.scenery || { custom: false, liked: [], hidden: [] })
const available = computed(() => props.gallery.works.filter(row => !draft.value.hidden.includes(row.id)))
const filtered = computed(() => props.gallery.works.filter(row =>
  (scope.value === 'all' || draft.value[scope.value].includes(row.id)) &&
  (row.title + placeName(row)).includes(query.value.trim())))
function reset() {
  draft.value = { custom: false, liked: [], hidden: [], playback: copy(props.gallery.playback) }
  scope.value = 'all'
}
function setCustom(custom) {
  if (custom) return begin(true)
  props.prefs.scenery = { ...choice.value, custom: false }
}
function begin(custom) {
  // 先在副本上编辑，取消时不应提前启用个人参数。
  query.value = ''
  scope.value = 'all'
  draft.value = copy({ ...choice.value, custom, playback: choice.value.playback || props.gallery.playback })
  // 自动切换统一由外层开关控制，进入自定义时继承当前选择。
  draft.value.playback.rotate = props.prefs.sceneryChange
  visible.value = true
}
onDeactivated(() => { visible.value = false })
function toggle(key, id) {
  const add = !draft.value[key].includes(id)
  for (const field of ['liked', 'hidden']) draft.value[field] = draft.value[field].filter(item => item !== id)
  if (add) draft.value[key].push(id)
}
function apply() {
  const rules = draft.value.playback
  const valid = id => available.value.some(row => row.id === id)
  if (draft.value.custom && ((rules.mode === 'fixed' && !valid(rules.fixedId)) ||
    (rules.mode === 'selected' && !rules.selectedIds.some(valid)))) return message.warning('请选择可显示的风景')
  props.prefs.scenery = copy(draft.value)
  if (draft.value.custom) props.prefs.scenery.playback.rotate = props.prefs.sceneryChange
  visible.value = false
}
</script>
<style scoped>
.personal-scenery { min-width: 0; }
.line, .choice { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.line { justify-content: space-between; margin-block: 10px; }
.choices { overflow: auto; max-height: 30dvh; margin-bottom: 10px; }
.choice { padding: 8px 0; border-bottom: 1px solid var(--console-border); }
.choice img { width: 105px; height: 46px; object-fit: cover; border-radius: 4px; }
.choice div { flex: 1 1 110px; overflow-wrap: anywhere; }
.choice strong, small { display: block; font-size: 13px; }
small { color: var(--console-text-secondary); }
</style>
