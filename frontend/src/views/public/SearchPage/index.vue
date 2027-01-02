<template>
  <section ref="listRef" class="enterprise-page csdn-search">
    <div ref="searchInputWrapperRef" class="csdn-search__command">
      <a-input
        ref="searchInputRef"
        v-model:value.trim="query"
        size="large"
        placeholder="搜索文章标题、摘要、正文"
        aria-label="搜索文章标题、摘要、正文"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="showDropdown && dropdownItems.length > 0"
        :aria-controls="showDropdown ? 'article-search-suggestions' : undefined"
        :aria-activedescendant="activeDropdownIndex >= 0 ? 'article-search-option-' + activeDropdownIndex : undefined"
        allow-clear
        @focus="handleInputFocus"
        @input="onInputChange"
        @keydown="handleSearchKeydown"
      >
        <template #prefix>
          <SearchOutlined />
        </template>
        <template #suffix>
          <a-button type="link" class="csdn-search__submit" @click="submitSearch">搜索</a-button>
        </template>
      </a-input>

      <div v-if="showDropdown && dropdownItems.length > 0" class="csdn-search__dropdown">
        <div class="csdn-search__dropdown-head">
          <strong>{{ query ? '搜索建议' : '最近搜索' }}</strong>
          <a-button v-if="!query && searchHistory.length > 0" type="link" size="small" danger @click="clearHistory">清空</a-button>
        </div>

        <div id="article-search-suggestions" role="listbox" :aria-label="query ? '搜索建议' : '最近搜索'">
          <button
            v-for="(item, index) in dropdownItems"
            :id="'article-search-option-' + index"
            :key="item.slug || item.title || item"
            type="button"
            role="option"
            tabindex="-1"
            :class="['csdn-search__dropdown-item', { 'is-active': index === activeDropdownIndex }]"
            :aria-selected="index === activeDropdownIndex"
            @mousedown.prevent
            @click.prevent.stop="applyDropdownItem(item)"
          >
            <SearchOutlined />
            <span>{{ typeof item === 'string' ? item : item.title }}</span>
            <small v-if="typeof item !== 'string' && item.category">{{ item.category.name }}</small>
          </button>
        </div>
      </div>
    </div>

    <div v-if="searched && !loading && !errorMessage" class="csdn-search__resultbar">
      <a-select :value="matchMode" size="small" aria-label="关键词匹配" show-search option-filter-prop="label"
                :options="matchOptions" style="width: 136px" @change="replaceQuery({ mode: $event })" />
      <a-select :value="sortBy" size="small" aria-label="结果排序" show-search option-filter-prop="label"
                :options="sortOptions" style="width: 132px" @change="replaceQuery({ sort: $event })" />
      <span role="status">共 {{ total }} 条结果</span>
      <span v-if="tookMs > 0">{{ tookMs }}ms</span>
      <a-button v-if="activeCategory" type="link" size="small" @click="toggleCategory('')">清除分类</a-button>
      <a-button v-if="activeTag" type="link" size="small" @click="toggleTag('')">清除标签</a-button>
    </div>

    <div v-if="searched && !loading && !errorMessage && (facets.categories.length || facets.tags.length)" class="csdn-search__facet-strip">
      <div v-if="facets.categories.length" class="csdn-search__facet-row">
        <strong>分类</strong>
        <button
          type="button"
          :class="['csdn-search__facet-chip', { 'is-active': !activeCategory }]"
          @click="toggleCategory('')"
        >
          全部
        </button>
        <button
          v-for="item in facets.categories"
          :key="item.slug"
          type="button"
          :class="['csdn-search__facet-chip', { 'is-active': activeCategory === item.slug }]"
          @click="toggleCategory(item.slug)"
        >
          {{ item.name }}
        </button>
      </div>

      <div v-if="facets.tags.length" class="csdn-search__facet-row">
        <strong>标签</strong>
        <button
          type="button"
          :class="['csdn-search__facet-chip', { 'is-active': !activeTag }]"
          @click="toggleTag('')"
        >
          全部
        </button>
        <button
          v-for="item in facets.tags"
          :key="item.slug"
          type="button"
          :class="['csdn-search__facet-chip', { 'is-active': activeTag === item.slug }]"
          @click="toggleTag(item.slug)"
        >
          {{ item.name }}
        </button>
      </div>
    </div>

    <div class="csdn-search__list">
      <RequestErrorState
        v-if="errorMessage"
        class="csdn-search__request-error"
        :message="errorMessage"
        :loading="loading"
        @retry="runSearch"
      />
      <div v-else-if="loading" class="csdn-search__state">正在检索文章...</div>
      <div v-else-if="!searched" class="csdn-search__state">输入关键词后开始检索。</div>
      <a-empty v-else-if="searched && total === 0" description="没有找到相关文章">
        <template #description>
          <p>没有找到与“{{ searchQuery }}”相关的文章</p>
        </template>
        <a-button v-if="activeCategory || activeTag" @click="replaceQuery({ category: undefined, tag: undefined })">清除筛选</a-button>
        <a-button v-else @click="clearQuery">清除关键词</a-button>
      </a-empty>

      <template v-else>
        <router-link
          v-for="article in result.items"
          :key="article.id"
          :class="['csdn-search__item', { 'csdn-search__item--plain': !article.cover }]"
          :to="articlePath(article)"
        >
          <div v-if="article.cover" class="csdn-search__thumb">
            <img :src="article.cover" :alt="article.title">
          </div>

          <div class="csdn-search__body">
            <h3 v-if="article.highlightedTitle" class="csdn-search__title" v-html="article.highlightedTitle"></h3>
            <h3 v-else class="csdn-search__title">{{ article.title }}</h3>
            <p v-if="article.highlightedSnippet" class="csdn-search__snippet" v-html="article.highlightedSnippet"></p>
            <p v-else class="csdn-search__snippet">{{ article.snippet || article.summary || '这篇文章还没有摘要。' }}</p>

            <div class="csdn-search__meta-row">
              <span class="csdn-search__category">{{ article.category?.name || '未分类' }}</span>
              <span>{{ formatDate(article.publishedAt || article.createdAt) }}</span>
              <span>{{ article.viewCount || 0 }} 浏览</span>
              <span>{{ article.readingMinutes || 1 }} 分钟</span>
              <span v-if="article.matchSection">{{ article.matchSection }}</span>
              <span>相关度 {{ article.relevanceScore }}</span>
            </div>
          </div>
        </router-link>
      </template>
    </div>

    <div class="csdn-search__pagination" v-if="searched && !loading && !errorMessage && totalPages > 1">
      <a-pagination
        :current="currentPage"
        :page-size="pageSize"
        :total="total"
        :page-size-options="['10', '20', '30']"
        :show-size-changer="true"
        show-quick-jumper
        size="small"
        @change="handlePageChange"
      />
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { SearchOutlined } from '@ant-design/icons-vue'
import RequestErrorState from '@/components/RequestErrorState.vue'
import { useArticleListPagination } from '@/composables/useArticleListPagination'
import { getSearchSuggestions, searchPublicArticles } from '@/services/public'

