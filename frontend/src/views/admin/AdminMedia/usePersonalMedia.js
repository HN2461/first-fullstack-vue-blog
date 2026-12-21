import { computed, onMounted, provide, ref } from 'vue'
import { message } from 'ant-design-vue'
import http from '@/services/http'

/**
 * 在同一媒体工作区为表格和文件网格提供个人整理入口，避免通过多层目录逐层转发。
 * @param {object} auth 登录状态。
 * @param {Function} refresh 保存后刷新资源列表与目录。
 * @returns {object} 筛选控件、标记和工具引用。
 * @throws {Error} 个人标记不可用时保持媒体浏览可用，并阻止盲写。
 */
export function usePersonalMedia(auth, refresh) {
  const tools = ref(null)
  const marks = ref(null)
  const quick = ref()
  const tag = ref()
  const options = [
    ['favorite', '我的收藏'], ['recent', '近 30 天使用'], ['uploaded', '近 7 天上传'], ['unfiled', '我的未分类']
  ].map(([value, label]) => ({ value, label }))
  const tags = computed(() => [...new Set((marks.value || []).flatMap((m) => m.tags))].map((value) => ({ value, label: value })))
  const byId = computed(() => new Map((marks.value || []).map((m) => [m.mediaId, m])))
  const canMark = (file) => file?.accessScope === 'public' && (file.uploader?.id || file.uploader) === auth.user?.id &&
    !['pending', 'deleting'].includes(file.lifecycleStatus)
  let request = 0

  async function reload() {
    const user = auth.user?.id
    const current = ++request
    try {
      const result = await http.get('/api/admin/media-library/marks')
      if (auth.user?.id === user && current === request) marks.value = result
    } catch {
      if (current === request) marks.value = null
    }
  }
  async function open(file) {
    if (!marks.value) await reload()
    if (!marks.value) return message.error('无法加载个人标记，请稍后重试')
    if (canMark(file)) tools.value?.open(file, byId.value.get(file.id))
  }
  function used(file) {
    if (canMark(file)) http.patch('/api/admin/media-library/marks/' + file.id, { used: true }).catch(() => {})
  }
  async function changed() {
    await reload()
    if (tag.value && !tags.value.some((item) => item.value === tag.value)) tag.value = undefined
    await refresh()
  }
  provide('mediaPersonal', { canMark, open, byId, used })
  onMounted(reload)
  return { tools, quick, tag, options, tags, byId, used, changed, reload }
}
