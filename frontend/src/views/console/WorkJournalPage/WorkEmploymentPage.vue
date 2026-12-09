<template>
  <section class="work-employment-page">
    <BlogTable
      ref="tableRef"
      :api-fn="loadRows"
      :columns="columns"
      :height="'100%'"
      :page-size="20"
      :show-column-setting="true"
      :scroll="{ x: 1840 }"
    >
      <template #emptyText>
        <WorkJournalEmptyState
          v-if="keyword.trim()"
          title="没有匹配的工作经历"
          description="检查公司、部门或岗位关键词，也可以清除搜索后查看全部经历。"
        />
        <WorkJournalEmptyState
          v-else
          title="还没有工作经历"
          description="登记公司、岗位和任职时间后，即可将日报与汇总关联到对应经历。"
        />
      </template>
      <template #toolbar>
        <span class="work-employment-page__title">工作经历</span>
        <WorkJournalHelpButton :title="'工作经历'" :intro="'工作经历用于区分不同公司和岗位下的日报及周期汇总。'" :sections="helpSections" />
        <a-input-search v-model:value="keyword" placeholder="搜索公司、岗位、联系人、电话或资料" allow-clear @change="handleKeywordChange" @search="reload" />
        <a-button v-if="keyword.trim()" @click="clearSearch">清空关键词</a-button>
        <a-button type="primary" @click="openCreate">
          <template #icon><Plus :size="15" /></template>
          新增工作经历
        </a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'company'">
          <div class="work-employment-page__identity"><strong>{{ record.company }}</strong><span>{{ record.department || '未填写部门' }}</span></div>
        </template>
        <template v-else-if="column.key === 'period'">{{ record.startedOn }} 至 {{ record.endedOn || '至今' }}<span class="work-employment-page__duration">{{ employmentDays(record) }} 天</span></template>
        <template v-else-if="column.key === 'salary'">{{ salarySummary(record) }}</template>
        <template v-else-if="column.key === 'schedule'">{{ scheduleSummary(record) }}</template>
        <template v-else-if="column.key === 'attendance'">
          <a-tag :color="attendanceConfigured(record) ? 'green' : 'default'" :bordered="false">
            {{ attendanceConfigured(record) ? '已配置' : '未配置' }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'address'">{{ record.companyAddress || '—' }}</template>
        <template v-else-if="column.key === 'materials'">
          <div class="work-employment-page__material-links">
            <a-button type="link" size="small" class="work-employment-page__materials" @click="openMaterials(record)">
              <FolderOpen :size="14" />
              {{ record.materialCount || 0 }} 条资料
            </a-button>
            <a-button v-if="record.contactCount" type="link" size="small" class="work-employment-page__materials" @click="openMaterials(record, { type: 'contact' })">
              {{ record.contactCount }} 位联系人
            </a-button>
            <a-button v-if="record.searchMatchCount" type="link" size="small" class="work-employment-page__materials" @click="openMatchedMaterial(record)">
              {{ record.searchMatchCount }} 条匹配资料
            </a-button>
          </div>
        </template>
        <template v-else-if="column.key === 'note'">{{ record.note || '—' }}</template>
        <template v-else-if="column.key === 'action'">
          <a-space size="small">
            <a-tooltip title="查看工作经历">
              <a-button type="text" size="small" aria-label="查看工作经历" @click="openDetail(record)"><template #icon><Eye :size="15" /></template></a-button>
            </a-tooltip>
            <a-tooltip title="整理并复制背调信息">
              <a-button type="text" size="small" :aria-label="`整理 ${record.company} 背调信息`" @click="openReferenceSummary(record)"><template #icon><ClipboardList :size="15" /></template></a-button>
            </a-tooltip>
            <a-tooltip title="管理补充资料">
              <a-button type="text" size="small" :aria-label="`管理 ${record.company} 补充资料`" @click="openMaterials(record)"><template #icon><FolderOpen :size="15" /></template></a-button>
            </a-tooltip>
            <a-tooltip title="编辑工作经历">
              <a-button type="text" size="small" aria-label="编辑工作经历" @click="openEdit(record)"><template #icon><PencilLine :size="15" /></template></a-button>
            </a-tooltip>
            <a-popconfirm
              title="删除这段工作经历？"
              description="关联日报、周报、月报、图片凭证和补充资料都会一并永久删除。"
              ok-text="删除经历"
              cancel-text="取消"
              @confirm="remove(record)"
            >
              <a-button type="text" size="small" danger :aria-label="`删除 ${record.company} 工作经历`" :loading="deletingId === record.id"><template #icon><Trash2 :size="15" /></template></a-button>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </BlogTable>

    <EmploymentManagerModal
      v-model:open="editorOpen"
      :employments="employments"
      :initial-employment="editingEmployment"
      :show-list="false"
      @saved="handleSaved"
    />
    <a-modal
      :open="Boolean(detailEmployment)"
      :title="detailEmployment?.company || '工作经历详情'"
      :width="760"
      :footer="null"
      :body-style="{ maxHeight: '72vh', overflow: 'hidden' }"
      wrap-class-name="work-journal-dialog"
      @cancel="detailEmployment = null"
    >
      <dl v-if="detailEmployment" class="work-employment-page__detail">
        <div><dt>岗位</dt><dd>{{ detailEmployment.position }}</dd></div>
        <div><dt>部门</dt><dd>{{ detailEmployment.department || '未填写' }}</dd></div>
        <div><dt>任职时间</dt><dd>{{ detailEmployment.startedOn }} 至 {{ detailEmployment.endedOn || '至今' }}（{{ employmentDays(detailEmployment) }} 天）</dd></div>
        <div><dt>试用期工资</dt><dd>{{ detailEmployment.probationSalary || '未填写' }}</dd></div>
        <div><dt>转正后工资</dt><dd>{{ detailEmployment.regularSalary || '未填写' }}</dd></div>
        <div><dt>薪资周期</dt><dd>{{ detailEmployment.salaryUnit || '未填写' }}</dd></div>
        <div><dt>休息制度</dt><dd>{{ detailEmployment.workSchedule || '未填写' }}</dd></div>
        <div><dt>上班时间</dt><dd>{{ workTimeSummary(detailEmployment) }}</dd></div>
        <div><dt>考勤规则</dt><dd>{{ attendanceRuleSummary(detailEmployment) }}</dd></div>
        <div v-if="detailEmployment.departureContactName || detailEmployment.departureContactPhone || detailEmployment.departureContactEmail" class="work-employment-page__detail-full"><dt>历史联系人</dt><dd>{{ [detailEmployment.departureContactName, detailEmployment.departureContactPhone, detailEmployment.departureContactEmail].filter(Boolean).join(' · ') }}</dd></div>
        <div class="work-employment-page__detail-full"><dt>具体工作内容</dt><dd>{{ detailEmployment.workContent || '未填写' }}</dd></div>
        <div class="work-employment-page__detail-full"><dt>公司地址</dt><dd>{{ detailEmployment.companyAddress || '未填写' }}</dd></div>
        <div class="work-employment-page__detail-note"><dt>备注</dt><dd>{{ detailEmployment.note || '暂无备注' }}</dd></div>
        <div class="work-employment-page__detail-full"><dt>背调联系人</dt><dd><a-button size="small" @click="openMaterials(detailEmployment, { type: 'contact' })"><template #icon><FolderOpen :size="14" /></template>查看联系人（{{ detailEmployment.contactCount || 0 }}）</a-button></dd></div>
        <div class="work-employment-page__detail-full"><dt>补充资料</dt><dd><a-space><a-button size="small" @click="openMaterials(detailEmployment)"><template #icon><FolderOpen :size="14" /></template>管理补充资料（{{ detailEmployment.materialCount || 0 }}）</a-button><a-button size="small" type="primary" @click="openReferenceSummary(detailEmployment)"><template #icon><ClipboardList :size="14" /></template>整理背调信息</a-button></a-space></dd></div>
      </dl>
    </a-modal>
    <WorkMaterialDrawer
      v-model:open="materialDrawerOpen"
      :employment="activeEmployment"
      :initial-type="materialDrawerType"
      :initial-material-id="initialMaterialId"
      @changed="handleMaterialsChanged"
    />
    <EmploymentReferenceSummaryModal v-model:open="referenceSummaryOpen" :employment="summaryEmployment" />
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { ClipboardList, Eye, FolderOpen, PencilLine, Plus, Trash2 } from '@lucide/vue'
import { useRoute } from 'vue-router'
import BlogTable from '@/components/BlogTable.vue'
import { deleteEmployment, listEmployments, searchWorkMaterials } from '@/services/workJournal'
import WorkJournalEmptyState from './WorkJournalEmptyState.vue'
import EmploymentManagerModal from './EmploymentManagerModal.vue'
import WorkJournalHelpButton from './WorkJournalHelpButton.vue'
import WorkMaterialDrawer from './WorkMaterialDrawer.vue'
import EmploymentReferenceSummaryModal from './EmploymentReferenceSummaryModal.vue'

const tableRef = ref(null)
const route = useRoute()
const keyword = ref('')
const employments = ref([])
const editorOpen = ref(false)
const editingEmployment = ref(null)
const deletingId = ref('')
const detailEmployment = ref(null)
const materialDrawerOpen = ref(false)
const activeEmployment = ref(null)
const materialDrawerType = ref('')
const initialMaterialId = ref('')
const referenceSummaryOpen = ref(false)
const summaryEmployment = ref(null)
const helpSections = [
  { heading: '关联范围', items: ['每段经历代表一家公司的一个任职阶段，日报和周报/月报都会关联到对应经历。', '公司、岗位和工作条件可以编辑；修正经历信息不会改写日报内容。'] },
  { heading: '搜索和背调', items: ['搜索支持跨工作经历查找公司、岗位、联系人姓名、电话、邮箱、账号名称及补充资料内容；命中后可以直接打开对应资料。', '“整理背调信息”会汇总任职事实和联系人，预览后可复制到表单。薪资默认不包含，账号密码不会进入汇总。'] },
  { heading: '补充资料', items: ['补充资料用于保存官网、账号凭证、联系人和交接说明。联系人支持职位或关系、姓名、电话和邮箱，可复制单条或全部联系人信息。', '历史单联系人会保留展示，可在资料抽屉迁入联系人列表；迁入后通过列表统一管理。密码默认隐藏，只有明确点击查看才会读取。'] },
  { heading: '删除影响', items: ['删除经历会永久删除该经历下的日报、历史版本、周期汇总、图片资源文件及补充资料，无法恢复。', '删除前请先通过日报、汇总和补充资料查看关联记录，确认确实需要整组清理。'] }
]
const columns = [
  { title: '公司', key: 'company', dataIndex: 'company', width: 250 },
  { title: '岗位', key: 'position', dataIndex: 'position', width: 190 },
  { title: '任职时间', key: 'period', width: 230 },
  { title: '薪资', key: 'salary', width: 170 },
  { title: '工作制度', key: 'schedule', width: 150 },
  { title: '考勤规则', key: 'attendance', width: 140 },
  { title: '公司地址', key: 'address', dataIndex: 'companyAddress', width: 220, ellipsis: true },
  { title: '补充资料', key: 'materials', width: 160 },
  { title: '备注', key: 'note', dataIndex: 'note', ellipsis: true },
  { title: '操作', key: 'action', width: 184, fixed: 'right' }
]

async function loadRows(params = {}) {
  const items = await listEmployments()
  employments.value = items
  const normalizedKeyword = keyword.value.trim().toLowerCase()
  let materialMatches = new Map()
  if (normalizedKeyword) {
    const result = await searchWorkMaterials({ keyword: keyword.value.trim() })
    materialMatches = (result.employmentMatches || []).reduce((matches, match) => {
      const employmentId = match.employment?.id
      if (!employmentId) return matches
      matches.set(employmentId, match)
      return matches
    }, new Map())
  }
  const filtered = items
    .filter((item) => {
      if (!normalizedKeyword) return true
      const employmentMatches = [item.company, item.department, item.position, item.companyAddress, item.workContent, item.note]
        .some((value) => value?.toLowerCase().includes(normalizedKeyword))
      return employmentMatches || materialMatches.has(item.id)
    })
    .map((item) => ({
      ...item,
      searchMatchCount: materialMatches.get(item.id)?.matchedCount || 0,
      searchMatch: materialMatches.get(item.id)?.material || null
    }))
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.max(1, Number(params.pageSize) || 20)
  return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length }
}

