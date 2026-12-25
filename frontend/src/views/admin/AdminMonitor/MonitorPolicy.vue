<template>
  <a-button v-if="auth.isSuperAdmin" :disabled="!policy || policy.unavailable" @click="edit">告警阈值</a-button>
  <a-modal v-model:open="open" title="告警阈值" :width="580" :body-style="{ maxHeight: '60vh', overflowY: 'auto' }"
           :mask-closable="false" :closable="!saving" :keyboard="!saving" :confirm-loading="saving"
           :cancel-button-props="{ disabled: saving }" @ok="save">
    <a-form v-if="draft" layout="vertical" :inert="saving">
      <a-row :gutter="16">
        <a-col v-for="field in fields" :key="field.key" :xs="24" :sm="field.unit === '%' ? 8 : 12">
          <a-form-item :label="field.label">
            <a-input-number v-model:value="draft.thresholds[field.key]" :aria-label="field.label"
                            :min="field.min" :max="field.max" :precision="0" :addon-after="field.unit" style="width: 100%" />
          </a-form-item>
        </a-col>
      </a-row>
      <p>达到阈值时告警。请求次数统计最近 5 分钟，保存后按新阈值重新计算。</p>
      <a-button type="link" @click="draft.thresholds = { ...policy.defaults }">恢复默认值</a-button>
    </a-form>
  </a-modal>
</template>

<script setup>
import { ref } from 'vue'
import { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { updateAdminMonitorPolicy } from '@/services/admin'

const props = defineProps({ policy: Object })
const emit = defineEmits(['refresh'])
const auth = useAuthStore()
const open = ref(false)
const saving = ref(false)
const draft = ref(null)
const fields = [
  ['cpu', 'CPU 使用率', '%', 1, 100],
  ['memory', '内存使用率', '%', 1, 100],
  ['disk', '磁盘使用率', '%', 1, 100],
  ['databaseMs', '数据库响应时间', 'ms', 50, 60000],
  ['slowRequestMs', '慢请求耗时', 'ms', 50, 60000],
  ['errors', '服务端错误（5xx）', '次', 1, 10000],
  ['slowRequests', '慢请求数量', '次', 1, 10000]
].map(([key, label, unit, min, max]) => ({ key, label, unit, min, max }))

function edit() {
  // 定时刷新期间保留打开时版本，避免用旧表单覆盖其他窗口的新策略。
  draft.value = { thresholds: { ...props.policy.thresholds }, revision: props.policy.revision }
  open.value = true
}
async function save() {
  if (saving.value) return
  if (fields.some(({ key }) => !Number.isInteger(draft.value.thresholds[key]))) return message.warning('请补全告警阈值')
  saving.value = true
  try {
    await updateAdminMonitorPolicy(draft.value)
    open.value = false
    message.success('告警阈值已保存')
    emit('refresh')
  } catch (error) {
    message.error(error.message || '保存失败')
    if (error.code === 'MONITOR_POLICY_CONFLICT') emit('refresh')
  } finally {
    saving.value = false
  }
}
</script>
