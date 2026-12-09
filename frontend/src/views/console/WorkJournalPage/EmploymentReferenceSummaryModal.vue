<template>
  <a-modal
    :open="open"
    :title="`背调信息 · ${employment?.company || ''}`"
    :width="720"
    :body-style="{ maxHeight: '68vh', overflowY: 'auto' }"
    wrap-class-name="work-journal-dialog"
    @cancel="emit('update:open', false)"
  >
    <a-spin :spinning="loading">
      <div class="employment-reference-summary">
        <p>已按公司、岗位、任职时间、工作内容和联系人整理。默认排除薪资与账号密码，请检查内容后复制到背调表单。</p>
        <a-alert v-if="loadFailed" type="error" show-icon message="联系人加载未完成，暂时不能复制，以免遗漏背调信息。请关闭窗口后重试。" />
        <a-checkbox v-model:checked="includeSalary" @change="buildSummary">包含薪资信息</a-checkbox>
        <a-textarea
          :value="summary"
          readonly
          :auto-size="{ minRows: 12, maxRows: 18 }"
          class="employment-reference-summary__content"
        />
      </div>
    </a-spin>
    <template #footer>
      <a-button @click="emit('update:open', false)">关闭</a-button>
      <a-button type="primary" :loading="loading" :disabled="!summary || loadFailed" @click="copySummary">
        <template #icon><Copy :size="14" /></template>
        复制背调信息
      </a-button>
    </template>
  </a-modal>
</template>

<script setup>
import { ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { Copy } from '@lucide/vue'
import { listWorkMaterials } from '@/services/workJournal'

const props = defineProps({
  open: { type: Boolean, default: false },
  employment: { type: Object, default: null }
})
const emit = defineEmits(['update:open'])
const loading = ref(false)
const includeSalary = ref(false)
const contacts = ref([])
const summary = ref('')
const loadFailed = ref(false)
let loadId = 0

function buildSummary() {
  const employment = props.employment
  if (!employment) {
    summary.value = ''
    return
  }

  const lines = [
    `公司名称：${employment.company || '未填写'}`,
    `岗位名称：${employment.position || '未填写'}`
  ]
  if (employment.department) lines.push(`所属部门：${employment.department}`)
  lines.push(`任职时间：${employment.startedOn || '未填写'} 至 ${employment.endedOn || '至今'}`)
  if (employment.companyAddress) lines.push(`公司地址：${employment.companyAddress}`)
  if (includeSalary.value) {
    const salary = [
      employment.probationSalary && `试用期 ${employment.probationSalary}`,
      employment.regularSalary && `转正后 ${employment.regularSalary}`,
      employment.salaryUnit
    ].filter(Boolean)
    if (salary.length) lines.push(`薪资信息：${salary.join(' · ')}`)
  }
  if (employment.workContent) lines.push('', '主要工作内容：', employment.workContent)

  const legacyContact = [
    employment.departureContactName && `姓名：${employment.departureContactName}`,
    employment.departureContactPhone && `电话：${employment.departureContactPhone}`,
    employment.departureContactEmail && `邮箱：${employment.departureContactEmail}`
  ].filter(Boolean)
  if (contacts.value.length || legacyContact.length) {
    lines.push('', '背调联系人：')
    if (legacyContact.length) lines.push(`历史联系人 · ${legacyContact.join(' · ')}`)
    contacts.value.forEach((contact, index) => {
      const identity = [contact.contactRole, contact.contactName].filter(Boolean).join(' · ') || contact.title || '联系人'
      lines.push(`${index + 1}. ${identity}${contact.isPinned ? '（已置顶）' : ''}`)
      if (contact.contactPhone) lines.push(`   电话：${contact.contactPhone}`)
      if (contact.contactEmail) lines.push(`   邮箱：${contact.contactEmail}`)
      if (contact.content) lines.push(`   说明：${contact.content}`)
      if (contact.note) lines.push(`   备注：${contact.note}`)
    })
  } else {
    lines.push('', '背调联系人：暂无已登记联系人')
  }

  summary.value = lines.join('\n')
}

async function loadContacts() {
  const employmentId = props.employment?.id
  const currentLoadId = ++loadId
  includeSalary.value = false
  contacts.value = []
  loadFailed.value = false
  buildSummary()
  if (!employmentId) return

  loading.value = true
  try {
    const pageSize = 100
    let page = 1
    let total = 0
    do {
      const result = await listWorkMaterials(employmentId, { type: 'contact', page, pageSize })
      if (currentLoadId !== loadId) return
      contacts.value.push(...(result.items || []))
      total = result.total || 0
      page += 1
    } while (contacts.value.length < total)
    buildSummary()
  } catch (error) {
    if (currentLoadId !== loadId) return
    loadFailed.value = true
    message.error(error.message || '加载背调联系人失败')
  } finally {
    if (currentLoadId === loadId) loading.value = false
  }
}

async function copySummary() {
  if (!summary.value || !navigator.clipboard) {
    message.warning('当前环境无法访问剪贴板')
    return
  }
  try {
    await navigator.clipboard.writeText(summary.value)
    message.success('背调信息已复制，可以粘贴到表单中')
  } catch {
    message.error('复制失败，请检查浏览器剪贴板权限')
  }
}

watch(() => [props.open, props.employment?.id], ([visible]) => {
  if (visible) loadContacts()
  else {
    loadId += 1
    loading.value = false
  }
})
</script>

<style scoped>
.employment-reference-summary {
  display: grid;
  gap: 12px;
}

.employment-reference-summary > p {
  margin: 0;
  color: var(--console-text-secondary, #606266);
  line-height: 1.6;
}

.employment-reference-summary :deep(.ant-alert) {
  margin: 0;
}

.employment-reference-summary__content {
  font-family: var(--font-family, inherit);
  white-space: pre-wrap;
}
</style>
