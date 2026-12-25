import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listArticleShareSources } from '@/services/articleShare'
import { useShareSources } from './useShareSources'

vi.mock('@/services/articleShare', () => ({ listArticleShareSources: vi.fn() }))

const scrollEnd = { target: { scrollHeight: 900, clientHeight: 200, scrollTop: 680 } }
const article = id => ({ id, title: '文章' + id })
const batch = (ids, hasMore = false) => ({ articles: ids.map(article), hasMore })

describe('共享文章候选', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    listArticleShareSources.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('初始回显通往旧文的 ID，滚动翻页去重，跨搜索词仍展示所选标题', async () => {
    const selected = ['old']
    const source = useShareSources({ selectedIds: () => selected })
    listArticleShareSources.mockResolvedValueOnce({ ...batch(['a', 'b'], true), selectedArticles: [article('old')] })
    await source.load()
    expect(listArticleShareSources).toHaveBeenCalledWith(expect.objectContaining({ selectedIds: 'old', page: 1 }))
    expect(source.labels.value.get('old')).toBe('文章old')
    listArticleShareSources.mockResolvedValueOnce(batch(['b', 'c']))
    source.scroll(scrollEnd)
    source.scroll(scrollEnd)
    await vi.advanceTimersByTimeAsync(0)
    expect(listArticleShareSources).toHaveBeenCalledTimes(2)
    expect(listArticleShareSources).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    expect(source.options.value.map(row => row.value)).toEqual(['a', 'b', 'c'])
    selected.push('c')
    listArticleShareSources.mockResolvedValueOnce(batch(['d']))
    source.search('第一')
    source.search('第二')
    await vi.advanceTimersByTimeAsync(250)
    expect(listArticleShareSources).toHaveBeenCalledTimes(3)
    expect(listArticleShareSources).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: '第二' }))
    expect(source.options.value.map(row => row.value)).toEqual(['d'])
    expect([...source.labels.value.keys()]).toEqual(['old', 'c', 'd'])
    source.scroll(scrollEnd)
    expect(listArticleShareSources).toHaveBeenCalledTimes(3)
  })

  it('后输入的搜索优先，旧请求和关闭时在途的响应不再刷新列表', async () => {
    let finishOld
    const source = useShareSources({ selectedIds: () => [] })
    listArticleShareSources.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
    const pending = source.load()
    listArticleShareSources.mockResolvedValueOnce(batch(['new']))
    source.search('新')
    await vi.advanceTimersByTimeAsync(250)
    finishOld(batch(['old']))
    await pending
    expect(source.options.value.map(row => row.value)).toEqual(['new'])
    listArticleShareSources.mockResolvedValueOnce(batch(['closed']))
    const closing = source.load()
    source.stop()
    await closing
    expect(source.options.value.map(row => row.value)).toEqual(['new'])
    expect(source.loading.value).toBe(false)
  })

  it('失败后重试原请求，首批失败不清空已选编号，目录使用完整有效分类', async () => {
    const source = useShareSources({ selectedIds: () => ['first'] })
    listArticleShareSources.mockRejectedValueOnce(new Error('暂时不可用'))
    await source.load()
    expect(source.ready.value).toBe(false)
    expect(source.error.value).toBe('暂时不可用')
    listArticleShareSources.mockResolvedValueOnce(batch(['first']))
    await source.load()
    expect(listArticleShareSources).toHaveBeenLastCalledWith(expect.objectContaining({ selectedIds: 'first', page: 1 }))
    expect(source.labels.value.get('first')).toBe('文章first')
    expect(source.error.value).toBe('')
    const categories = useShareSources({ category: true, selectedIds: () => [] })
    listArticleShareSources.mockResolvedValueOnce({ ...batch(['unused'], true), categories: [{ name: '目录', id: 'cat' }] })
    await categories.load()
    categories.scroll(scrollEnd)
    expect(listArticleShareSources).toHaveBeenCalledTimes(3)
    expect(categories.options.value).toEqual([{ value: 'cat', label: '目录' }])
  })
})
