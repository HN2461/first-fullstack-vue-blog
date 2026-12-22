import { computed, ref } from 'vue'
import { getMediaCategoryPath, getMediaCategoryQuery } from './mediaCategoryOptions'

export const scopeOptions = [
  { label: '全部可见资源', value: 'combined' },
  { label: '个人素材', value: 'personal' },
  { label: '系统业务资源', value: 'business' },
  { label: '内置资源', value: 'builtin' }
]

export function isBuiltinId(value) {
  return /^builtin(?::|$)/.test(String(value || ''))
}

/**
 * 为媒体列表构造范围和分类条件，内置目录与同名个人目录使用不同身份。
 * @param {object} input 目录、用户、关键字和当前筛选项的响应式引用。
 * @returns {object} 视图范围、可选目录与请求参数。
 * @throws {Error} 不发请求，默认显示上传文件，主动跨目录搜索才包含内置文件。
 */
export function useMediaScope({ categories, account, filter, keyword, initial }) {
  const scope = ref(isBuiltinId(initial) ? 'builtin' : undefined)
  const builtin = computed(() => isBuiltinId(filter.value) || scope.value === 'builtin')
  const categoryOptions = computed(() => categories.value.filter(item => {
    if (scope.value === 'builtin') return item.origin === 'builtin'
    if (scope.value === 'personal') return !item.system && item.accessMode !== 'vault' && item.owner === account.user?.id
    if (scope.value === 'business') return item.system && item.origin !== 'builtin'
    return scope.value !== 'combined' || item.accessMode !== 'vault'
  }).map(item => ({
    label: getMediaCategoryPath(item, categories.value) + (item.ownerName ? ' · ' + item.ownerName : '') +
      (item.count ? ' (' + item.count + ')' : ''),
    value: item.id || item.name
  })))
  const query = computed(() => {
    const category = getMediaCategoryQuery(filter.value || '', categories.value)
    if (builtin.value) return { builtinMode: 'builtin', ...category }
    if (scope.value === 'business' || scope.value === 'personal') return { workspace: scope.value, ...category }
    if (!filter.value && (scope.value === 'combined' || keyword.value.trim())) return { builtinMode: 'combined' }
    return category
  })
  return { scope, builtin, categoryOptions, query }
}
