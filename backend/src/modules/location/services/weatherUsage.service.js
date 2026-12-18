import { getBusinessDate } from '#utils/businessDate.js'
import { AmapWeatherUsage } from '../models/AmapWeatherUsage.js'

export const MAX_WEATHER_CALLS_PER_DAY = 80
export const MAX_MANUAL_REFRESHES_PER_DAY = 30
const MANUAL_CITY_COOLDOWN_MS = 5 * 60 * 1000

function rejected(code, message, retryAt) {
  return Object.assign(new Error(message), { code, retryAt, statusCode: 503 })
}

/**
 * 原子写入当前业务日的高德天气调用预算，跨请求与服务重启共享。
 * @param {{city?: string, manual?: boolean}} options 城市编码和是否用户主动刷新。
 * @returns {Promise<{manualAvailableAt?: string, remaining: number}>} 剩余调用数与手动刷新时间。
 * @throws {Error} 达到日上限或手动冷却时在发出上游请求前拒绝。
 */
export async function consumeWeatherCall({ city = '', manual = false } = {}) {
  const date = getBusinessDate()
  const now = new Date()
  const cutoff = new Date(now.getTime() - MANUAL_CITY_COOLDOWN_MS)
  const path = manual ? 'manualCities.' + city : ''
  let current = await AmapWeatherUsage.findById(date).lean()

  if (!current) {
    try {
      await AmapWeatherUsage.create({ _id: date })
    } catch (error) {
      if (error.code !== 11000) throw error
    }
    current = await AmapWeatherUsage.findById(date).lean()
  }

  if (current?.weatherCalls >= MAX_WEATHER_CALLS_PER_DAY) {
    throw rejected('DAILY_WEATHER_LIMIT', '今日天气查询已达上限，明天会自动恢复')
  }
  if (manual && current?.manualCalls >= MAX_MANUAL_REFRESHES_PER_DAY) {
    throw rejected('MANUAL_WEATHER_LIMIT', '今日手动刷新次数已达上限')
  }
  if (manual) {
    const last = current?.manualCities?.get?.(city) || current?.manualCities?.[city]
    if (last && now.getTime() - new Date(last).getTime() < MANUAL_CITY_COOLDOWN_MS) {
      throw rejected('MANUAL_WEATHER_COOLDOWN', '刚刷新过这个城市，请稍后再试',
        new Date(new Date(last).getTime() + MANUAL_CITY_COOLDOWN_MS).toISOString())
    }
  }

  const increments = { weatherCalls: 1 }
  if (manual) increments.manualCalls = 1
  const filter = {
    _id: date,
    weatherCalls: { $lt: MAX_WEATHER_CALLS_PER_DAY },
    ...(manual && {
      manualCalls: { $lt: MAX_MANUAL_REFRESHES_PER_DAY },
      $or: [{ [path]: { $exists: false } }, { [path]: { $lte: cutoff } }]
    })
  }
  const usage = await AmapWeatherUsage.findOneAndUpdate(filter, {
    $inc: increments,
    ...(manual && { $set: { [path]: now } })
  }, { returnDocument: 'after' }).lean()
  if (!usage) {
    current = await AmapWeatherUsage.findById(date).lean()
    if (current?.weatherCalls >= MAX_WEATHER_CALLS_PER_DAY) {
      throw rejected('DAILY_WEATHER_LIMIT', '今日天气查询已达上限，明天会自动恢复')
    }
    if (manual && current?.manualCalls >= MAX_MANUAL_REFRESHES_PER_DAY) {
      throw rejected('MANUAL_WEATHER_LIMIT', '今日手动刷新次数已达上限')
    }
    const last = current?.manualCities?.get?.(city) || current?.manualCities?.[city]
    if (manual && last) {
      throw rejected('MANUAL_WEATHER_COOLDOWN', '刚刷新过这个城市，请稍后再试',
        new Date(new Date(last).getTime() + MANUAL_CITY_COOLDOWN_MS).toISOString())
    }
    throw rejected('DAILY_WEATHER_LIMIT', '今日天气查询已达上限，明天会自动恢复')
  }

  return {
    remaining: Math.max(0, MAX_WEATHER_CALLS_PER_DAY - usage.weatherCalls),
    ...(manual && { manualAvailableAt: new Date(now.getTime() + MANUAL_CITY_COOLDOWN_MS).toISOString() })
  }
}
