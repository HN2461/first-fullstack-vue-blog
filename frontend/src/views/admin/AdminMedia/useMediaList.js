import { getAdminMediaStatistics, listAdminMedia } from '@/services/admin'

/**
 * 媒体分页与分类统计共享一次请求代次，失效的请求不能填回已切换的目录。
 * @param {Function} isActive 页面仍在列表模式
 * @param {Function} clearMediaSelection 清空选择
 * @param {Function} onStats 当前统计回调
 * @returns {object} 加载、失效方法，仅当前请求抛出错误。
 */
export function useMediaList(isActive, clearMediaSelection, onStats) {
  let listRequest = 0
  let latestListTask

  function invalidateList() {
    listRequest += 1
    latestListTask = Promise.resolve({ items: [], total: 0 })
  }

  function loadMedia(params) {
    // 列表翻页、筛选和刷新都从同一个入口清除选择，避免批量操作命中已离开视图的文件。
    clearMediaSelection()
    const current = ++listRequest
    const statsParams = { ...params }
    delete statsParams.fileClass
    // 引用筛选已在列表中一并统计各类型，避免同时执行两轮全库引用核对。
    const statsTask = params.usageStatus ? null : getAdminMediaStatistics(statsParams)
    const task = Promise.all([listAdminMedia(params), statsTask]).then(async ([result, stats]) => {
      if (!isActive()) return { items: [], total: 0 }
      if (current !== listRequest) return latestListTask !== task ? latestListTask : { items: [], total: 0 }
      const statistics = result.statistics || stats || await getAdminMediaStatistics(statsParams)
      if (!isActive() || current !== listRequest) return latestListTask !== task ? latestListTask : { items: [], total: 0 }
      onStats(statistics)
      return result
    }).catch((error) => {
      if (!isActive()) return { items: [], total: 0 }
      if (current !== listRequest && latestListTask !== task) return latestListTask
      throw error
    })
    latestListTask = task
    return task
  }

  return { loadMedia, invalidateList }
}
