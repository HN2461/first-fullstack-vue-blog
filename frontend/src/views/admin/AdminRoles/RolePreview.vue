<template>
  <a-modal :open="true" title="角色视角预览" :width="850" :footer="null"
    :body-style="{ maxHeight: 'min(70vh, calc(100dvh - 160px))', overflowY: 'auto' }" @cancel="emit('close')">
    <a-select v-model:value="ids" mode="multiple" show-search allow-clear option-filter-prop="label"
      placeholder="选择要合并预览的启用角色" :options="options" :max-tag-count="4" style="width: 100%" />
    <a-alert v-if="error" type="error" show-icon :message="error" />
    <a-skeleton v-else-if="busy" active />
    <template v-else-if="result">
      <div class="scope-summary">
        <a-tag color="blue">{{ identity }}</a-tag>
        <span>默认首页 {{ home }}</span>
        <span>工作台 {{ widgets.join('、') || '未开通' }}</span>
      </div>
      <a-alert v-for="hint in hints" :key="hint" type="warning" show-icon :message="hint" />
      <a-tabs>
        <a-tab-pane v-for="root in visible" :key="root.id" :tab="root.name">
          <a-list size="small" :data-source="pages(root)">
            <template #renderItem="{ item }">
              <a-list-item>
                <span>{{ item.label }}</span>
                <span class="scope-note">{{ access(item) }}</span>
              </a-list-item>
            </template>
          </a-list>
        </a-tab-pane>
      </a-tabs>
      <p class="scope-note">按已保存的角色合并展示，个人设置的首页和模块顺序可能不同。这里只显示菜单和操作说明。</p>
      <div v-if="hidden.length">隐藏入口 · {{ hidden.join('、') }}</div>
    </template>
    <a-empty v-else description="选择角色后查看菜单" />
  </a-modal>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listAllRbacRoles } from '@/services/admin'
import http from '@/services/http'
import { resolveConsoleHome } from '@/utils/consoleHome'
import { isRoutePathMatched } from '@/utils/routeMatch'
import { dependencyHints } from './roleDependencies'

const props = defineProps({ role: { type: Object, required: true } })
const emit = defineEmits(['close'])
const router = useRouter()
const ids = ref([props.role.id])
const options = ref([{ value: props.role.id, label: props.role.name }])
const result = ref(null)
const busy = ref(false)
const error = ref('')
const paths = computed(() => result.value?.menuPaths || [])
const visible = computed(() => result.value.rootMenus.filter(row => !row.hidden))
const identity = computed(() => result.value.isSuperAdmin ? '超级管理员' :
  paths.value.some(path => path === '/console' || path.startsWith('/console/manage/')) ? '管理员' : '普通成员')
const hints = computed(() => dependencyHints(paths.value))
const widgets = computed(() => result.value.widgets)
const home = computed(() => resolveConsoleHome({
  rootMenus: visible.value,
  canAccessPath: path => result.value.isSuperAdmin || paths.value.some(route => isRoutePathMatched(path, route))
}, router))

function pages(root, prefix = '', includeHidden = false) {
  if (root.hidden && !includeHidden) return []
  const label = prefix ? prefix + ' / ' + root.name : root.name
  const children = (root.children || []).flatMap(child => pages(child, label, includeHidden))
  return root.routePath ? [{ ...root, label }, ...children] : children
}

const hidden = computed(() => result.value.rootMenus.flatMap(root => pages(root, '', true))
  .filter(row => row.hidden).map(row => row.name))

function access(item) {
  if (result.value.isSuperAdmin) return '超级管理员'
  const limited = {
    '/console/manage/menus': '只读',
    '/console/manage/roles': '查看、预览',
    '/console/manage/approvals': '仅查看申请',
    '/console/manage/settings': '公共日历只读',
    '/console/manage/users': '查看、状态与备注',
    '/console/manage/monitor': '查看运行情况',
    '/console/manage/media-maintenance': '仅超级管理员',
    '/console/manage/trash': '查看、恢复、彻底删除',
    '/console/manage/articles': '编辑、发布及回收',
    '/console/resume-templates': paths.value.includes('/console/resumes') ? '预览和应用' : '仅预览'
  }
  return limited[item.routePath] || item.routePath
}

onMounted(async () => {
  try {
    const roles = await listAllRbacRoles()
    options.value = roles.filter(row => row.status === 'active').map(row => ({ value: row.id, label: row.name }))
  } catch {
    error.value = '无法加载可选角色'
  }
})

watch(() => ids.value.slice(), async (roleIds, _, cleanup) => {
  result.value = null
  error.value = ''
  busy.value = roleIds.length > 0
  if (!busy.value) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  try {
    const data = await http.post('/api/rbac/roles/preview', { roleIds }, { signal: controller.signal })
    if (!controller.signal.aborted) result.value = data
  } catch (e) {
    if (!controller.signal.aborted) error.value = e.message || '预览加载失败'
  } finally {
    if (!controller.signal.aborted) busy.value = false
  }
}, { immediate: true })
</script>

<style scoped>
.scope-summary {
  display: flex;
  align-items: center;
  gap: 8px 16px;
  flex-wrap: wrap;
  margin: 12px 0;
  overflow-wrap: anywhere;
}
.scope-note {
  color: var(--console-text-secondary);
  font-size: 13px;
  overflow-wrap: anywhere;
}
</style>
