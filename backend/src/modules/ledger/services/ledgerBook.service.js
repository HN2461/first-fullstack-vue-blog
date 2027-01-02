import { LedgerBook } from '#modules/ledger/models/LedgerBook.js'
import { LedgerCategory } from '#modules/ledger/models/LedgerCategory.js'
import { createError, slugifyName, toObjectId } from './ledger.utils.js'

const DEFAULT_EXPENSE_CATEGORIES = [
  ['早餐', '#22c55e', 'CoffeeOutlined'],
  ['午餐', '#0ea5e9', 'ShopOutlined'],
  ['晚餐', '#6366f1', 'MoonOutlined'],
  ['杂费', '#f97316', 'AppstoreOutlined'],
  ['电费', '#eab308', 'ThunderboltOutlined'],
  ['房租', '#ef4444', 'HomeOutlined'],
  ['工作所需', '#8b5cf6', 'ToolOutlined']
]

const DEFAULT_INCOME_CATEGORIES = [
  ['工资', '#16a34a', 'WalletOutlined'],
  ['奖金', '#0891b2', 'GiftOutlined'],
  ['其他收入', '#2563eb', 'PlusCircleOutlined']
]

async function findOwnedBook(bookId, userId) {
  const id = toObjectId(bookId, 'LEDGER_BOOK_NOT_FOUND', '账本不存在')
  const book = await LedgerBook.findOne({ _id: id, userId })
  if (!book) {
    throw createError(404, 'LEDGER_BOOK_NOT_FOUND', '账本不存在')
  }
  return book
}

function assertWritableBook(book) {
  if (book.status === 'archived') {
    throw createError(409, 'LEDGER_BOOK_ARCHIVED_READ_ONLY', '归档账本为只读状态，请先恢复账本后再修改')
  }
  return book
}

async function findWritableBook(bookId, userId) {
  return assertWritableBook(await findOwnedBook(bookId, userId))
}

export { assertWritableBook, findOwnedBook, findWritableBook, seedDefaultCategories }

async function seedDefaultCategories(userId, bookId) {
  const existingCount = await LedgerCategory.countDocuments({ userId, bookId })
  if (existingCount > 0) return existingCount

  const items = [
    ...DEFAULT_EXPENSE_CATEGORIES.map(([name, color, icon], index) => ({
      name,
      type: 'expense',
      color,
      icon,
      sortOrder: (index + 1) * 10
    })),
    ...DEFAULT_INCOME_CATEGORIES.map(([name, color, icon], index) => ({
      name,
      type: 'income',
      color,
      icon,
      sortOrder: 200 + (index + 1) * 10
    }))
  ]

  await LedgerCategory.insertMany(items.map((item) => ({
    ...item,
    userId,
    bookId,
    code: slugifyName(`${item.type}-${item.name}`),
    aliases: [item.name]
  })))
  return items.length
}

/**
 * 按用户读取账本，可用 options.status 筛选。返回使用中在前的有序列表，无账本时返回空数组。
 * 查询不创建账本；首次记账由用户明确命名，历史账本仍按原 id 保留。
 */
export async function listLedgerBooks(userId, options = {}) {
  const books = await LedgerBook.find({ userId }).sort({ createdAt: -1, _id: -1 })
  // ensureLedgerBooks 曾按创建先后写入 10/20/30。仅识别原始种子序列，其他已有排序照常保留。
  const ranks = books.map((book) => book.sortOrder).filter(Boolean).join(',')
  const seeded = ranks === '30,20' || ranks === '30,20,10'
  const active = books.filter((book) => book.status === 'active')
  const archived = books.filter((book) => book.status === 'archived')
  // 0 预留给新账本。同一顺位沿用创建时间倒序，编辑、补账和导入都不改变位置。
  if (!seeded) active.sort((a, b) => a.sortOrder - b.sortOrder)
  return [...active, ...archived]
    .filter((book) => !options.status || book.status === options.status)
    .map((book) => book.toSafeJSON())
}

/** 为 userId 创建 input 指定的账本并初始化分类，返回新账本，保存失败时向上抛错。 */
export async function createLedgerBook(userId, input) {
  const book = await LedgerBook.create({ ...input, userId, sortOrder: 0 })
  await seedDefaultCategories(userId, book._id)
  return book.toSafeJSON()
}

/** 更新本人的账本 id，返回修改后的账本。找不到时返回 404，恢复时追加至使用中末尾。 */
export async function updateLedgerBook(userId, id, input) {
  const book = await findOwnedBook(id, userId)
  if (book.status === 'archived' && input.status === 'active') {
    const active = await listLedgerBooks(userId, { status: 'active' })
    // 先固定当前可见顺序，避免恢复旧种子账本时其余账本重新按历史序号排列。
    await saveActiveOrder(userId, active, active.map((item) => item.id))
    book.sortOrder = active.length + 1
  }
  Object.assign(book, input)
  await book.save()
  return book.toSafeJSON()
}

function orderConflict() {
  return createError(409, 'LEDGER_BOOK_ORDER_CHANGED', '账本列表已变化，请刷新后重新排序')
}

async function saveActiveOrder(userId, active, ids) {
  const byId = new Map(active.map((book) => [book.id, book]))
  const changes = []
  ids.forEach((id, index) => {
    const { sortOrder } = byId.get(id)
    if (sortOrder === index + 1) return
    changes.push({
      updateOne: {
        filter: { _id: id, userId, status: 'active', sortOrder },
        update: { $set: { sortOrder: index + 1 } }
      }
    })
  })
  if (!changes.length) return
  const result = await LedgerBook.bulkWrite(changes)
  if (result.matchedCount !== changes.length) throw orderConflict()
}

/**
 * 按 userId 保存使用中账本的完整顺序，返回包含归档项的最新列表。
 * expectedIds 是操作前的顺序，bookIds 是目标顺序。过期、缺项或含其他用户账本时拒绝整次请求。
 */
export async function reorderLedgerBooks(userId, { expectedIds, bookIds }) {
  const active = await listLedgerBooks(userId, { status: 'active' })
  const incoming = new Set(bookIds)
  if (active.length !== expectedIds.length || active.length !== bookIds.length ||
      active.some((book, index) => expectedIds[index] !== book.id || !incoming.has(book.id))) {
    throw orderConflict()
  }
  await saveActiveOrder(userId, active, bookIds)
  return listLedgerBooks(userId)
}
