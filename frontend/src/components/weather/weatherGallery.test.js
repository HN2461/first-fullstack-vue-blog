import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { galleryFrom, galleryPayload, labels, placeName, resolveScenery, sceneryGroup, cropStyle } from './weatherGallery'

const weather = { landscape: 'rain', adcode: '330106', precipitation: 'rain' }
const prefs = { tint: true, scenery: { liked: [], hidden: [] } }

describe('天气图库匹配和取景', () => {
  it('至少 53 张内置照片均有独立的 WebP 原件，12 组天气均新增了可用照片', () => {
    const { works, groups } = galleryFrom()
    expect(works.length).toBeGreaterThanOrEqual(53)
    const ids = new Set(works.map(row => row.id))
    expect(ids.size).toBe(works.length)
    const hashes = new Set()
    for (const row of works) {
      expect(row.imageUrl).toContain(row.id + '.webp')
      const bytes = readFileSync(new URL('../../assets/weather/' + row.filename, import.meta.url))
      expect(bytes.toString('ascii', 8, 12)).toBe('WEBP')
      expect(bytes.length).toBe(row.size)
      hashes.add(createHash('sha256').update(bytes).digest('hex'))
    }
    expect(hashes.size).toBe(works.length)
    expect(Object.keys(groups)).toHaveLength(12)
    expect(Object.keys(groups)).toEqual(Object.keys(labels))
    expect(new Set(Object.values(groups).flat())).toEqual(ids)
    for (const [key, list] of Object.entries(groups)) {
      // 原图库晨昏组有 4 张，其他各组有 3 张，同一照片可跨组复用。
      expect(list.length).toBeGreaterThan(key === 'dusk' ? 4 : 3)
      expect(new Set(list).size).toBe(list.length)
    }
  })

  it('内置图和分组规则独立初始化，发送前清除显示用字段', () => {
    const config = galleryFrom()
    const data = galleryPayload(config)
    expect(data.works[0]).not.toHaveProperty('imageUrl')
    expect(data.works[0]).not.toHaveProperty('filename')
    expect(galleryFrom({ ...data, configured: true }).works[0].imageUrl).toBe(config.works[0].imageUrl)
    const rain = [...config.groups.rain]
    config.groups.rain.length = 0
    expect(resolveScenery(config, prefs, weather).items).toEqual([])
    expect(galleryFrom().groups.rain).toEqual(rain)
  })

  it('优先同城、同省、其他地区，显式选择和隐藏优先于默认规则', () => {
    const config = galleryFrom()
    config.groups.rain = ['canal', 'west-lake', 'valley']
    const pick = (custom = prefs) => resolveScenery(config, custom, weather).items.map(x => x.id)
    expect(pick()).toEqual(['canal', 'west-lake', 'valley'])
    config.playback.localFirst = true
    expect(pick()[0]).toBe('west-lake')
    config.works.find(row => row.id === 'valley').adcode = '330200'
    expect(pick()).toEqual(['west-lake', 'valley', 'canal'])
    const personal = { tint: true, scenery: { custom: true, playback: { ...config.playback, mode: 'fixed', fixedId: 'bridge' } } }
    expect(pick(personal)).toEqual(['bridge'])
    personal.scenery.hidden = ['bridge', 'west-lake']
    expect(pick(personal)).toEqual(['valley', 'canal'])
    config.works.find(row => row.id === 'valley').enabled = false
    expect(pick(personal)).toEqual(['canal'])
    config.playback.mode = 'off'
    expect(pick(personal)).toEqual([])
  })

  it('个人选图按指定顺序，失效文件不复活，取景坐标与模板独立', () => {
    const config = galleryFrom()
    config.playback.mode = 'selected'
    config.playback.selectedIds = ['bridge', 'mist']
    expect(resolveScenery(config, prefs, weather).items.map(row => row.id)).toEqual(['bridge', 'mist'])
    const row = config.works.find(r => r.id === 'mist')
    row.mobile.zoom = 160
    expect(cropStyle(row.mobile).transform).toBe('scale(1.6)')
    expect(cropStyle(row.desktop).transform).toBe('scale(1)')
    expect(placeName(row)).toBe('四川省')
    expect(sceneryGroup({ ...weather, night: true }, true)).toBe('night-rain')
    expect(sceneryGroup({ ...weather, night: true }, false)).toBe('rain')
    const home = galleryFrom()
    home.playback.localFirst = true
    home.groups.rain = ['canal', 'west-lake', 'valley']
    home.groups['night-rain'] = ['bridge', 'oriental-pearl', 'bund']
    expect(resolveScenery(home, prefs, { ...weather, night: true }).items[0].id).toBe('west-lake')
    expect(resolveScenery(galleryFrom({ configured: true, works: [], groups: config.groups, playback: config.playback }), prefs, weather).items).toEqual([])
  })
})
