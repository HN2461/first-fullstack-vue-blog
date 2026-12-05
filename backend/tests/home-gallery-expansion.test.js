import { describe, expect, it } from 'vitest'
import { defaultHomeGallery } from '#modules/settings/constants/homeGallery.js'
import { planGalleryExpansion } from '../src/scripts/expandHomeGallerySelection.js'

const people = ['builtin-cellist', 'builtin-dancer', 'builtin-skater']
const previous = defaultHomeGallery().selectedIds.filter(id => !people.includes(id))
const config = {
  ...defaultHomeGallery(),
  intervalMinutes: 5,
  selectedIds: ['builtin-wave', ...previous],
  schedules: [{ start: '17:00', end: '19:00', selectedIds: ['builtin-reef'] }]
}

describe('首页轮播作品版本追加', () => {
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
