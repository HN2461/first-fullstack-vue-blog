<template>
  <a-spin v-if="loading" tip="正在读取上传规则" />
  <a-alert v-else-if="error" type="error" :message="error" show-icon>
    <template #action><a-button @click="load">重试</a-button></template>
  </a-alert>
  <div v-else-if="quota" class="report">
    <div class="report-bar">
      <strong>用户配额</strong>
      <a-input v-model:value="keyword" placeholder="搜索用户名" allow-clear />
      <span>0 表示不限制。用量列不含密码箱，配额校验包含回收站和密码箱。</span>
    </div>
    <div class="report-table">
      <BlogTable :key="revision" :api-fn="list" :params="{ keyword }" :columns="columns" :scroll="{ x: 810 }" height="100%">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'bytes'">{{ size(record.bytes) }}</template>
          <template v-if="limits[column.key]">{{ record[column.key] || '不限' }}</template>
          <a-button v-if="column.key === 'action'" type="link" @click="draft = { ...record }">查看 / 设置</a-button>
        </template>
        <template #empty>
          <div class="report-empty"><UserOutlined /><strong>没有匹配的用户</strong><a-button @click="keyword = ''">清空搜索</a-button></div>
        </template>
      </BlogTable>
    </div>
    <a-modal :open="Boolean(draft)" :title="'调整配额 · ' + (draft?.name || '')" :confirm-loading="saving"
      :body-style="{ maxHeight: '60vh', overflowY: 'auto' }" @cancel="draft = null" @ok="saveLimit">
      <a-form v-if="draft" layout="vertical">
        <a-form-item v-for="(label, key) in limits" :key="key" :label="label">
          <a-input-number v-model:value="draft[key]" :min="0" :max="1048576" :precision="0" style="width: 100%" />
        </a-form-item>
        下调限额只限制后续上传，不会移除已有文件。
      </a-form>
    </a-modal>
  </div>
  <template v-else>
    <MediaUploadSettingsModal open :value="rules" :submitting="saving" :max-concurrent="data.maxConcurrent" @submit="saveRules" />
    <a-divider orientation="left">普通素材回收策略</a-divider>
    <div class="report-bar">
      <a-switch v-model:checked="enabled" checked-children="自动清理" un-checked-children="关闭" />
      <a-input-number v-model:value="days" :disabled="!enabled" :min="7" :max="365" :precision="0" /> 天
      <a-popconfirm :title="enabled ? '启用后新删除的公开个人素材到期将永久清理，无法恢复。确认启用？' : '确认关闭自动清理？'"
        ok-type="danger" @confirm="saveRetention">
        <a-button :disabled="enabled && !days" :loading="saving">单独保存回收策略</a-button>
      </a-popconfirm>
      <span>当前{{ data.retention.days ? '启用 ' + data.retention.days + ' 天' : '已关闭' }}。仅处理策略保存后新删除的公开个人素材，有引用时跳过。</span>
    </div>
    <a-divider orientation="left">业务上传规则</a-divider>
    <div class="report-bar">
      <span>单文件容量仅可在场景上限内收紧，留空恢复原规则。新限制只影响后续上传。</span>
      <a-button :loading="saving" :disabled="!sceneChanged" @click="saveSceneLimits">保存业务容量</a-button>
    </div>
    <div class="report-list">
      <div v-for="scene in data.scenes" :key="scene.id">
        <strong>{{ scene.label }}</strong>
        <span>{{ scene.extensions ? scene.extensions.join(' / ') || '当前未允许图片扩展名' : scene.imageFormats?.join(' / ') || '按业务及格式规则' }}</span>
        <a-tooltip :title="'场景上限 ' + scene.originalMB + ' MB' + (scene.globalMB ? '，素材上限 ' + scene.globalMB + ' MB' : '')">
          <span>已生效 {{ size(scene.maxBytes) }} / 文件 · 最多 {{ scene.maxFiles }} 个</span>
        </a-tooltip>
        <a-tag>{{ scene.accessScope === 'public' ? '公开' : '私有' }}</a-tag>
        <span v-if="scene.id === 'admin-library'">按素材上传限制，密码箱独立验证</span>
        <a-input-number v-else :disabled="saving" v-model:value="sceneLimits[scene.id]" :aria-label="scene.label + '单文件上限'"
                        :placeholder="'上限 ' + scene.originalMB" :min="1" :max="scene.originalMB" :precision="0" addon-after="MB" />
      </div>
    </div>
  </template>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { UserOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import BlogTable from '@/components/BlogTable.vue'
import { getAdminMediaUploadRules } from '@/services/admin'
import http from '@/services/http'
import MediaUploadSettingsModal from '../MediaUploadSettingsModal.vue'
import { size } from './format'

defineProps({ quota: Boolean })
const draft = ref(null)
const data = ref({})
const revision = ref(0)
const keyword = ref('')
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const rules = ref({})
const sceneLimits = ref({})
const sceneChanged = computed(() => data.value.scenes?.some(scene =>
  (sceneLimits.value[scene.id] ?? null) !== scene.configuredMB
))
const enabled = ref(false)
const days = ref(30)
const limits = { capacityMB: '总空间（MB）', dailyMB: '每日容量（MB）', dailyFiles: '每日文件数' }
const columns = Object.entries({ name: '用户', bytes: '普通资源占用', ...limits, action: '操作' })
  .map(([key, title]) => ({ title, key, dataIndex: key, width: 142, ellipsis: true }))
async function list({ page, pageSize }) {
  const users = data.value.users.filter((u) => u.name.toLowerCase().includes(keyword.value.trim().toLowerCase()))
  return { items: users.slice((page - 1) * pageSize, page * pageSize), total: users.length }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [policies, upload] = await Promise.all([http.get('/api/admin/media-maintenance/policies'), getAdminMediaUploadRules()])
    data.value = policies
    sceneLimits.value = Object.fromEntries(policies.scenes.map(item => [item.id, item.configuredMB]))
    enabled.value = Boolean(policies.retention.days)
    days.value = policies.retention.days || 30
    rules.value = { ...policies.limits, mediaMaxFilesPerUpload: upload.maxFiles, mediaMaxFileSizeMB: upload.maxFileSizeMB, mediaAllowedExtensions: upload.allowedExtensions }
    revision.value++
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}

async function saveRetention() {
  if (saving.value) return
  saving.value = true
  try {
    await http.put('/api/admin/media-maintenance/retention', { days: enabled.value ? days.value : 0 })
    message.success('回收策略已保存')
    data.value.retention = { days: enabled.value ? days.value : 0 }
  } catch (cause) {
    message.error(cause.message)
  } finally {
    saving.value = false
  }
}

async function saveLimit() {
  if (saving.value || !draft.value) return
  saving.value = true
  try {
    const { id, capacityMB, dailyMB, dailyFiles } = draft.value
    await http.put('/api/admin/media-maintenance/quota/' + id, { capacityMB, dailyMB, dailyFiles })
    message.success('配额已保存')
    draft.value = null
    await load()
  } catch (cause) {
    message.error(cause.message)
  } finally {
    saving.value = false
  }
}

async function saveSceneLimits() {
  const mediaSceneLimits = Object.fromEntries(Object.entries(sceneLimits.value).filter(([, value]) => value != null))
  await saveRules({ mediaSceneLimits })
}

async function saveRules(input) {
  if (saving.value) return
  saving.value = true
  try {
    const scenesOnly = Boolean(input.mediaSceneLimits)
    const changes = scenesOnly ? input : Object.fromEntries(Object.entries(input)
      .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(rules.value[key])))
    if (!Object.keys(changes).length) return message.info('上传限制没有变化')
    await http.patch('/api/admin/media-maintenance/settings', changes)
    message.success('上传限制已保存')
    // 各区分开保存，刷新生效值时不销毁其他区还在编辑的草稿。
    if (!scenesOnly) rules.value = { ...input }
    try {
      const policies = await http.get('/api/admin/media-maintenance/policies')
      data.value.scenes = policies.scenes
    } catch {
      message.warning('已保存，生效限制暂未刷新，请稍后重新打开')
    }
  } catch (cause) {
    message.error(cause.message)
  } finally {
    saving.value = false
  }
}
onMounted(load)
</script>
