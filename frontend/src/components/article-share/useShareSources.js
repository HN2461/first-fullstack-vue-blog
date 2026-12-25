import { ref, shallowRef } from 'vue'
import { listArticleShareSources } from '@/services/articleShare'

/**
 * 管理一次选择文章或目录的查询。每次换搜索词、关闭弹窗都使之前的请求失效。
 * @param {object} options 当前选择器类型和已有选择的读取函数
 * @returns {object} 候选列表、回显标签、加载状态与分页操作。失败时保留已选项并允许重试。
 */
export function useShareSources({ category, selectedIds }) {
  const options = shallowRef([])
  const labels = shallowRef(new Map())
  const searchText = ref('')
  const loading = ref(false)
  const error = ref('')
  const ready = ref(false)
  let requestId = 0
  let timer
  let page = 0
  let hasMore = false

  function stop() {
    clearTimeout(timer)
    requestId++
    loading.value = false
    hasMore = false
  }

  async function load() {
    const id = ++requestId
    loading.value = true
    error.value = ''
    const next = page + 1
    const ids = selectedIds()
    try {
      const result = await listArticleShareSources({
        page: next,
        pageSize: category ? 1 : 40,
        keyword: searchText.value.trim() || undefined,
        selectedIds: !category && !ready.value && ids.length ? ids.join(',') : undefined,
        includeCategories: category
      })
      if (id !== requestId) return
      const batch = category ? result.categories : result.articles
      const rows = new Map(options.value.map(item => [item.value, item]))
      // 在不同关键词之间仅保留已选文章的标题，避免把无关旧结果留在新候选中。
      const titles = new Map(ids.map(key => [key, labels.value.get(key)]))
      for (const item of result.selectedArticles || []) titles.set(item.id, item.title)
      for (const item of batch || []) {
        const label = category ? item.name : item.title
        rows.set(item.id, { value: item.id, label })
      }
      options.value = [...rows.values()]
      for (const item of options.value) titles.set(item.value, item.label)
      labels.value = titles
      hasMore = !category && result.hasMore === true
      page = next
      ready.value = true
    } catch (reason) {
      if (id === requestId) error.value = reason.message || '分享来源加载失败'
    } finally {
      if (id === requestId) loading.value = false
    }
  }

  function search(text) {
    if (text === searchText.value) return
    stop()
    searchText.value = text
    options.value = []
    error.value = ''
    page = 0
    loading.value = true
    timer = setTimeout(load, 250)
  }

  function scroll({ target }) {
    if (!hasMore || loading.value || error.value) return
    if (target.scrollHeight - target.clientHeight - target.scrollTop < 80) load()
  }

  return { options, labels, searchText, loading, ready, error, load, search, scroll, stop }
}
