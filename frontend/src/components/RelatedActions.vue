<template>
  <a-dropdown v-if="actions.length && !embedded" :trigger="['click']">
    <a-button size="small">转为…</a-button>
    <template #overlay>
      <a-menu @click="({ key }) => start(key)">
        <a-menu-item v-for="item in actions" :key="item.key">{{ item.label }}</a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
  <a-modal :open="!!current" :title="current?.label" :confirm-loading="saving" :body-style="{ maxHeight: '62vh', overflowY: 'auto' }"
    ok-text="确认创建" @cancel="cancel" @ok="submit">
    <a-form layout="vertical" :inert="saving">
      <a-form-item label="标题"><a-input v-model:value="title" :maxlength="limit" show-count /></a-form-item>
      <a-form-item :label="current?.key === 'task' ? '备注' : '内容'">
        <a-textarea v-model:value="body" :maxlength="maxLength" show-count :auto-size="{ minRows: 4, maxRows: 10 }" />
      </a-form-item>
      <a-alert v-if="current?.key === 'draft'" type="warning" show-icon message="草稿可由文章管理员查看，创建前请移除私人信息。不会自动发布。" />
      <a-alert v-if="truncated" type="info" show-icon message="来源内容较长，已截取前段，请核对后再创建。" />
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import http from '@/services/http'
import { createMemo } from '@/services/memo'
import { createAdminArticle } from '@/services/admin'

const props = defineProps({ source: Object, kind: String, embedded: Boolean })
const auth = useAuthStore()
const current = ref(null)
const title = ref('')
const body = ref('')
const saving = ref(false)
const truncated = ref(false)
const limit = computed(() => current.value?.key === 'memo' ? 80 : 120)
const maxLength = computed(() => ({ task: 1000, memo: 5000, draft: 60000 })[current.value?.key] || 5000)
const actions = computed(() => [
  { key: 'task', label: '加入今日待办', path: '/console/todos' },
  { key: 'memo', label: '摘录到个人记录', path: '/console/memos' },
  { key: 'draft', label: '创建文章草稿', path: '/console/manage/articles' }
].filter(row => row.key !== props.kind && auth.menuPaths?.includes(row.path) && (row.key !== 'draft' || props.kind !== 'article')))

function start(key, selected = '') {
  const row = props.source
  current.value = actions.value.find(item => item.key === key)
  if (!current.value || !row) return
  title.value = String(row.title || row.stem || '').slice(0, limit.value)
  // 不携带结构化敏感字段、附件或私有来源链接到共享文章草稿。
  const content = selected || (props.kind === 'article' ? row.summary : [row.summary, row.accomplishments, row.contentMarkdown, row.content, row.stem, row.note].filter(Boolean).join('\n\n'))
  const routes = {
    article: '/console/article-directory/articles/' + encodeURIComponent(row.slug),
    task: '/console/todos?list=' + row.listId,
    memo: '/console/memos?record=' + row.id,
    journal: '/console/work-journal/daily?logId=' + row.id,
    question: '/console/question-bank/questions?keyword=' + encodeURIComponent(title.value.slice(0, 40))
  }
  const suffix = (props.kind !== 'task' || row.listId) && routes[props.kind] && key !== 'draft' ? '\n\n来源 ' + routes[props.kind] : ''
  const size = Math.max(0, maxLength.value - suffix.length)
  truncated.value = (content || '').length > size
  body.value = String(content || '').slice(0, size) + suffix
}

function cancel() {
  if (!saving.value) current.value = null
}

async function submit() {
  if (!title.value.trim() || saving.value) return message.warning('请填写标题')
  const key = current.value.key
  if (key !== 'task' && !body.value.trim()) return message.warning('请填写内容')
  saving.value = true
  try {
    const name = title.value.trim()
    if (key === 'memo') await createMemo({ title: name, content: body.value, kind: 'capture' })
    if (key === 'task') await http.post('/api/personal/today', { title: name, note: body.value })
    if (key === 'draft') await createAdminArticle({ title: name, contentMarkdown: body.value, status: 'draft' })
    message.success('已创建' + ({ task: '今日待办', memo: '个人记录', draft: '文章草稿' })[key])
    current.value = null
  } catch (error) {
    message.error(error.message || '创建失败')
  } finally {
    saving.value = false
  }
}

defineExpose({ start })
</script>
