// 首选跟随服务端顺序，不能随搜索结果或当前选中项变化。
export function getBookOptions(books) {
  const preferred = books.find((book) => book.status === 'active')
  return books.map((book) => ({
    value: book.id,
    label: book.name,
    status: book.status,
    preferred: book.id === preferred?.id
  }))
}

export function getBookChoices(options, includeAll) {
  const active = options.filter((item) => item.status === 'active')
  if (!includeAll) return active
  const archived = options.filter((item) => item.status === 'archived')
  if (archived.length) active.push({ label: '已归档', options: archived })
  active.push({ label: '全部账本', value: 'all' })
  return active
}

// 当前范围是归档或已失效的账本时，要求明确选择写入目标，防止静默写入另一本。
export function resolveWriteBookId(bookId, options) {
  if (bookId === 'all') return options.find((item) => item.status === 'active')?.value
  return options.find((item) => item.status === 'active' && item.value === bookId)?.value
}

export function moveBook(ids, from, to) {
  if (from === to || !ids[from] || !ids[to]) return ids
  const next = [...ids]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
