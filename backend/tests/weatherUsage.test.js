import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AmapWeatherUsage } from '#modules/location/models/AmapWeatherUsage.js'
import { consumeWeatherCall } from '#modules/location/services/weatherUsage.service.js'
import { getBusinessDate } from '#utils/businessDate.js'
import { connectTestDatabase, disconnectTestDatabase } from './helpers/testDatabase.js'

describe('高德天气日配额', () => {
  beforeAll(connectTestDatabase)
  beforeEach(async () => {
    await AmapWeatherUsage.deleteMany({})
  })
  afterEach(() => vi.useRealTimers())
  afterAll(disconnectTestDatabase)

  it('跨城市、并发调用和服务重启共用每日 80 次上限', async () => {
    const results = await Promise.all(Array.from({ length: 80 }, (_, index) =>
      consumeWeatherCall({ city: String(110000 + index) })))
    expect(results).toHaveLength(80)
    await expect(consumeWeatherCall({ city: '110000' })).rejects.toMatchObject({ code: 'DAILY_WEATHER_LIMIT' })
    expect((await AmapWeatherUsage.findById(getBusinessDate()))?.weatherCalls).toBe(80)
  })

  it('手动刷新按城市五分钟冷却且每日最多 30 次', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-18T02:00:00.000Z'))
    await consumeWeatherCall({ city: '110000', manual: true })
    await expect(consumeWeatherCall({ city: '110000', manual: true }))
      .rejects.toMatchObject({ code: 'MANUAL_WEATHER_COOLDOWN' })
    for (let index = 1; index < 30; index++) {
      await consumeWeatherCall({ city: String(110000 + index), manual: true })
    }
    await expect(consumeWeatherCall({ city: '120000', manual: true }))
      .rejects.toMatchObject({ code: 'MANUAL_WEATHER_LIMIT' })
    const row = await AmapWeatherUsage.findById('2026-12-18').lean()
    expect(row.manualCalls).toBe(30)
    expect(row.weatherCalls).toBe(30)
  })
})
