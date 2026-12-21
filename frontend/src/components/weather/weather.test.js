import { describe, expect, it, vi } from 'vitest'
import { forecastLabel, getBrowserPosition, routeUrl, sky, temperatureRange, weatherTip } from './weather'
import { forecastTemperature, weatherDate, weatherScene } from './weatherScene'

describe('气象与出行提示', () => {
  it('北京时间决定使用哪一段预报，黄昏只在晴朗或多云时显示', () => {
    const day = { dayweather: '晴', nightweather: '大雪', daytemp: '-9', nighttemp: '-18' }
    const at = hour => Date.parse('2026-12-21T' + hour + ':00:00+08:00')
    expect(weatherDate(at('00'))).toBe('2026-12-21')
    expect(weatherScene(day, at('10'))).toMatchObject({ landscape: 'sun', temperature: '−18 ~ −9°C', label: '晴转大雪' })
    expect(weatherScene(day, at('17')).landscape).toBe('dusk')
    expect(weatherScene(day, at('18'))).toMatchObject({ landscape: 'snow', label: '夜间大雪', temperature: '−18°C', heavy: true })
    expect(weatherScene({ ...day, dayweather: '雷雨' }, at('17')).precipitation).toBe('rain')
    expect(weatherScene(null, at('12'))).toBeNull()
    expect(forecastTemperature('0')).toBe('0°C')
    expect(forecastTemperature('')).toBe('—')
    expect(forecastTemperature(null)).toBe('—')
  })
  it('根据观测时刻区分昼夜，雷雨和雨夹雪优先分类', () => {
    expect(sky('晴', '2026-12-18 08:00:00')).toBe('sun')
    expect(sky('晴', '2026-12-18 22:00:00')).toBe('night')
    expect(sky('雷阵雨')).toBe('storm')
    expect(sky('雨夹雪')).toBe('snow')
  })
  it('按日期对齐降温提示，保留零度和节气信息', () => {
    const day = { date: '2026-12-18', dayweather: '阴', nightweather: '小雪', daytemp: '0', nighttemp: '-5' }
    expect(temperatureRange(day)).toBe('-5° / 0°')
    expect(forecastLabel(day)).toBe('阴转小雪')
    const report = { today: day.date, days: [day, { date: '2026-12-19', daytemp: '-8' }] }
    expect(weatherTip(report, '冬至')).toBe('今日冬至。路面可能湿滑，注意防滑。明天白天气温下降 8°C，记得添衣。')
    expect(weatherTip({ ...report, days: [] })).toBe('')
  })
  it('地名中的分隔符不改变高德路线参数，同坐标不生成路线', () => {
    const start = { location: '116,39', name: 'A&B,站' }
    expect(routeUrl(start, start, 'bus')).toBe('')
    const url = new URL(routeUrl(start, { location: '117,40', name: '目的地' }, 'walk'))
    expect(url.searchParams.get('from')).toBe('116,39,A&B，站')
    expect(url.searchParams.get('mode')).toBe('walk')
  })
  it('首次定位只读取低精度缓存坐标，并把浏览器拒绝转成可恢复错误', async () => {
    const geolocation = { getCurrentPosition: vi.fn(success => success({ coords: { longitude: 116.4, latitude: 39.8 } })) }
    await expect(getBrowserPosition(geolocation)).resolves.toEqual({ longitude: 116.4, latitude: 39.8 })
    expect(geolocation.getCurrentPosition.mock.calls[0][2]).toEqual({
      maximumAge: 30 * 60 * 1000, timeout: 8000, enableHighAccuracy: false
    })
    const denied = { getCurrentPosition: vi.fn((success, failure) => failure({ code: 1 })) }
    await expect(getBrowserPosition(denied)).rejects.toMatchObject({ code: 'GEO_PERMISSION_DENIED' })
  })
})
