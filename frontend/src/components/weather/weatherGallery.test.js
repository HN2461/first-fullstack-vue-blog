import { describe, expect, it } from 'vitest'
import { galleryFrom, galleryPayload, labels, placeName, resolveScenery, sceneryGroup, cropStyle } from './weatherGallery'

const weather = { landscape: 'rain', adcode: '330106', precipitation: 'rain' }
const prefs = { tint: true, scenery: { liked: [], hidden: [] } }

describe('天气图库匹配和取景', () => {
  it('23 张内置图和 12 组规则独立初始化，发送前清除显示用字段', () => {
    const config = galleryFrom()
    expect(config.works.length).toBe(23)
    expect(Object.keys(config.groups)).toEqual(Object.keys(labels))
    const ids = new Set(config.works.map(row => row.id))
    expect(Object.values(config.groups).flat().every(key => ids.has(key))).toBe(true)
    const data = galleryPayload(config)
    expect(data.works[0]).not.toHaveProperty('imageUrl')
    expect(data.works[0]).not.toHaveProperty('filename')
    expect(galleryFrom({ ...data, configured: true }).works[0].imageUrl).toBe(config.works[0].imageUrl)
    config.groups.rain.length = 0
    expect(resolveScenery(config, prefs, weather).items).toEqual([])
    expect(galleryFrom().groups.rain).toHaveLength(3)
  })

  it('优先同城、同省、其他地区，显式选择和隐藏优先于默认规则', () => {
    const config = galleryFrom()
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
    expect(resolveScenery(home, prefs, { ...weather, night: true }).items[0].id).toBe('west-lake')
    expect(resolveScenery(galleryFrom({ configured: true, works: [], groups: config.groups, playback: config.playback }), prefs, weather).items).toEqual([])
  })
})
