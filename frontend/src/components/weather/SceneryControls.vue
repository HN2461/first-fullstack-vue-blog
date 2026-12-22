<template>
  <div class="scenery-controls">
    <a-tooltip :title="'图中风景 · ' + scene.item.title">
      <button type="button" :aria-label="'查看风景 ' + scene.item.title" @click="inspect"><ImageIcon :size="16" /></button>
    </a-tooltip>
    <a-tooltip v-if="scene.automatic" :title="scene.paused ? '继续切换风景' : '暂停切换风景'">
      <button type="button" :aria-label="scene.paused ? '继续切换风景' : '暂停切换风景'" @click="scene.pause">
        <component :is="scene.paused ? Play : Pause" :size="15" />
      </button>
    </a-tooltip>
    <a-tooltip v-if="scene.count > 1" title="下一张风景">
      <button type="button" aria-label="下一张风景" @click="scene.next"><SkipForward :size="16" /></button>
    </a-tooltip>
  </div>
  <a-modal v-model:open="open" title="图中风景" :width="610" :footer="null" :body-style="{ maxHeight: '70dvh', overflowY: 'auto' }">
    <section v-if="photo" class="scenery-info">
      <img :src="photo.imageUrl" :alt="photo.title">
      <strong>{{ photo.title }}</strong>
      <span>图中地点　{{ [photo.country, placeName(photo)].filter(Boolean).join(' · ') }}</span>
      <span>适用天气　{{ groupNames || '未指定' }}</span>
      <span>图片来源　{{ photo.imageMediaId ? '媒体资产' : '系统内置' }}　{{ photo.author }}　{{ photo.license }}</span>
      <span v-if="photo.longitude != null">经纬度　{{ photo.longitude }}，{{ photo.latitude }}</span>
      <a-space wrap>
        <a :href="photo.imageUrl" target="_blank" rel="noopener noreferrer">查看图片</a>
        <a v-if="photo.source" :href="photo.source" target="_blank" rel="noopener noreferrer">原始来源</a>
        <a :href="mapLink(photo)" target="_blank" rel="noopener noreferrer">{{ photo.longitude == null ? '地图搜索' : '地图定位' }}</a>
      </a-space>
      <a-space wrap>
        <a-button :disabled="saving" @click="change('liked')">{{ liked ? '取消喜欢' : '设为喜欢' }}</a-button>
        <a-button :disabled="saving" @click="change('hidden')">不再显示</a-button>
        <a-button v-if="auth.isSuperAdmin && auth.canAccessPath('/console/manage/settings')" @click="manage">管理这张风景</a-button>
      </a-space>
    </section>
  </a-modal>
</template>

<script setup>
import { computed, onDeactivated, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Image as ImageIcon, Pause, Play, SkipForward } from '@lucide/vue'
import { message } from 'ant-design-vue'
import { updateProfile } from '@/services/http'
import { useAuthStore } from '@/stores/auth'
import { copy, labels, mapLink, photoGroups, placeName } from './weatherGallery'

const props = defineProps({ scene: Object, gallery: Object, prefs: Object })
const auth = useAuthStore()
const router = useRouter()
const open = ref(false)
const photo = ref(null)
const saving = ref(false)
onDeactivated(() => { open.value = false })
const liked = computed(() => props.prefs.scenery.liked.includes(photo.value?.id))
const groupNames = computed(() => photoGroups(props.gallery.groups, photo.value.id).map(k => labels[k]).join('、'))

function inspect() {
  // 保留打开时看到的照片，即使背景已切换也不会将操作应用到下一张。
  photo.value = props.scene.item
  open.value = true
}
function manage() {
  open.value = false
  router.push({ path: '/console/manage/settings', query: { section: 'experience', settingKey: 'weatherGallery', photo: photo.value.id } })
}
async function change(field) {
  if (saving.value) return
  const account = auth.user.id
  const id = photo.value.id
  const weather = copy(props.prefs)
  const choices = weather.scenery
  const remove = field === 'liked' && liked.value
  // 停用的风景可能将来重新启用，保留曾经隐藏过的记录。
  for (const key of ['liked', 'hidden']) choices[key] = choices[key].filter(item => item !== id)
  if (!remove) choices[field].push(id)
  saving.value = true
  try {
    const result = await updateProfile({ weather })
    if (auth.user?.id !== account) return
    auth.user.weather = result.weather
    message.success(field === 'hidden' ? '已隐藏，可在个人中心的天气与出行中恢复' : remove ? '已取消喜欢' : '已加入喜欢的风景')
    if (field === 'hidden') open.value = false
  } catch (error) {
    message.error(error.message)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.scenery-controls { display: flex; flex-direction: row-reverse; position: absolute; bottom: 5px; right: 12px; gap: 2px; }
.scenery-controls button { display: inline-grid; place-items: center; width: 28px; height: 28px; padding: 0; border: none; color: white; background: rgb(0 17 32 / 42%); border-radius: 5px; cursor: pointer; }
.scenery-controls button:hover { background: rgb(0 17 32 / 70%); }
@media (hover: hover) {
  .scenery-controls:not(:hover):not(:focus-within) button:not(:first-child) { opacity: 0; }
}
.scenery-info { display: grid; gap: 10px; color: var(--console-text); overflow-wrap: anywhere; }
.scenery-info img { width: 100%; height: clamp(120px, 26vh, 235px); object-fit: contain; background: var(--console-surface-muted); border-radius: 6px; }
.scenery-info > span { font-size: 13px; color: var(--console-text-secondary); }
@container welcome (max-width: 710px) {
  .scenery-controls { bottom: 60px; right: 12px; }
  .scenery-controls button { width: 32px; height: 32px; }
}
</style>
