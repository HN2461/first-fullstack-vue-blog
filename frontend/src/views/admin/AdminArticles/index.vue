<template>
  <div class="articles-page">
    <BlogTable
      ref="tableRef"
      :api-fn="fetchArticles"
      :columns="columns"
      :params="filterParams"
      :auto-load="true"
      :page-size="10"
      :page-sizes="['10', '20', '50']"
      :show-column-setting="true"
      empty-text="暂无符合条件的文章"
      :height="'100%'"
      :scroll="{ x: 1320 }"
      row-selection
      @selection-change="handleSelectionChange"
    >
      <template #toolbar>
        <BatchActionBar :count="selectedArticleIds.length" @clear="clearSelection">
          <a-button size="small" type="primary" @click="openBatchMetaDrawer">批量设置</a-button>
          <a-button size="small" @click="openBatchTitleModal">批量改标题</a-button>
          <a-button size="small" danger @click="handleBatchDelete">批量删除</a-button>
        </BatchActionBar>
        <a-input-search
          v-model:value="searchKeyword"
          placeholder="搜索文章标题..."
          style="width: 240px"
          allow-clear
          @search="handleSearch"
          @change="handleSearchChange"
        />
        <a-select
          v-model:value="filterStatus"
          placeholder="状态筛选"
          style="width: 120px"
          allow-clear
          show-search
          option-filter-prop="label"
        >
          <a-select-option value="all" label="全部状态">全部状态</a-select-option>
          <a-select-option value="published" label="已发布">已发布</a-select-option>
          <a-select-option value="draft" label="草稿">草稿</a-select-option>
          <a-select-option value="archived" label="已下架">已下架</a-select-option>
        </a-select>
        <a-cascader
          v-model:value="filterCategoryPath"
          :options="categoryTreeOptions"
          :loading="categoryLoading"
          placeholder="分类筛选"
          style="width: 220px"
          allow-clear
          change-on-select
          show-search
        />
        <a-select v-model:value="quality" style="width: 155px" allow-clear show-search option-filter-prop="label"
          placeholder="知识库质量检查" :options="qualityOptions" />
        <a-checkbox v-model:checked="reviewDue">到期需复核</a-checkbox>
        <a-button @click="resetFilters">重置</a-button>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'cover'">
          <div class="article-cover-cell">
            <img
              v-if="record.cover"
              :src="record.cover"
              :alt="record.title"
              class="article-cover-image"
            >
            <div v-else class="article-cover-placeholder">封面</div>
          </div>
        </template>

        <template v-else-if="column.key === 'title'">
          <div class="article-title-cell">
            <button
              type="button"
              class="article-title"
              @click="openArticle(record)"
            >
              {{ record.title }}
            </button>
            <span class="article-summary">{{ record.summary || '暂无摘要，发布时可补充内容概览。' }}</span>
            <div class="article-meta-line">
              <a-tag :bordered="false" color="processing">{{ getStatusLabel(record.status) }}</a-tag>
              <span>{{ record.category?.name || '未分类' }}</span>
              <span>{{ record.audience === 'public' ? '访客公开' : '成员可读' }}</span>
              <span v-if="record.tags?.length">{{ formatTagSummary(record.tags) }}</span>
            </div>
          </div>
        </template>

        <template v-else-if="column.key === 'contentMode'">
          <a-tag :bordered="false" :color="record.contentMode === 'document' ? 'blue' : 'default'">
            {{ record.contentMode === 'document' ? 'Word' : 'Markdown' }}
          </a-tag>
        </template>

        <template v-else-if="column.key === 'publishedAt'">
          <div class="time-cell">
            <span>{{ formatArticleTime(record) }}</span>
            <span class="time-ago" :title="record.status === 'published' ? '发布时间' : '最近更新时间'">
              {{ record.status === 'published' ? '已发布' : '待发布' }}
            </span>
          </div>
        </template>

        <template v-else-if="column.key === 'updatedAt'">
          <div class="time-cell">
            <span>{{ formatDate(record.updatedAt) }}</span>
            <span class="time-ago">最近编辑</span>
          </div>
        </template>

        <template v-else-if="column.key === 'viewCount'">
          <span class="metric-cell">{{ formatMetric(record.viewCount) }}</span>
        </template>

        <template v-else-if="column.key === 'likeCount'">
          <span class="metric-cell">{{ formatMetric(record.likeCount) }}</span>
        </template>

        <template v-else-if="column.key === 'commentCount'">
          <span class="metric-cell">{{ formatMetric(record.commentCount) }}</span>
        </template>

        <template v-else-if="column.key === 'favoriteCount'">
          <span class="metric-cell">{{ formatMetric(record.favoriteCount) }}</span>
        </template>

        <template v-else-if="column.key === 'action'">
          <a-space size="small">
            <a-button type="link" size="small" @click="openArticle(record)">
              {{ record.contentMode === 'document' ? '阅读' : '编辑' }}
            </a-button>
            <a-button v-if="record.contentMode !== 'document'" type="link" size="small" @click="openReader(record)">
              阅读
            </a-button>
            <a-dropdown>
              <a-button type="text" size="small" aria-label="更多文章操作">
                <MoreOutlined />
              </a-button>
              <template #overlay>
                <a-menu @click="({ key }) => handleAction(key, record)">
                  <a-menu-item key="publish" v-if="record.status === 'draft'">
                    <CheckCircleOutlined /> 发布
                  </a-menu-item>
                  <a-menu-item key="archive" v-if="record.status === 'published'">
                    <MinusCircleOutlined /> 下架
                  </a-menu-item>
                  <a-menu-item key="draft" v-if="record.status === 'archived'">
                    <EditOutlined /> 转为草稿
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item key="review">阅读范围与内容复核</a-menu-item>
                  <a-menu-item v-if="record.status === 'published'" key="share">
                    <LinkOutlined /> 生成共享阅读链接
                  </a-menu-item>
                  <a-menu-item key="delete" danger>
                    <DeleteOutlined /> 删除
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </a-space>
        </template>
      </template>
    </BlogTable>
    <ArticleReviewModal :article="reviewArticle" @close="reviewArticle = null" @saved="reviewArticle = null; tableRef?.refresh()" />

    <ArticleBatchMetaDrawer
      v-model:open="batchMetaVisible"
      :selected-count="selectedArticleIds.length"
      :category-options="categoryTreeOptions"
      :cover-media-items="coverMediaItems"
      :cover-media-loading="coverMediaLoading"
      :submitting="batchMetaSubmitting"
      :result="batchMetaResult"
      @submit="handleBatchMetaSubmit"
      @clear-result="clearBatchMetaResult"
      @load-cover-media="loadCoverMedia"
    />

    <ArticleBatchTitleModal
      v-model:open="batchTitleVisible"
      :selected-count="selectedArticleIds.length"
      :loading="batchTitleLoading"
      :submitting="batchTitleSubmitting"
      :rows="batchTitleRows"
      :result="batchTitleResult"
      @submit="handleBatchTitleSubmit"
      @replace-titles="replaceBatchTitles"
      @remove-prefix="removeBatchTitlePrefix"
      @reset-titles="resetBatchTitles"
      @update-title="updateBatchTitle"
    />
  </div>