const route = useRoute()
const { listRef, currentPage, pageSize, replaceQuery, handlePageChange } = useArticleListPagination(100)
const query = ref('')
// 输入中的文字与已提交的检索条件分开，返回结果页时按链接恢复筛选和页码。
const searchQuery = computed(() => String(route.query.q || '').trim())
const searched = ref(false)
const loading = ref(false)
const errorMessage = ref('')
const matchOptions = [{ value: 'AND', label: '全部关键词' }, { value: 'OR', label: '任意关键词' }]
const sortOptions = [
  { value: 'relevance', label: '相关度优先' },
  { value: 'date', label: '最新发布' },
  { value: 'views', label: '浏览量优先' }
]
// 条件保存在链接里，切回搜索标签或从详情返回时保持一致。
const matchMode = computed(() => route.query.mode === 'OR' ? 'OR' : 'AND')
const sortBy = computed(() => sortOptions.find(item => item.value === route.query.sort)?.value || 'relevance')
const activeCategory = computed(() => String(route.query.category || ''))
const activeTag = computed(() => String(route.query.tag || ''))

const searchInputRef = ref(null)
const searchInputWrapperRef = ref(null)
const suggestions = ref([])
const showDropdown = ref(false)
const activeDropdownIndex = ref(-1)
let suggestTimeout = null
let suggestionVersion = 0
let searchVersion = 0
let searchRequest
let suggestionRequest

const authStore = useAuthStore()
// 搜索历史按账号保存，防止共用浏览器展示上一位成员的检索词。
const historyKey = computed(() => 'blog-search-history:' + (authStore.user?.id || 'guest'))
const HISTORY_LIMIT = 10
const searchHistory = ref([])

