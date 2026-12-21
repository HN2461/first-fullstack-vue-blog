import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { getBusinessDate } from '#utils/businessDate.js'
import { AmapWeatherUsage } from '#modules/location/models/AmapWeatherUsage.js'
import {
  consumeLocationCall,
  consumeWeatherCall,
  getWeatherUsage,
  resetDailyWeatherUsage,
  AMAP_REFERENCE_MONTHLY_QUOTAS,
  AMAP_STANDARD_PRICE_PER_10K,
  MAX_MANUAL_REFRESHES_PER_DAY,
  MAX_PROVIDER_CALLS_PER_DAY,
  MAX_PROVIDER_CALLS_PER_MONTH
} from '#modules/location/services/weatherUsage.service.js'
import { connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

describe('高德 API 本地配额', () => {
  const today = getBusinessDate()
  const month = today.slice(0, 7)
  beforeAll(connectTestDatabase)
  beforeEach(async () => { await AmapWeatherUsage.deleteMany({}) })
  afterAll(disconnectTestDatabase)

  it('天气和地图共享每日上限，并按服务类型显示用量', async () => {
    const results = await Promise.all(Array.from({ length: MAX_PROVIDER_CALLS_PER_DAY }, (_, index) =>
      index % 2 ? consumeWeatherCall({ city: String(110000 + index) }) : consumeLocationCall()))
    expect(results).toHaveLength(MAX_PROVIDER_CALLS_PER_DAY)
    await expect(consumeLocationCall()).rejects.toMatchObject({ code: 'DAILY_API_LIMIT' })
    const usage = await getWeatherUsage()
    expect(usage.daily).toMatchObject({
      used: MAX_PROVIDER_CALLS_PER_DAY,
      weatherCalls: 18,
      locationCalls: 18,
      remaining: 0
    })
    expect(usage.monthly.used).toBe(MAX_PROVIDER_CALLS_PER_DAY)
    expect(usage.monthly.estimatedStandardCost).toBe(0.108)
    expect(AMAP_STANDARD_PRICE_PER_10K).toBe(30)
    expect(AMAP_REFERENCE_MONTHLY_QUOTAS).toEqual({ weather: 5000, location: 150000 })
  })

  it('手动天气刷新另有每日上限和同城市冷却', async () => {
    await consumeWeatherCall({ city: '110000', manual: true })
    await expect(consumeWeatherCall({ city: '110000', manual: true }))
      .rejects.toMatchObject({ code: 'MANUAL_WEATHER_COOLDOWN' })
    for (let index = 1; index < MAX_MANUAL_REFRESHES_PER_DAY; index++) {
      await consumeWeatherCall({ city: String(110000 + index), manual: true })
    }
    await expect(consumeWeatherCall({ city: '120000', manual: true }))
      .rejects.toMatchObject({ code: 'MANUAL_WEATHER_LIMIT' })
    const usage = await getWeatherUsage()
    expect(usage.daily.manualUsed).toBe(MAX_MANUAL_REFRESHES_PER_DAY)
    expect(usage.monthly.used).toBe(MAX_MANUAL_REFRESHES_PER_DAY)
  })

  it('重置只清零当日天气、地点用量及刷新冷却', async () => {
    await consumeWeatherCall({ city: '110000' })
    await consumeLocationCall()
    await consumeWeatherCall({ city: '110000', manual: true })
    const before = await getWeatherUsage()
    const after = await resetDailyWeatherUsage()
    expect(after.daily.used).toBe(0)
    expect(after.daily.weatherCalls).toBe(0)
    expect(after.daily.locationCalls).toBe(0)
    expect(after.daily.manualUsed).toBe(0)
    expect(after.daily.resetAt).toBeTruthy()
    expect(after.monthly.used).toBe(before.monthly.used)
    await consumeWeatherCall({ city: '110000', manual: true })
    expect((await getWeatherUsage()).monthly.used).toBe(before.monthly.used + 1)
  })

  it('初始化本月统计时接续历史每日账单记录', async () => {
    // 直接写入升级前的文档形状，避开新版模型为新记录补充的默认值。
    await AmapWeatherUsage.collection.insertOne({ _id: today, weatherCalls: 2, locationCalls: 1, manualCalls: 0 })
    const usage = await getWeatherUsage()
    expect(usage.monthly).toMatchObject({ used: 3, weatherCalls: 2, locationCalls: 1 })
    expect((await AmapWeatherUsage.findById('month:' + month).lean()).weatherCalls).toBe(2)
  })

  it('首次重置也接续旧版日记录，避免月用量被抹去', async () => {
    await AmapWeatherUsage.collection.insertOne({ _id: today, weatherCalls: 7, manualCalls: 1 })
    const usage = await resetDailyWeatherUsage()
    expect(usage.daily.used).toBe(0)
    expect(usage.monthly.used).toBe(7)
  })

  it('月上限阻止所有 AMap 查询继续计入，日重置不能绕过月限额', async () => {
    await AmapWeatherUsage.create({
      _id: 'month:' + month,
      period: 'month',
      month,
      weatherCalls: MAX_PROVIDER_CALLS_PER_MONTH - 1
    })
    await consumeLocationCall()
    await expect(consumeWeatherCall({ city: '110000' })).rejects.toMatchObject({ code: 'MONTHLY_API_LIMIT' })
    await resetDailyWeatherUsage()
    await expect(consumeLocationCall()).rejects.toMatchObject({ code: 'MONTHLY_API_LIMIT' })
    expect((await getWeatherUsage()).monthly.used).toBe(MAX_PROVIDER_CALLS_PER_MONTH)
  })
})