function salarySummary(item) {
  const parts = [item.probationSalary && `试用 ${item.probationSalary}`, item.regularSalary && `转正 ${item.regularSalary}`].filter(Boolean)
  if (item.salaryUnit) parts.push(item.salaryUnit)
  return parts.join(' · ') || '—'
}

function scheduleSummary(item) {
  const schedule = item.workSchedule || ''
  const time = workTimeSummary(item)
  return [schedule, time !== '未填写' && time].filter(Boolean).join(' · ') || '—'
}

function workTimeSummary(item) {
  if (!item.workStartTime && !item.workEndTime) return '未填写'
  return `${item.workStartTime || '--:--'} 至 ${item.workEndTime || '--:--'}`
}

function attendanceRuleSummary(item) {
  const rule = item?.attendanceRule
  const hasConfiguredSegment = Boolean(
    (rule?.morningStartTime && rule?.morningEndTime) ||
    (rule?.afternoonStartTime && rule?.afternoonEndTime) ||
    (item?.workStartTime && item?.workEndTime)
  )
  if (!hasConfiguredSegment) return '未完整配置'
  const target = Number(rule.weeklyOvertimeTargetMinutes || 0) / 60
  const targetLabel = Number.isInteger(target) ? `${target} 小时` : `${target.toFixed(1)} 小时`
  return `${rule.morningStartTime}-${rule.morningEndTime || '--:--'}、${rule.afternoonStartTime || '--:--'}-${rule.afternoonEndTime} · 每周加班 ${targetLabel}`
}

