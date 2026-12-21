import request from 'supertest'
import { describe, it, vi, afterEach, beforeAll, beforeEach, afterAll, expect } from 'vitest'
import { createApp } from '../src/app.js'
import { getBusinessDate } from '#utils/businessDate.js'
import { getWeather, getDistricts, findPlaces, resolveCurrentCity, getGalleryScene, clearWeatherCooldowns } from '#modules/location/services/amap.service.js'
import { currentPositionSchema } from '#modules/location/validators/location.validator.js'
import { profileUpdateSchema } from '#modules/user/validators/profile.validator.js'
import { User } from '#modules/user/models/User.js'

vi.mock('#config/env', async importOriginal => {
  const { env } = await importOriginal()
  return { env: { ...env, amapKey: 'test-only' } }
})
vi.mock('#modules/location/services/weatherUsage.service.js', () => ({
  consumeWeatherCall: vi.fn(async ({ manual }) => ({
    remaining: 79, ...(manual && { manualAvailableAt: '2026-12-18T13:00:00.000Z' })
  })),
  consumeLocationCall: vi.fn(async () => ({ dailyRemaining: 35, monthlyRemaining: 999 })),
  getWeatherUsage: vi.fn(async () => ({})),
  resetDailyWeatherUsage: vi.fn(async () => ({}))
}))

function upstream(url) {
  const link = new URL(url)
  if (link.pathname.endsWith('/assistant/coordinate/convert')) {
    return { ok: true, json: async () => ({ status: '1', locations: '116.4,39.8' }) }
  }
  if (link.pathname.endsWith('/geocode/regeo')) {
    return { ok: true, json: async () => ({ status: '1', regeocode: { addressComponent: { adcode: '110101' } } }) }
  }
  const row = { city: '北京市', reporttime: getBusinessDate() + ' 12:00:00' }
  const nextDate = new Date(getBusinessDate() + 'T00:00:00Z')
  nextDate.setUTCDate(nextDate.getUTCDate() + 1)
  const tomorrow = nextDate.toISOString().slice(0, 10)
  const data = {
    status: '1',
    districts: [{ districts: [{ name: '北京市', level: 'province', adcode: '110000', districts: [
      { name: '市辖区', level: 'city', adcode: '110100', districts: [{ name: '东城区', level: 'district', adcode: '110101' }] }
    ] }] }],
    geocodes: [{ formatted_address: '北京南站', location: '116.4,39.8', level: '火车站', extra: 'skip' }]
  }
  if (link.searchParams.get('extensions') === 'base') data.lives = [{ ...row, weather: '雨', temperature: '0' }]
  else data.forecasts = [{ ...row, casts: [
    { date: '2000-01-01' },
    { date: getBusinessDate(), dayweather: '雨' },
    { date: tomorrow, dayweather: '晴' }
  ] }]
  return { ok: true, json: async () => data }
}

beforeAll(() => vi.stubGlobal('fetch', upstream))
beforeEach(() => vi.clearAllMocks())
afterAll(() => vi.unstubAllGlobals())
afterEach(() => vi.useRealTimers())

