import { describe, expect, it } from 'vitest'
import { getBookChoices, getBookOptions, moveBook, resolveWriteBookId } from './ledgerBooks'

const books = [
  { id: 'new', name: '新阶段', status: 'active' },
  { id: 'work', name: '工作账本', status: 'active' },
  { id: 'old', name: '历史账本', status: 'archived' }
]
const options = getBookOptions(books)

describe('账本选择与排序', () => {
  it('查询页保留使用中顺序，归档独立分组，全部账本在末尾', () => {
    const choices = getBookChoices(options, true)
    expect(choices).toEqual([
      { value: 'new', label: '新阶段', status: 'active', preferred: true },
      { value: 'work', label: '工作账本', status: 'active', preferred: false },
      { label: '已归档', options: [{ value: 'old', label: '历史账本', status: 'archived', preferred: false }] },
      { value: 'all', label: '全部账本' }
    ])
    expect(getBookChoices(options.slice(0, 2), true)).toHaveLength(3)
    expect(options).toHaveLength(3)
  })

  it('记账和导入只提供使用中账本，只有全部范围才自动选首位', () => {
    expect(getBookChoices(options, false).map((item) => item.value)).toEqual(['new', 'work'])
    expect(resolveWriteBookId('all', options)).toBe('new')
    expect(resolveWriteBookId('work', options)).toBe('work')
    expect(resolveWriteBookId('old', options)).toBeUndefined()
    expect(resolveWriteBookId('unknown', options)).toBeUndefined()
    expect(resolveWriteBookId('', options)).toBeUndefined()
  })

  it('全部归档或没有账本时不生成写入目标，仍能查归档历史', () => {
    const archived = getBookOptions([books[2]])
    expect(getBookChoices(archived, true)[0].options[0].preferred).toBe(false)
    expect(getBookChoices(archived, false)).toEqual([])
    expect(resolveWriteBookId('all', archived)).toBeUndefined()
    expect(resolveWriteBookId('all', [])).toBeUndefined()
  })

  it('移动后不修改原始快照，移到首位和上移下移共用同一个规则', () => {
    const ids = ['a', 'b', 'c', 'd']
    expect(moveBook(ids, 3, 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(moveBook(ids, 1, 2)).toEqual(['a', 'c', 'b', 'd'])
    expect(moveBook(ids, 2, 1)).toEqual(['a', 'c', 'b', 'd'])
    expect(moveBook(ids, 0, 3)).toEqual(['b', 'c', 'd', 'a'])
    expect(moveBook(ids, 0, -1)).toBe(ids)
    expect(moveBook(ids, 3, 4)).toBe(ids)
    expect(moveBook(ids, 0, 0)).toBe(ids)
    expect(ids).toEqual(['a', 'b', 'c', 'd'])
  })
})
