import { describe, expect, it } from 'vitest'
import { defaultHomeGallery } from '#modules/settings/constants/homeGallery.js'
import { planGalleryExpansion } from '../src/scripts/expandHomeGallerySelection.js'
import { homeAdditions } from '../src/scripts/expandBuiltinGalleries.js'

const people = ['builtin-cellist', 'builtin-dancer', 'builtin-skater']
// 按当时的完整播放池准备历史夹具，后续增加的静态摄影不会进入旧版迁移。
const previous = defaultHomeGallery().selectedIds.slice(0, 32)
const config = {
  ...defaultHomeGallery(),
  intervalMinutes: 5,
  selectedIds: ['builtin-wave', ...previous],
  schedules: [{ start: '17:00', end: '19:00', selectedIds: ['builtin-reef'] }]
}

describe('首页轮播作品版本追加', () => {
  it('仅向原 36 件全选的站点追加摄影与馆藏，手选、固定和再次执行时均跳过', () => {
    const all = { ...config, selectedIds: [...config.selectedIds, ...people] }
    const ids = homeAdditions(all)
    expect(ids).toHaveLength(16)
    expect(ids).toContain('builtin-milkyway')
    expect(ids).toContain('builtin-waterlilies')
    expect(homeAdditions({ ...all, mode: 'fixed' })).toEqual([])
    expect(homeAdditions({ ...all, selectedIds: all.selectedIds.slice(1) })).toEqual([])
    expect(homeAdditions({ ...all, selectedIds: [...all.selectedIds.slice(1), ids[0]] })).toEqual([])
    expect(homeAdditions({ ...all, selectedIds: [...all.selectedIds, ...ids] })).toEqual([])
    expect(all.selectedIds).toHaveLength(36)
  })

  it('原32件全选时只追加三件人物，保留管理员附加名画、时段与间隔，重跑幂等', () => {
    const original = structuredClone(config)
    const { additions } = planGalleryExpansion(config, 'people')
    expect(additions).toEqual(people)
    expect(config).toEqual(original)
    expect(planGalleryExpansion({ ...config, selectedIds: [...config.selectedIds, ...additions] }, 'people').additions).toEqual([])
  })

  it.each([
    { mode: 'classic' },
    { mode: 'fixed' },
    { selectedIds: previous.slice(1) },
    { selectedIds: [...previous, people[1]] },
    { selectedIds: [] }
  ])('尊重管理员的播放模式和手选作品 %o', change => {
    expect(planGalleryExpansion({ ...config, ...change }, 'people').additions).toEqual([])
  })

  it('兼容原来的十件迁移，启用人物的命令仅接受完整的上一版播放池', () => {
    const firstTen = previous.slice(0, 10)
    const oldest = { ...config, selectedIds: firstTen }
    expect(planGalleryExpansion(oldest).additions).toEqual(previous.slice(10))
    expect(planGalleryExpansion(oldest, 'people').additions).toEqual([])
    expect(planGalleryExpansion(config).additions).toEqual([])
  })
})
