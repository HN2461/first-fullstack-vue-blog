<template>
  <a-modal :open="open" title="统一查找" :footer="null" :width="640" :body-style="{ overflow: 'hidden', maxHeight: '68vh' }"
    @cancel="open = false" @after-open-change="focusInput">
    <div class="personal-finder">
      <a-input-search ref="field" v-model:value="keyword" allow-clear :maxlength="80" :loading="busy"
        placeholder="查找菜单、文章、个人记录、待办、日报等" @search="fullSearch" />
      <a-alert v-if="error" :message="error" type="warning" />
      <div class="finder-results">
        <button v-for="row in rows" :key="row.type + row.path + row.label" @click="visit(row.path)">
          <a-tag>{{ row.type }}</a-tag>{{ row.label }}
        </button>
        <a-empty v-if="!busy && !rows.length && keyword.trim() && !error" description="没有找到匹配内容" />
      </div>
      <a-button v-if="auth.canAccessPath('/console/search')" type="link" @click="fullSearch">进入文章全文检索</a-button>
    </div>
  </a-modal>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { navigateMenu } from '@/utils/menuNavigation'
import http from '@/services/http'

const router = useRouter()
const auth = useAuthStore()
const open = ref(false)
const keyword = ref('')
const rows = ref([])
const error = ref('')
const busy = ref(false)
const field = ref(null)

function focusInput() {
  if (open.value) field.value?.focus()
}

function show() {
  open.value = true
  nextTick(focusInput)
}

function keyboard(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.isComposing) {
    event.preventDefault()
    show()
  }
}

function fullSearch() {
  if (auth.canAccessPath('/console/search')) visit({ path: '/console/search', query: { q: keyword.value.trim() } })
}

async function visit(path) {
  if (await navigateMenu(router, path)) open.value = false
}

watch([keyword, open, () => auth.user?.id, () => auth.menuPaths.join('|')], ([value, visible], _, clean) => {
  const q = value.trim()
  rows.value = []
  error.value = ''
  busy.value = Boolean(visible && q)
  if (!visible || !q) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await http.get('/api/personal/find', { params: { q }, signal: controller.signal })
      if (!controller.signal.aborted) rows.value = result
    } catch (e) {
      if (!controller.signal.aborted) error.value = e.message || '查找失败'
    } finally {
      if (!controller.signal.aborted) busy.value = false
    }
  }, 220)
  clean(() => {
    clearTimeout(timer)
    controller.abort()
  })
})

onMounted(() => {
  window.addEventListener('personal-find', show)
  window.addEventListener('keydown', keyboard)
})
onUnmounted(() => {
  window.removeEventListener('personal-find', show)
  window.removeEventListener('keydown', keyboard)
})
</script>

<style scoped>
.personal-finder {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
  max-height: min(65vh, calc(100dvh - var(--console-modal-top-gap) - var(--console-modal-bottom-gap) - 112px));
}

.finder-results {
  overflow-y: auto;
  min-height: 0;
}

.finder-results button {
  width: 100%;
  text-align: left;
  cursor: pointer;
  padding: 9px;
  color: inherit;
  border: 0;
  background: transparent;
  overflow-wrap: anywhere;
}

.finder-results button:hover {
  background: var(--console-surface-hover);
}
</style>