describe('高德天气与地点服务', () => {
  it('未登录不能访问天气、地址及区划接口', async () => {
    const app = createApp()
    await request(app).get('/api/location/districts').expect(401)
    await request(app).post('/api/location/weather').expect(401)
    await request(app).post('/api/location/places').expect(401)
    await request(app).post('/api/location/current-city').expect(401)
    await request(app).get('/api/location/usage').expect(401)
    await request(app).post('/api/location/usage/reset-daily').expect(401)
  })
  it('过滤虚拟区划，保留区县层级，地址只返回指定信息', async () => {
    expect(await getDistricts()).toEqual([{ value: '110000', label: '北京市' }, { value: '110101', label: '北京市 / 东城区' }])
    expect(await findPlaces('北京南站')).toEqual([{ name: '北京南站', location: '116.4,39.8', level: '火车站' }])
  })
  it('把浏览器 GPS 坐标转换为城市编码，不返回精确位置', async () => {
    const fetcher = vi.fn(upstream)
    vi.stubGlobal('fetch', fetcher)
    expect(currentPositionSchema.safeParse({ longitude: 116.4, latitude: 39.8 }).success).toBe(true)
    expect(currentPositionSchema.safeParse({ longitude: 181, latitude: 39.8 }).success).toBe(false)
    expect(await resolveCurrentCity({ longitude: 116.4000001, latitude: 39.8000001 }))
      .toEqual({ city: '110101', label: '北京市 / 东城区' })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('coordsys')).toBe('gps')
    expect(fetcher.mock.calls[1][0]).toContain('/geocode/regeo?')
  })
  it('并发合并、预报过滤、手动额度和缓存回退', async () => {
    vi.useFakeTimers()
    const fetcher = vi.fn(upstream)
    vi.stubGlobal('fetch', fetcher)
    const [report] = await Promise.all([getWeather('110000'), getWeather('110000')])
    expect(report.live).toBeUndefined()
    expect(report.days).toHaveLength(2)
    expect(report.forecastCheckedAt).toBeGreaterThan(0)
    expect(getGalleryScene('110000')).toBe('rain')
    expect(getGalleryScene('000000')).toBe('')
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('extensions')).toBe('all')
    const refreshed = await getWeather('110000', true)
    expect(refreshed.manualAvailableAt).toBeTruthy()
    clearWeatherCooldowns()
    expect((await getWeather('110000')).manualAvailableAt).toBe('')
    expect(fetcher).toHaveBeenCalledTimes(2)
    fetcher.mockRejectedValue(new Error('test-only'))
    vi.advanceTimersByTime(9 * 60 * 60 * 1000)
    await getWeather('110000')
    expect(fetcher).toHaveBeenCalledTimes(3)
    vi.advanceTimersByTime(3 * 60 * 60 * 1000)
    expect((await getWeather('110000')).stale).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(3)
    await expect(getWeather('110101')).rejects.toMatchObject({ code: 'LOCATION_UNAVAILABLE', message: '高德服务暂不可用，请稍后再试' })
  })
  it('预报失败时返回服务错误，不发起第二个天气请求', async () => {
    const fetcher = vi.fn(async () => ({ ok: false }))
    vi.stubGlobal('fetch', fetcher)
    await expect(getWeather('110102')).rejects.toMatchObject({ code: 'LOCATION_UNAVAILABLE' })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('偏好对旧用户默认不定位，拒绝无效城市和越界收藏', () => {
    const user = new User()
    expect(user.toSafeJSON({ permissions: {} }).weather).toMatchObject({ city: '', mode: 'icon' })
    expect(user.toSafeJSON().weather).toBeUndefined()
    const weather = { ...user.toSafeJSON({ permissions: {} }).weather, city: '110000' }
    expect(weather.sceneryChange).toBe(true)
    user.weather.motion = false
    expect(user.toSafeJSON({ permissions: {} }).weather.sceneryChange).toBe(false)
    user.weather.sceneryChange = true
    expect(user.toSafeJSON({ permissions: {} }).weather.sceneryChange).toBe(true)
    expect(profileUpdateSchema.parse({ weather: { ...weather, sceneryChange: false } }).weather.sceneryChange).toBe(false)
    expect(profileUpdateSchema.safeParse({ weather: { ...weather, sceneryChange: 'false' } }).success).toBe(false)
    expect(profileUpdateSchema.safeParse({ weather: { ...weather, sceneryChange: undefined } }).success).toBe(true)
    expect(profileUpdateSchema.safeParse({ weather }).success).toBe(true)
    expect(profileUpdateSchema.safeParse({ weather: { ...weather, city: '坏数据' } }).success).toBe(false)
    expect(profileUpdateSchema.safeParse({ weather: { ...weather, favorites: Array(5).fill('110000') } }).success).toBe(false)
  })
})
