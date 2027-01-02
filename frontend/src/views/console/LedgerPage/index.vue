<template>
  <section class="ledger-page">
    <LedgerPageToolbar
      v-if="isOverviewRoute && booksLoaded && books.length"
      :book-id="selectedBookId"
      :book-options="bookOptions"
      :can-manage-books="canManageBooks"
      :period="activePeriod"
      :range="queryRange"
      :period-options="periodOptions"
      :show-period="isOverviewRoute"
      @update:book-id="handleBookChange"
      @update:period="selectPeriod"
      @update:range="handleCustomRangeChange"
      @reload="refreshBooks"
      @action="handleMenuAction"
    />

    <a-result v-if="booksFailed && !booksLoaded && !isMomentsRoute" status="error" title="账本列表加载失败">
      <template #extra><a-button type="primary" @click="refreshBooks()">重新加载</a-button></template>
    </a-result>
    <a-spin v-else-if="!booksLoaded && !isMomentsRoute" />
    <a-empty
      v-else-if="!books.length && !isMomentsRoute"
      class="ledger-books-empty"
      :description="canManageBooks ? '暂无账本，请先新建一个账本' : '暂无账本'"
    >
      <a-button v-if="canManageBooks" type="primary" @click="bookManageOpen = true">新建账本</a-button>
    </a-empty>

    <RouterView
      v-else
      :book-id="contentBookId"
      :book-name="contentBookName"
      :book-options="bookOptions"
      :categories="categories"
      :range="contentRange"
      :period="activePeriod"
      :refresh-key="refreshKey"
      @edit-entry="openEntryModal"
      @delete-entry="confirmDeleteEntry"
      @edit-category="openCategoryModal"
      @open-entry-modal="openEntryModal"
      @reload="reloadAll"
      @update-book-id="handleBookChange"
    />

    <LedgerEntryModal
      v-model:open="entryModalOpen"
      :book-id="selectedBookId"
      :book-options="bookOptions"
      :entry="currentEntry"
      :categories="categories"
      @saved="reloadAll"
    />

    <LedgerCategoryModal
      v-model:open="categoryModalOpen"
      :book-id="selectedBookId"
      :category="currentCategory"
      @saved="reloadCategoriesAndSummary"
    />

    <LedgerImportModal
      v-model:open="importModalOpen"
      :book-id="selectedBookId"
      :book-options="bookOptions"
      @imported="reloadAll"
    />

    <LedgerBookManager
      v-if="canManageBooks"
      v-model:open="bookManageOpen"
      :books="books"
      :refreshing="refreshingBooks"
      @changed="refreshBooks"
      @reordered="books = $event"
    />

    <LedgerCategoryDrawer
      v-model:open="categoryDrawerOpen"
      :categories="categories"
      @edit="openCategoryModal"
    />

    <a-modal
      v-model:open="importRecordsOpen"
      title="导入记录"
      :footer="null"
      width="min(1520px, calc(100vw - 48px))"
      wrap-class-name="ledger-import-records-modal"
      :body-style="{ maxHeight: 'min(72vh, calc(100dvh - 160px))', overflow: 'hidden' }"
      destroy-on-close
    >
      <LedgerImportTable :book-options="bookOptions" :refresh-key="refreshKey" />
    </a-modal>

    <a-modal
      v-model:open="exportModalOpen"
      title="导出图表"
      :width="520"
      :confirm-loading="exporting"
      ok-text="导出"
      cancel-text="取消"
      :body-style="{ maxHeight: '64vh', overflowY: 'auto' }"
      @ok="exportAnalysis"
    >
      <a-form layout="vertical">
        <a-form-item label="导出范围">
          <a-radio-group v-model:value="exportForm.scope">
            <a-radio value="current">当前图表范围</a-radio>
            <a-radio value="custom">自定义时间范围</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item v-if="exportForm.scope === 'custom'" label="时间范围">
          <ResponsiveDateRange
            v-model:value="exportForm.range"
            class="ledger-export-range"
            format="YYYY-MM-DD"
            value-format="YYYY-MM-DD"
          />
        </a-form-item>
        <a-form-item label="导出格式">
          <a-radio-group v-model:value="exportForm.format">
            <a-radio value="json">JSON</a-radio>
            <a-radio value="csv">CSV</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-alert
          type="info"
          show-icon
          message="导出会包含核心指标、趋势数据、分类排行、每日走势和生活洞察。"
        />
      </a-form>
    </a-modal>
  </section>