const result = ref({
  items: [],
  total: 0,
  page: 1,
  pageSize: 10,
  facets: { categories: [], tags: [] },
  tookMs: 0,
  terms: [],
  meta: {}
})

const total = computed(() => result.value.total || 0)
const tookMs = computed(() => result.value.tookMs || 0)
const totalPages = computed(() => Math.ceil(total.value / pageSize.value))
const facets = computed(() => result.value.facets || { categories: [], tags: [] })
const dropdownItems = computed(() => {
  if (query.value) return suggestions.value
  return searchHistory.value
})

function articlePath(article) {
  const slug = encodeURIComponent(article.slug)
  return {
    path: `/console/article-directory/articles/${slug}`,
    query: article.matchLine ? { line: String(article.matchLine) } : {}
  }
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function runSearch() {
  searchRequest?.abort()
  const currentSearchVersion = ++searchVersion
  const keyword = searchQuery.value
  clearSuggestions()

  if (!keyword) {
    result.value = {
      items: [],
      total: 0,
      page: 1,
      pageSize: pageSize.value,
      facets: { categories: [], tags: [] },
      tookMs: 0,
      terms: [],
      meta: {}
    }
    searched.value = false
    loading.value = false
    errorMessage.value = ''
    return
  }

  loading.value = true
  searched.value = true
  errorMessage.value = ''

  try {
    const params = {
      q: keyword,
      mode: matchMode.value,
      sort: sortBy.value,
      page: currentPage.value,
      pageSize: pageSize.value
    }

    if (activeCategory.value) params.category = activeCategory.value
    if (activeTag.value) params.tag = activeTag.value

    searchRequest = new AbortController()
    const nextResult = await searchPublicArticles({ ...params, signal: searchRequest.signal })
    if (currentSearchVersion !== searchVersion) return
    const lastPage = Math.max(1, Math.ceil(nextResult.total / pageSize.value))
    if (currentPage.value > lastPage) {
      await replaceQuery({}, lastPage)
      return
    }
    result.value = nextResult
    saveHistory(keyword)
  } catch (error) {
    if (currentSearchVersion === searchVersion) errorMessage.value = error.message || '搜索失败'
  } finally {
    if (currentSearchVersion === searchVersion) loading.value = false
  }
}

async function submitSearch() {
  const keyword = query.value.trim()
  if (!keyword) return clearQuery()
  query.value = keyword
  clearSuggestions()
  const changed = await replaceQuery({ q: keyword })
  if (!changed) await runSearch()
}

function clearQuery() {
  query.value = ''
  clearSuggestions()
  return replaceQuery({ q: undefined, category: undefined, tag: undefined })
}

function handleInputFocus() {
  showDropdown.value = dropdownItems.value.length > 0
  activeDropdownIndex.value = -1
}

function clearSuggestions() {
  // 输入已变更或搜索已提交时，旧建议不能再被回车选中，也不能重新弹出。
  suggestionRequest?.abort()
  suggestionVersion += 1
  clearTimeout(suggestTimeout)
  suggestions.value = []
  showDropdown.value = false
  activeDropdownIndex.value = -1
}

function onInputChange() {
  clearSuggestions()
  const currentSuggestionVersion = suggestionVersion
  const suggestionQuery = query.value

  if (!suggestionQuery) {
    if (searchQuery.value || activeCategory.value || activeTag.value) clearQuery()
    return
  }

  suggestTimeout = setTimeout(async () => {
    try {
      suggestionRequest = new AbortController()
      const response = await getSearchSuggestions({ q: suggestionQuery, signal: suggestionRequest.signal })
      if (currentSuggestionVersion !== suggestionVersion) return
      suggestions.value = response.items || []
      showDropdown.value = suggestions.value.length > 0
    } catch {
      if (currentSuggestionVersion === suggestionVersion) clearSuggestions()
    }
  }, 180)
}

function handleSearchKeydown(event) {
  // 中文输入法的回车用于确认候选字。用户用方向键明确选中建议后才替换检索词。
  if (event.isComposing || event.keyCode === 229) return
  if (event.key === 'Enter') {
    event.preventDefault()
    const selected = showDropdown.value && dropdownItems.value[activeDropdownIndex.value]
    if (selected) applyDropdownItem(selected)
    else submitSearch()
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    clearSuggestions()
    return
  }

  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) {
    return
  }

  if (!dropdownItems.value.length) {
    return
  }

  event.preventDefault()

  showDropdown.value = true
  const offset = event.key === 'ArrowDown' ? 1 : -1
  const current = activeDropdownIndex.value < 0 ? (offset > 0 ? -1 : dropdownItems.value.length) : activeDropdownIndex.value
  activeDropdownIndex.value = (current + offset + dropdownItems.value.length) % dropdownItems.value.length

  nextTick(() => {
    const activeEl = searchInputWrapperRef.value?.querySelector('.csdn-search__dropdown-item.is-active')
    activeEl?.scrollIntoView?.({ block: 'nearest' })
  })
}