</template>

<script setup>
import ArticleReviewModal from './ArticleReviewModal.vue'
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  CheckCircleOutlined,
  MoreOutlined,
  MinusCircleOutlined,
  EditOutlined,
  DeleteOutlined,
  LinkOutlined
} from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import BatchActionBar from '@/components/BatchActionBar.vue'
import ArticleBatchMetaDrawer from './ArticleBatchMetaDrawer.vue'
import ArticleBatchTitleModal from './ArticleBatchTitleModal.vue'
import {
  listAdminArticles,
  listArticleCategoryOptions
} from '@/services/admin'
import { useAdminActions } from '@/composables/useAdminUi'
import { useAdminArticleActions } from './useAdminArticleActions'
import { useArticleBatchMeta } from './useArticleBatchMeta'
import { useArticleBatchTitles } from './useArticleBatchTitles'
import {
  buildCategoryOptions,
  formatArticleTime,
  formatDate,
  formatMetric,
  formatTagSummary,
  getStatusLabel
} from './articleListUtils'
import './styles.css'

const tableRef = ref(null)
const router = useRouter()
const categories = ref([])
const searchKeyword = ref('')
const debouncedKeyword = ref('')
const filterStatus = ref('all')
const filterCategoryPath = ref([])
const reviewArticle = ref(null)
const quality = ref()
const qualityOptions = Object.entries({
  stale: '一年未更新', summary: '缺少摘要', category: '缺少分类', duplicate: '重复标题',
  revision: '待发布修订', draft: '草稿超过 30 天', links: '站内链接待核对', resources: '文件引用待核对'
}).map(([value, label]) => ({ value, label }))
const reviewDue = ref(false)
const categoryLoading = ref(false)
const selectedArticleIds = ref([])
const { runAction, confirmAction } = useAdminActions()
const {
  handleAction: handleArticleAction,
  handleBatchDelete,
  openReader
} = useAdminArticleActions({
  selectedArticleIds,
  tableRef,
  router,
  clearSelection,
  runAction,
  confirmAction
})
const {
  batchMetaResult,
  batchMetaSubmitting,
  batchMetaVisible,
  clearBatchMetaResult,
  coverMediaItems,
  coverMediaLoading,
  handleBatchMetaSubmit,
  loadCoverMedia,
  openBatchMetaDrawer
} = useArticleBatchMeta({
  selectedArticleIds,
  tableRef,
  runAction
})
const {
  batchTitleLoading,
  batchTitleResult,
  batchTitleRows,
  batchTitleSubmitting,
  batchTitleVisible,
  handleBatchTitleSubmit,
  openBatchTitleModal,
  removeBatchTitlePrefix,
  replaceBatchTitles,
  resetBatchTitles,
  updateBatchTitle
} = useArticleBatchTitles({
  selectedArticleIds,
  tableRef,
  runAction
})