</template>

<script setup>
import { computed, onActivated, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import ResponsiveDateRange from '@/components/ResponsiveDateRange.vue'
import LedgerBookManager from './LedgerBookManager.vue'
import { getBookOptions } from './ledgerBooks'
import LedgerCategoryDrawer from './LedgerCategoryDrawer.vue'
import LedgerCategoryModal from './LedgerCategoryModal.vue'
import LedgerEntryModal from './LedgerEntryModal.vue'
import LedgerImportModal from './LedgerImportModal.vue'
import LedgerImportTable from './LedgerImportTable.vue'
import LedgerPageToolbar from './LedgerPageToolbar.vue'
import {
  deleteLedgerEntry,
  getLedgerInsights,
  getLedgerSummary,
  listLedgerBooks,
  listLedgerCategories
} from '@/services/ledger'

const loading = ref(false)
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const books = ref([])
const booksLoaded = ref(false)
const booksFailed = ref(false)
const categories = ref([])
const selectedBookId = ref('')
const activePeriod = ref('thisMonth')
const customRange = ref([])
const refreshKey = ref(0)
const entryModalOpen = ref(false)
const categoryModalOpen = ref(false)
const importModalOpen = ref(false)
const importRecordsOpen = ref(false)
const exportModalOpen = ref(false)
const exporting = ref(false)
const categoryDrawerOpen = ref(false)
const bookManageOpen = ref(false)
const refreshingBooks = ref(false)
const currentEntry = ref(null)
const currentCategory = ref(null)
const exportForm = reactive({
  scope: 'current',
  range: [],
  format: 'json'
})

const periodOptions = [
  { label: '本月', value: 'thisMonth', tip: '查看本月账本汇总' },
  { label: '上月', value: 'lastMonth', tip: '查看上月账本汇总' },
  { label: '本季', value: 'thisQuarter', tip: '查看本季度账本汇总' },
  { label: '本年', value: 'thisYear', tip: '查看本年账本汇总' },
  { label: '自定义', value: 'custom', tip: '选择自定义日期区间' },
  { label: '全部', value: 'all', tip: '查看全部账本数据' }
]

const bookOptions = computed(() => getBookOptions(books.value))
const selectedBook = computed(() => books.value.find((book) => book.id === selectedBookId.value))
const selectedBookName = computed(() => selectedBookId.value === 'all'
  ? '全部账本'
  : bookOptions.value.find((item) => item.value === selectedBookId.value)?.label || '')
const isOverviewRoute = computed(() => route.name === 'ConsoleLedgerOverview')
const isMomentsRoute = computed(() => route.name === 'ConsoleLedgerMoments')
const canManageBooks = computed(() => auth.canAccessPath('/console/ledger/entries') || auth.canAccessPath('/console/ledger/daily'))
const contentBookId = computed(() => selectedBookId.value)
const contentBookName = computed(() => selectedBookName.value)
const contentRange = computed(() => isOverviewRoute.value ? queryRange.value : [])

/** 根据快速时间段计算日期范围 */
const queryRange = computed(() => {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

  switch (activePeriod.value) {
    case 'thisMonth':
      return [fmt(new Date(now.getFullYear(), now.getMonth(), 1)), fmt(now)]
    case 'lastMonth':
      return [fmt(new Date(now.getFullYear(), now.getMonth() - 1, 1)), fmt(new Date(now.getFullYear(), now.getMonth(), 0))]
    case 'thisQuarter': {
      const qStart = Math.floor(now.getMonth() / 3) * 3
      return [fmt(new Date(now.getFullYear(), qStart, 1)), fmt(now)]
    }
    case 'thisYear':
      return [fmt(new Date(now.getFullYear(), 0, 1)), fmt(now)]
    case 'custom':
      return customRange.value?.length === 2 ? customRange.value : ['', '']
    case 'all':
      return ['', '']
    default:
      return ['', '']
  }
})

function selectPeriod(value) {
  const previousRange = queryRange.value
  activePeriod.value = value
  if (value === 'custom' && customRange.value.length !== 2) {
    customRange.value = [previousRange[0] || '', previousRange[1] || ''].filter(Boolean)
  }
  reloadAll()
}

function handleBookChange(value) {
  const nextBookId = value || 'all'
  selectedBookId.value = nextBookId
  router.replace({
    query: {
      ...route.query,
      bookId: nextBookId
    }
  })
  reloadAll()
}

function handleCustomRangeChange(value) {
  customRange.value = value?.length === 2 ? value : []
  reloadAll()
}

let booksVersion = 0
async function refreshBooks(saved, created = false) {
  const version = ++booksVersion
  refreshingBooks.value = true
  booksFailed.value = false
  try {
    const result = await listLedgerBooks()
    if (version !== booksVersion) return
    books.value = result
    const requested = created ? saved.id : String(route.query.bookId || '')
    selectedBookId.value = books.value.some((book) => book.id === requested)
      ? requested
      : books.value.length ? 'all' : ''
    if (created) {
      // 首次创建后同步路由范围，刷新页面仍进入刚创建的账本。
      await router.replace({ query: { ...route.query, bookId: saved.id } })
    }
    booksLoaded.value = true
    await reloadAll()
  } catch (error) {
    if (version !== booksVersion) return
    message.error(error.message || '账本列表加载失败，请刷新重试')
    booksFailed.value = true
  } finally {
    if (version === booksVersion) refreshingBooks.value = false
  }
}

let categoryVersion = 0
async function loadCategories() {
  const version = ++categoryVersion
  const categoryBookId = isOverviewRoute.value ? selectedBookId.value : contentBookId.value
  if (isMomentsRoute.value || !categoryBookId) {
    categories.value = []
    return
  }
  const ids = categoryBookId === 'all' ? books.value.map((book) => book.id) : [categoryBookId]
  const lists = await Promise.all(ids.map((bookId) => listLedgerCategories({ bookId })))
  // 快速切换时只接受最后一次查询，避免分类与当前账本不一致。
  if (version === categoryVersion) categories.value = lists.flat()
}

async function reloadCategoriesAndSummary() {
  await loadCategories()
  refreshKey.value += 1
}

async function reloadAll() {
  loading.value = true
  try {
    await loadCategories()
    refreshKey.value += 1
  } catch (error) {
    message.error(error.message || '账本数据加载失败')
  } finally {
    loading.value = false
  }
}

function hasWriteTarget() {
  if (books.value.some((book) => book.status === 'active')) return true
  message.warning('暂无使用中的账本，请先新建或恢复账本')
  if (canManageBooks.value) bookManageOpen.value = true
  return false
}

function openEntryModal(entry = null) {
  if (!entry?.id && !hasWriteTarget()) return
  currentEntry.value = entry
  entryModalOpen.value = true
}

function openCategoryModal(category = null) {
  if (selectedBookId.value === 'all') {
    message.warning('请先选择具体账本后再管理分类')
    return
  }
  currentCategory.value = category
  categoryModalOpen.value = true
}

function handleMenuAction(key) {
  if (['categories', 'newCategory'].includes(key) && selectedBook.value?.status !== 'active') {
    message.warning('请先选择使用中的账本后再管理分类')
    return
  }
  if (key === 'importExcel' && !hasWriteTarget()) return
  if (key === 'categories') categoryDrawerOpen.value = true
  else if (key === 'manageBooks') bookManageOpen.value = true
  else if (key === 'newCategory') openCategoryModal()
  else if (key === 'importRecords') importRecordsOpen.value = true
  else if (key === 'importExcel') importModalOpen.value = true
  else if (key === 'exportAnalysis') {
    exportForm.scope = 'current'
    exportForm.range = [...queryRange.value].filter(Boolean)
    exportModalOpen.value = true
  }
}

function downloadFile(content, fileName, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function toCsvRows(summary, insights) {
  const rows = [
    ['模块', '名称', '值'],
    ['核心指标', '收入', summary.overview?.income || 0],
    ['核心指标', '支出', summary.overview?.expense || 0],
    ['核心指标', '结余', summary.overview?.balance || 0],
    ...((summary.byCategory || []).map((item) => ['支出分类', item.name, item.amount])),
    ...((summary.byIncomeCategory || []).map((item) => ['收入分类', item.name, item.amount])),
    ...((summary.trend || []).map((item) => ['趋势', item.label, `收入:${item.income};支出:${item.expense};结余:${item.balance}`])),
    ...((insights.insights || []).map((item) => ['生活洞察', item.icon, item.text]))
  ]
  return rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
}

async function exportAnalysis() {
  const range = exportForm.scope === 'custom' ? exportForm.range : queryRange.value
  if (exportForm.scope === 'custom' && range?.length !== 2) {
    message.warning('请选择导出时间范围')
    return
  }
  exporting.value = true
  try {
    const [from, to] = range || []
    const params = {
      bookId: selectedBookId.value,
      from: from || undefined,
      to: to || undefined,
      groupBy: from && to && new Date(to) - new Date(from) <= 31 * 86400000 ? 'day' : 'month'
    }
    const [summary, insights] = await Promise.all([
      getLedgerSummary(params),
      getLedgerInsights(params)
    ])
    const stamp = new Date().toISOString().slice(0, 10)
    if (exportForm.format === 'csv') {
      downloadFile(`${String.fromCharCode(0xfeff)}${toCsvRows(summary, insights)}`, `ledger-analysis-${stamp}.csv`, 'text/csv;charset=utf-8')
    } else {
      downloadFile(JSON.stringify({ range: { from: from || '', to: to || '' }, summary, insights }, null, 2), `ledger-analysis-${stamp}.json`, 'application/json;charset=utf-8')
    }
    exportModalOpen.value = false
    message.success('图表数据已导出')
  } catch (error) {
    message.error(error.message || '导出失败')
  } finally {
    exporting.value = false
  }
}

function confirmDeleteEntry(entry) {
  let loading = false
  Modal.confirm({
    title: '删除流水',
    content: `确定删除「${entry.category?.name || entry.categoryNameSnapshot} ${entry.amount}」吗？`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    okButtonProps: { loading },
    async onOk() {
      loading = true
      try {
        await deleteLedgerEntry(entry.id)
        message.success('流水已删除')
        await reloadAll()
      } catch (error) {
        message.error(error.message || '删除失败')
      } finally {
        loading = false
      }
    }
  })
}

// 多标签页可缓存明细和报表，回到页面时同步其它页保存的顺序和归档状态。
onMounted(refreshBooks)
onActivated(() => {
  if (booksLoaded.value) refreshBooks()
})
</script>

<style scoped>
.ledger-page {
  display: grid;
  /* 图表的最小内容宽度不能把同级工具栏推到工作区之外。 */
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
}

.ledger-books-empty {
  margin: 0;
  padding: 48px 16px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
}

/* ── 全局覆盖 ── */
.ledger-page :deep(.ant-table-selection-column) {
  width: 48px !important;
  min-width: 48px !important;
  max-width: 48px !important;
  padding-inline: 12px !important;
  text-align: center;
}

.ledger-page :deep(.ant-table-selection-column .ant-checkbox-wrapper),
.ledger-page :deep(.ant-table-selection-column .ant-checkbox) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ledger-page :deep(.ant-table-sticky-scroll) {
  background: var(--console-surface);
}

.ledger-page :deep(.ant-table-sticky-scroll-bar) {
  background-color: color-mix(in srgb, var(--console-text-secondary, #667085) 38%, transparent);
}

.ledger-export-range {
  width: 100%;
}

@media (max-width: 640px) {
  .ledger-page {
    gap: 10px;
  }

  .ledger-page :deep(.ant-modal) {
    max-width: calc(100vw - 16px);
  }
}
</style>
