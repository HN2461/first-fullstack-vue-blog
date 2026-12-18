import { describe, expect, it } from 'vitest'
import { forecastLabel, routeUrl, sky, temperatureRange, weatherTip } from './weather'

describe('气象与出行提示', () => {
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
})
