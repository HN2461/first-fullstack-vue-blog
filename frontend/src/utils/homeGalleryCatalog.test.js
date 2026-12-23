import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadGalleryFrames } from '../views/public/HomePage/galleryMotionFrames.js'
import { BUILTIN_HOME_WORKS, drawHomeGalleryWork, resolveHomeGalleryPool } from './homeGalleryCatalog.js'

describe('首页作品目录与时段', () => {
  it('作品库中每件动画都有独立的绘制入口或本地视频，且封面存在', async () => {
    const animated = BUILTIN_HOME_WORKS.filter(work => work.sceneKey)
    expect(new Set(animated.map(work => work.sceneKey)).size).toBe(34)
    for (const work of animated) expect(await loadGalleryFrames(work.sceneKey)).toBeTypeOf('function')
    const films = BUILTIN_HOME_WORKS.filter(work => work.videoUrl)
    expect(films).toHaveLength(1)
    const video = new URL(films[0].videoUrl, 'https://gallery.test')
    expect(existsSync(resolve('public', video.pathname.slice(1)))).toBe(true)
    expect(BUILTIN_HOME_WORKS).toHaveLength(52)
    expect(new Set(BUILTIN_HOME_WORKS.map(work => work.id)).size).toBe(BUILTIN_HOME_WORKS.length)
    expect(BUILTIN_HOME_WORKS.find(work => work.id === 'builtin-wave').sceneKey).toBeUndefined()
    for (const work of BUILTIN_HOME_WORKS) {
      const cover = new URL(work.imageUrl, 'https://gallery.test')
      expect(cover.origin).toBe('https://gallery.test')
      expect(cover.pathname).toMatch(/^\/home-gallery\/[a-z]+\.webp$/)
      expect(existsSync(resolve('public', cover.pathname.slice(1)))).toBe(true)
      if (work.portraitImageUrl) expect(existsSync(resolve('public', work.portraitImageUrl.slice(1)))).toBe(true)
    }
  })

  it('新增摄影与馆藏均使用独立的本地原件，并能追溯到 CC0 来源', () => {
    const works = BUILTIN_HOME_WORKS.filter(work => !work.sceneKey && !work.videoUrl && work.id !== 'builtin-wave')
    expect(works.filter(work => work.category === '名画')).toHaveLength(6)
    expect(works.filter(work => work.category !== '名画')).toHaveLength(10)
    const hashes = new Set()
    for (const work of works) {
      expect(work.credit).toContain('CC0')
      expect(new URL(work.sourceUrl).hostname).toBe(work.layout === 'museum' ? 'www.clevelandart.org' : 'www.goodfreephotos.com')
      const file = readFileSync(resolve('public', work.imageUrl.slice(1)))
      expect(file.toString('ascii', 8, 12)).toBe('WEBP')
      hashes.add(createHash('sha256').update(file).digest('hex'))
    }
    expect(hashes.size).toBe(works.length)
  })

  const pool = {
    mode: 'shuffle',
    selectedIds: ['day'],
    schedules: [
      { start: '22:00', end: '06:00', selectedIds: ['night'] },
      { start: '06:00', end: '09:30', selectedIds: ['morning'] }
    ]
  }
  it.each([
    ['2026-11-30T13:59:59Z', 'day'],
    ['2026-11-30T14:00:00Z', 'night'],
    ['2026-11-30T16:00:00Z', 'night'],
    ['2026-11-30T21:59:59Z', 'night'],
    ['2026-11-30T22:00:00Z', 'morning'],
    ['2026-12-01T01:30:00Z', 'day']
  ])('北京时间按左闭右开区间选池 %s', (time, expected) => {
    expect(resolveHomeGalleryPool(pool, new Date(time))).toEqual([expected])
  })

  it('经典、固定及没有默认作品的时段设置使用各自的回退', () => {
    expect(resolveHomeGalleryPool({ ...pool, mode: 'classic' })).toEqual([])
    expect(resolveHomeGalleryPool({ ...pool, mode: 'fixed', fixedId: 'one' })).toEqual(['one'])
    expect(resolveHomeGalleryPool({ ...pool, mode: 'fixed', fixedId: 'classic' })).toEqual([])
    expect(resolveHomeGalleryPool({ ...pool, selectedIds: [] }, new Date('2026-12-01T01:30:00Z'))).toEqual([])
    expect(resolveHomeGalleryPool(pool, new Date('invalid'))).toEqual(['day'])
  })
})

describe('作品洗牌', () => {
  const ids = ['one', 'two', 'three', 'four']
  it('刷新后承接上一轮，避免连续两轮交界重复同一件作品', () => {
    let state = null
    const sequence = []
    for (let index = 0; index < 12; index++) {
      const draw = drawHomeGalleryWork(index % 2 ? [...ids].reverse() : ids, state, () => 0.33)
      state = JSON.parse(JSON.stringify(draw.state))
      sequence.push(draw.id)
    }
    for (const start of [0, 4, 8]) expect(new Set(sequence.slice(start, start + 4))).toEqual(new Set(ids))
    expect(sequence[3]).not.toBe(sequence[4])
    expect(sequence[7]).not.toBe(sequence[8])
  })

  it('改变工作池时清掉旧项，并避开当前作品', () => {
    const first = drawHomeGalleryWork(ids, null, () => 0.5)
    const next = drawHomeGalleryWork([first.id, 'new-work'], first.state, () => 0.99)
    expect(next.id).toBe('new-work')
    expect(next.state.remaining).toEqual([first.id])
  })

  it('分类可交替时分散集中类别，自定义类别也参与', () => {
    const pool = ['a1', 'a2', 'a3', 'b1', 'b2', 'c1']
    let state
    const picked = []
    for (let index = 0; index < pool.length; index++) {
      const result = drawHomeGalleryWork(pool, state, () => 0.999, (id) => id[0])
      state = result.state
      picked.push(result.id)
    }
    expect(new Set(picked)).toEqual(new Set(pool))
    expect(picked.slice(1).every((id, i) => id[0] !== picked[i][0])).toBe(true)
  })

  it('损坏的持久化状态不能把未知、重复或已删除作品混入当前轮', () => {
    const key = [...ids].sort().join('|')
    for (const remaining of [['unknown'], ['three', 'three'], ['one'], 'bad']) {
      const next = drawHomeGalleryWork(ids, { poolKey: key, lastId: 'one', remaining }, () => 0.42)
      expect(next.id).not.toBe('one')
      expect(new Set([next.id, ...next.state.remaining])).toEqual(new Set(ids))
    }
    expect(drawHomeGalleryWork(['classic', null, {}, 'https://other'], {}).id).toBe('')
    const first = drawHomeGalleryWork(['one', 'one'])
    expect(drawHomeGalleryWork(['one'], first.state).id).toBe('one')
  })
})