function applyDropdownItem(item) {
  if (typeof item === 'string') {
    query.value = item
  } else {
    query.value = item.title
  }
  showDropdown.value = false
  activeDropdownIndex.value = -1
  submitSearch()
}

function toggleCategory(slug) {
  return replaceQuery({ category: activeCategory.value === slug ? undefined : slug || undefined })
}

function toggleTag(slug) {
  return replaceQuery({ tag: activeTag.value === slug ? undefined : slug || undefined })
}

function onDocumentClick(event) {
  if (!searchInputWrapperRef.value?.contains(event.target)) {
    clearSuggestions()
  }
}

function loadHistory() {
  try {
    const data = localStorage.getItem(historyKey.value)
    const items = data ? JSON.parse(data) : []
    searchHistory.value = Array.isArray(items)
      ? items.filter(item => typeof item === 'string' && item.trim()).slice(0, HISTORY_LIMIT)
      : []
  } catch {
    searchHistory.value = []
  }
}

function saveHistory(value) {
  const text = String(value || '').trim()
  if (text.length <= 1) return
  searchHistory.value = [text, ...searchHistory.value.filter((item) => item !== text)].slice(0, HISTORY_LIMIT)
  try {
    localStorage.setItem(historyKey.value, JSON.stringify(searchHistory.value))
  } catch {
    // 私密模式禁用存储时，当次搜索和内存历史仍然可用。
  }
}

function clearHistory() {
  searchHistory.value = []
  try {
    localStorage.removeItem(historyKey.value)
  } catch {
    // 当前会话显示的历史已清空。
  }
  showDropdown.value = false
  activeDropdownIndex.value = -1
}

watch(() => route.fullPath, () => {
  if (route.name !== 'ConsoleSearch') {
    searchRequest?.abort()
    searchVersion += 1
    clearSuggestions()
    return
  }
  query.value = searchQuery.value
  runSearch()
}, { immediate: true })

watch(historyKey, () => {
  clearSuggestions()
  loadHistory()
}, { immediate: true })

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  if (!searchQuery.value) searchInputRef.value?.focus?.()
})

onUnmounted(() => {
  searchRequest?.abort()
  document.removeEventListener('click', onDocumentClick)
  clearSuggestions()
  searchVersion += 1
})
</script>

<style scoped>
.csdn-search {
  gap: 0;
  min-width: 0;
  min-height: 100%;
  align-content: start;
  overflow-x: clip;
  overflow-y: visible;
}

.enterprise-page.csdn-search {
  min-height: var(--console-page-available-height);
}

.csdn-search__command {
  position: relative;
  min-width: 0;
  padding: 0 0 14px;
}

.csdn-search__submit {
  padding-inline: 0;
}

.csdn-search__dropdown {
  position: absolute;
  top: calc(100% - 2px);
  left: 0;
  right: 0;
  z-index: 20;
  max-height: min(360px, calc(100vh - 180px));
  overflow-y: auto;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-elevated);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.1);
}

.csdn-search__dropdown-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px 6px;
}

.csdn-search__dropdown-head strong {
  font-size: 13px;
}

.csdn-search__dropdown-item {
  width: 100%;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 10px 14px;
  border: none;
  color: var(--text-primary);
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.csdn-search__dropdown-item:hover {
  background: color-mix(in srgb, var(--primary-color) 6%, transparent);
}

.csdn-search__dropdown-item.is-active {
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 10%, transparent);
}

.enterprise-page .csdn-search__dropdown {
  border-color: var(--console-border);
  background: var(--console-surface);
}

.enterprise-page .csdn-search__dropdown-item {
  color: var(--console-text);
}

