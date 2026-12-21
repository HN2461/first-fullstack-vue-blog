<template>
  <div class="media-categories-page">
    <div v-if="loading && !categories.length" class="media-categories-status">
      <a-spin tip="正在加载资源分类" />
    </div>
    <div v-else-if="error" class="media-categories-status">
      <a-alert type="error" show-icon :message="error" />
      <a-button @click="load">重新加载</a-button>
    </div>
    <MediaCategoryWorkspace
      v-else
      :categories="categories"
      :current-user-id="auth.user?.id || ''"
      :can-view="auth.canAccessPath('/console/manage/media')"
      :submitting="saving"
      :save-version="version"
      @create="save('', $event)"
      @update="save"
      @delete="remove"
      @guide="guide = true"
      @browse="browse"
    >
      <template #tools>
        <MediaTagManager v-if="auth.canAccessPath('/console/manage/media')" />
      </template>
    </MediaCategoryWorkspace>
    <MediaGuideModal v-model:open="guide" topic="category" />
  </div>
</template>

<script setup>
import { onActivated, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { listAdminMediaCategories, createAdminMediaCategory, updateAdminMediaCategory, deleteAdminMediaCategory } from '@/services/admin'
import MediaCategoryWorkspace from './MediaCategoryWorkspace.vue'
import MediaTagManager from './MediaTagManager.vue'
import MediaGuideModal from './MediaGuideModal.vue'
import { useMediaConfirm } from './useMediaConfirm'
import { getMediaCategoryPath } from './mediaCategoryOptions'

const auth = useAuthStore()
const router = useRouter()
const { confirmAction } = useMediaConfirm()
const categories = ref([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const guide = ref(false)
const version = ref(0)
let request = 0

async function load() {
  const current = ++request
  loading.value = true
  error.value = ''
  try {
    const result = await listAdminMediaCategories({ scope: auth.isSuperAdmin ? 'all' : undefined })
    if (request === current) categories.value = result
  } catch (cause) {
    if (request === current) error.value = cause.message || '无法读取分类，请稍后重试'
  } finally {
    if (request === current) loading.value = false
  }
}

async function save(id, input) {
  if (saving.value) return
  saving.value = true
  try {
    if (id) await updateAdminMediaCategory(id, input)
    else await createAdminMediaCategory(input)
    message.success(id ? '文件夹已更新' : '文件夹已创建')
    await load()
    version.value++
  } catch (cause) {
    message.error(cause.message || '分类保存失败')
  } finally {
    saving.value = false
  }
}

function remove(item) {
  confirmAction({
    title: '删除资源分类',
    content: `确认删除「${getMediaCategoryPath(item, categories.value)}」？其中的文件会保留并归入你的顶层“未分类”。`,
    okText: '确认删除',
    okType: 'danger',
    async onOk() {
      await deleteAdminMediaCategory(item.id)
      message.success('分类已删除')
      await load()
    }
  }).catch((cause) => message.error(cause.message || '删除失败'))
}

function browse(item) {
  router.push({ path: '/console/manage/media', query: { view: 'folders', categoryId: item.id } })
}

onMounted(load)
onActivated(() => { if (!loading.value) load() })
onBeforeUnmount(() => { request++ })
</script>

<style scoped>
.media-categories-page {
  /* 控制台内容层只有最小高度，按可用视口限高才能让长目录在工作区内滚动。 */
  height: var(--console-page-available-height);
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.media-categories-status {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 12px;
  height: 100%;
}
</style>