function attendanceConfigured(item) {
  const rule = item?.attendanceRule || {}
  return Boolean(
    (rule.morningStartTime && rule.morningEndTime) ||
    (rule.afternoonStartTime && rule.afternoonEndTime)
  )
}

function employmentDays(item) {
  if (!item?.startedOn) return 0
  const endDate = item.endedOn || todayDate()
  const start = Date.parse(`${item.startedOn}T00:00:00Z`)
  const end = Date.parse(`${endDate}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0
  return Math.floor((end - start) / 86400000) + 1
}

function todayDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function reload() {
  return tableRef.value?.reload()
}

function clearSearch() {
  keyword.value = ''
  return reload()
}

function handleKeywordChange() {
  if (!keyword.value.trim()) return reload()
}

function openCreate() {
  editingEmployment.value = null
  editorOpen.value = true
}

function openEdit(record) {
  editingEmployment.value = record
  editorOpen.value = true
}

function openDetail(record) {
  detailEmployment.value = record
}

function openMaterials(record, options = {}) {
  activeEmployment.value = record
  materialDrawerType.value = options.type || ''
  initialMaterialId.value = options.materialId || ''
  materialDrawerOpen.value = true
}

function openMatchedMaterial(record) {
  const material = record.searchMatch
  openMaterials(record, { materialId: material?.id, type: material?.type })
}

function openReferenceSummary(record) {
  summaryEmployment.value = record
  referenceSummaryOpen.value = true
}

async function handleSaved() {
  await reload()
}

async function handleMaterialsChanged() {
  await reload()
  if (activeEmployment.value) {
    const refreshed = employments.value.find((item) => item.id === activeEmployment.value.id)
    if (refreshed) activeEmployment.value = refreshed
    if (detailEmployment.value?.id === activeEmployment.value?.id) detailEmployment.value = refreshed || detailEmployment.value
  }
}

async function remove(record) {
  deletingId.value = record.id
  try {
    await deleteEmployment(record.id)
    message.success('工作经历及其关联记录、图片凭证和补充资料已删除')
    await reload()
  } catch (error) {
    message.error(error.message || '删除工作经历失败')
  } finally {
    deletingId.value = ''
  }
}

onMounted(async () => {
  await reload()
  const routeEmploymentId = typeof route.query.employmentId === 'string' ? route.query.employmentId : ''
  const target = routeEmploymentId ? employments.value.find((item) => item.id === routeEmploymentId) : null
  if (target) openEdit(target)
})
</script>

<style scoped>
.work-employment-page {
  height: var(--console-page-available-height, calc(100vh - 190px));
  min-height: 0;
  overflow: hidden;
}

.work-employment-page :deep(.ant-input-search) {
  width: 250px;
  flex: 0 0 250px;
}

.work-employment-page :deep(.blog-table__toolbar-left) {
  gap: 8px;
}

.work-employment-page__title {
  flex: 0 0 auto;
  color: var(--console-text, #303133);
  font-weight: 600;
}

.work-employment-page__detail {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 20px;
  max-height: calc(64vh - 36px);
  overflow-y: auto;
  margin: 0;
  padding: 0 4px 0 0;
}

.work-employment-page__detail > div {
  padding: 12px 0;
  border-bottom: 1px solid var(--console-border, #ebeef5);
}

.work-employment-page__detail dt {
  margin-bottom: 5px;
  color: var(--console-text-secondary, #606266);
  font-size: 12px;
}

.work-employment-page__detail dd {
  margin: 0;
  color: var(--console-text, #303133);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.work-employment-page__detail-note {
  grid-column: 1 / -1;
}

.work-employment-page__detail-full {
  grid-column: 1 / -1;
}

.work-employment-page__identity {
  display: grid;
  gap: 4px;
}

.work-employment-page__identity span {
  color: var(--console-text-secondary, #606266);
  font-size: 12px;
}

.work-employment-page__duration {
  display: block;
  color: var(--console-text-secondary, #606266);
  font-size: 12px;
}

.work-employment-page__materials {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-inline: 0;
}

.work-employment-page__material-links {
  display: grid;
  justify-items: start;
  gap: 2px;
}

@media (max-width: 900px) {
  .work-employment-page {
    height: auto;
    overflow: visible;
  }

  .work-employment-page :deep(.ant-input-search) {
    width: min(100%, 280px);
    flex-basis: min(100%, 280px);
  }

  .work-employment-page__detail {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