.enterprise-page .csdn-search__dropdown-item:hover,
.enterprise-page .csdn-search__dropdown-item.is-active {
  color: var(--console-primary-strong);
  background: var(--console-surface-hover);
}

.enterprise-page .csdn-search__dropdown-item small {
  color: var(--console-text-secondary);
}

.csdn-search__dropdown-item span,
.csdn-search__dropdown-item small {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.csdn-search__dropdown-item small {
  max-width: min(28vw, 240px);
  color: var(--text-muted);
}

.csdn-search__resultbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 0 0 10px;
  border-bottom: 1px solid var(--border-color);
  color: var(--text-muted);
  font-size: 13px;
  min-width: 0;
}

.csdn-search__facet-strip {
  min-width: 0;
  max-width: 100%;
  overflow-x: clip;
  overflow-y: visible;
  padding: 8px 0 6px;
  border-bottom: 1px solid var(--border-color);
}

.csdn-search__facet-row {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  overflow-y: hidden;
  margin-bottom: 6px;
  padding-bottom: 2px;
  white-space: nowrap;
  scrollbar-width: thin;
}

.csdn-search__facet-row:last-child {
  margin-bottom: 0;
}

.csdn-search__facet-row strong {
  position: sticky;
  left: 0;
  flex: 0 0 auto;
  padding-right: 4px;
  background: var(--bg-elevated);
  font-size: 13px;
}

.csdn-search__facet-chip {
  flex: 0 0 auto;
  min-height: 32px;
  border: none;
  padding: 0;
  color: var(--text-secondary);
  background: transparent;
  cursor: pointer;
  font-size: 13px;
}

.csdn-search__facet-chip.is-active,
.csdn-search__facet-chip:hover {
  color: var(--primary-color);
}

.csdn-search__list {
  min-width: 0;
  margin-top: 2px;
}

:deep(.csdn-search__item) {
  display: grid;
  grid-template-columns: 118px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
  padding: 16px 0;
  border-bottom: 1px solid var(--border-color);
  color: inherit;
}

:deep(.csdn-search__item:hover .csdn-search__title) {
  color: var(--primary-color);
}

:deep(.csdn-search__item--plain) {
  grid-template-columns: minmax(0, 1fr);
}

.csdn-search__thumb {
  width: 118px;
  height: 74px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--bg-secondary);
}

.csdn-search__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.csdn-search__body {
  min-width: 0;
}

.csdn-search__title {
  margin: 0;
  color: var(--text-primary);
  font-size: 19px;
  line-height: 1.35;
  overflow-wrap: anywhere;
  transition: color 0.18s ease;
}

.csdn-search__snippet {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.65;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
}

.csdn-search__snippet {
  color: var(--text-muted);
  -webkit-line-clamp: 2;
}

.csdn-search__title :deep(mark),
.csdn-search__snippet :deep(mark) {
  padding: 0 2px;
  color: inherit;
  background: rgba(250, 173, 20, 0.32);
}

.csdn-search__meta-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
  color: var(--text-muted);
  font-size: 13px;
}

.csdn-search__category {
  color: #e65a4f;
  overflow-wrap: anywhere;
}

.csdn-search__list :deep(.ant-empty-description) {
  overflow-wrap: anywhere;
}

.csdn-search__state {
  padding: 20px 0;
  color: var(--text-secondary);
}

.csdn-search__request-error {
  margin: 20px auto;
}

.csdn-search__pagination {
  display: flex;
  justify-content: center;
  padding-top: 14px;
  min-width: 0;
  overflow-x: auto;
}

@media (max-width: 960px) {
  .csdn-search__resultbar {
    align-items: flex-start;
  }
}

@media (max-width: 720px) {
  .csdn-search__pagination :deep(.ant-pagination-item),
  .csdn-search__pagination :deep(.ant-pagination-prev),
  .csdn-search__pagination :deep(.ant-pagination-next) {
    min-width: 32px;
    height: 32px;
    line-height: 30px;
  }

  .csdn-search__pagination :deep(.ant-pagination) {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    row-gap: 6px;
  }

  :deep(.csdn-search__item) {
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 12px;
    padding: 16px 0;
  }

  :deep(.csdn-search__item--plain) {
    grid-template-columns: minmax(0, 1fr);
  }

  .csdn-search__thumb {
    width: 96px;
    height: 64px;
  }

  .csdn-search__title {
    font-size: 17px;
  }

  .csdn-search__snippet {
    font-size: 14px;
  }
}
</style>
