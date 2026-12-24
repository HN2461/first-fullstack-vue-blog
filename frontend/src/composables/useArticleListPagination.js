import { computed, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

function positiveInteger(value, fallback) {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

/**
 * 让文章列表和全文检索的页码、每页条数随链接恢复。
 * @param {number} maxPageSize 当前接口支持的最大条数。
 * @returns {object} 列表根节点、当前分页状态和更新查询条件的方法。非法页码回到首页，切换标签时不滚动其他页面。
 */
export function useArticleListPagination(maxPageSize) {
  const route = useRoute()
  const router = useRouter()
  const listRef = ref(null)
  const currentPage = computed(() => positiveInteger(route.query.page, 1))
  const pageSize = computed(() => Math.min(positiveInteger(route.query.pageSize, 10), maxPageSize))

  async function replaceQuery(changes, page = 1, size = pageSize.value) {
    const query = {
      ...route.query,
      ...changes,
      page: page > 1 ? String(page) : undefined,
      pageSize: size !== 10 ? String(size) : undefined
    }
    const target = { path: route.path, query }
    const changed = router.resolve(target).fullPath !== route.fullPath
    if (changed) await router.replace(target)
    await nextTick()
    // 公开页由路由回顶。控制台的滚动条在工作区内，同一标签翻页会沿用之前的滚动位置。
    listRef.value?.closest('.enterprise-content')?.scrollTo({ top: 0, behavior: 'auto' })
    return changed
  }

  function handlePageChange(page, size) {
    return replaceQuery({}, size === pageSize.value ? page : 1, size)
  }

  return { listRef, currentPage, pageSize, replaceQuery, handlePageChange }
}
