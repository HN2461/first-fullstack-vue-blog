import { expect, it, vi } from 'vitest'
import { getAdminMediaStatistics, listAdminMedia } from '@/services/admin'
import { useMediaList } from './useMediaList'

vi.mock('@/services/admin', () => ({ getAdminMediaStatistics: vi.fn(), listAdminMedia: vi.fn() }))

it('切换目录、锁定密码箱后，迟到的响应不能写回列表和统计', async () => {
  const stats = vi.fn()
  const { loadMedia, invalidateList } = useMediaList(() => true, vi.fn(), stats)
  const previous = Promise.withResolvers()
  const locked = Promise.withResolvers()
  const current = { items: ['新目录'], total: 1, statistics: { image: 1 } }
  listAdminMedia.mockReturnValueOnce(previous.promise).mockResolvedValueOnce(current).mockReturnValueOnce(locked.promise)
  const first = loadMedia({ usageStatus: 'used' })
  await expect(loadMedia({ usageStatus: 'used' })).resolves.toEqual(current)
  previous.resolve({ items: ['旧目录'], statistics: {} })
  await expect(first).resolves.toEqual(current)
  const last = loadMedia({ usageStatus: 'used' })
  invalidateList()
  locked.resolve({ items: ['已锁定'], statistics: {} })
  await expect(last).resolves.toEqual({ items: [], total: 0 })
  expect(stats).toHaveBeenCalledExactlyOnceWith(current.statistics)
  expect(getAdminMediaStatistics).not.toHaveBeenCalled()
})