// 筛选参数：变化时 BlogTable 自动重新加载
const filterParams = computed(() => ({
  quality: quality.value,
  reviewDue: reviewDue.value || undefined,
  status: filterStatus.value === 'all' ? undefined : filterStatus.value,
  category: selectedCategoryId.value,
  keyword: debouncedKeyword.value || undefined
}))
const selectedCategoryId = computed(() => {
  const path = Array.isArray(filterCategoryPath.value) ? filterCategoryPath.value : []
  return path.length ? path[path.length - 1] : undefined
})
const categoryTreeOptions = computed(() => buildCategoryOptions(categories.value))

const columns = [
  {
    title: '封面',
    key: 'cover',
    width: 100
  },
  {
    title: '标题',
    key: 'title',
    dataIndex: 'title',
    width: 320,
    ellipsis: true
  },
  {
    title: '类型',
    key: 'contentMode',
    width: 100,
    align: 'center'
  },
  {
    title: '发布时间',
    key: 'publishedAt',
    width: 156
  },
  {
    title: '最近编辑',
    key: 'updatedAt',
    width: 156
  },
  {
    title: '阅读量',
    key: 'viewCount',
    width: 80,
    align: 'center'
  },
  {
    title: '点赞数',
    key: 'likeCount',
    width: 80,
    align: 'center'
  },
  {
    title: '评论数',
    key: 'commentCount',
    width: 80,
    align: 'center'
  },
  {
    title: '收藏数',
    key: 'favoriteCount',
    width: 80,
    align: 'center'
  },
  {
    title: '操作',
    key: 'action',
    width: 140,
    fixed: 'right'
  }
]

async function fetchArticles(params) {
  const result = await listAdminArticles(params)
  return { items: result.items || [], total: result.total || 0 }
}

function openArticle(record) {
  if (record.contentMode === 'document') {
    openReader(record)
    return
  }
  router.push(`/console/manage/articles/${record.id}`)
}

function handleAction(key, record) {
  if (key === 'review') {
    reviewArticle.value = record
    return
  }
  if (key === 'share') {
    router.push({ path: '/console/manage/article-shares', query: { articleId: record.id } })
    return
  }
  handleArticleAction(key, record)
}

async function loadCategories() {
  categoryLoading.value = true
  try {
    categories.value = await listArticleCategoryOptions()
  } catch (error) {
    console.error('分类加载失败:', error)
  } finally {
    categoryLoading.value = false
  }
}

// 搜索防抖：输入时延迟 300ms 再触发实际请求
let searchTimer = null
function handleSearch() {
  // 点击搜索按钮时立即执行
  clearTimeout(searchTimer)
  debouncedKeyword.value = searchKeyword.value.trim()
}
function handleSearchChange() {
  // 输入变化时防抖 300ms，filterParams 变化会触发 BlogTable 自动重载
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedKeyword.value = searchKeyword.value.trim()
  }, 300)
}

function resetFilters() {
  clearTimeout(searchTimer)
  searchKeyword.value = ''
  debouncedKeyword.value = ''
  filterStatus.value = 'all'
  quality.value = undefined
  reviewDue.value = false
  filterCategoryPath.value = []
  clearSelection()
}

function handleSelectionChange(keys) {
  selectedArticleIds.value = keys || []
}

function clearSelection() {
  selectedArticleIds.value = []
  tableRef.value?.clearSelection?.()
}

// 初始化
onMounted(() => {
  loadCategories()
})
</script>
