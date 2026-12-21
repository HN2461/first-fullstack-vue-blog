import { getBusinessDate } from '#utils/businessDate.js'
import { AmapWeatherUsage } from '../models/AmapWeatherUsage.js'

export const MAX_PROVIDER_CALLS_PER_DAY = 36
export const MAX_PROVIDER_CALLS_PER_MONTH = 1000
export const MAX_MANUAL_REFRESHES_PER_DAY = 6
// 高德公开定价页的个人认证开发者非商业参考配额，免费优惠自注册认证起有效一年。
export const AMAP_REFERENCE_MONTHLY_QUOTAS = Object.freeze({ weather: 5000, location: 150000 })
export const AMAP_STANDARD_PRICE_PER_10K = 30
const MANUAL_CITY_COOLDOWN_MS = 5 * 60 * 1000

function rejected(code, message, retryAt = '') {
  return Object.assign(new Error(message), { code, retryAt, statusCode: 429 })
}

function periodIds(date = getBusinessDate()) {
  const month = date.slice(0, 7)
  return { date, month, dayId: date, monthId: 'month:' + month }
}

function total(row) {
  return (row?.weatherCalls || 0) + (row?.locationCalls || 0)
}

async function ensureUsage(id, period, month) {
  let row = await AmapWeatherUsage.findById(id).lean()
  if (row) return row

  let counters = { weatherCalls: 0, locationCalls: 0, manualCalls: 0 }
  if (period === 'month') {
    const prefix = '^' + month + '-\\d{2}$'
    const prior = await AmapWeatherUsage.aggregate([
      { $match: { _id: { $regex: prefix }, $or: [{ period: 'day' }, { period: { $exists: false } }] } },
      { $group: {
        _id: null,
        weatherCalls: { $sum: { $ifNull: ['$weatherCalls', 0] } },
        locationCalls: { $sum: { $ifNull: ['$locationCalls', 0] } },
        manualCalls: { $sum: { $ifNull: ['$manualCalls', 0] } }
      } }
    ])
    counters = {
      weatherCalls: prior[0]?.weatherCalls || 0,
      locationCalls: prior[0]?.locationCalls || 0,
      manualCalls: prior[0]?.manualCalls || 0
    }
  }

  try {
    row = await AmapWeatherUsage.create({
      _id: id,
      period,
      month,
      ...counters
    })
  } catch (error) {
    if (error.code !== 11000) throw error
    row = await AmapWeatherUsage.findById(id).lean()
  }
  return row?.toObject?.() || row
}

async function consumeProviderCall(group, { city = '', manual = false } = {}) {
  const { month, dayId, monthId } = periodIds()
  const now = new Date()
  const cutoff = new Date(now.getTime() - MANUAL_CITY_COOLDOWN_MS)
  const monthRow = await ensureUsage(monthId, 'month', month)
  const dayRow = await ensureUsage(dayId, 'day', month)

  if (total(monthRow) >= MAX_PROVIDER_CALLS_PER_MONTH) {
    throw rejected('MONTHLY_API_LIMIT', '本站本月高德 API 请求额度已用完')
  }
  if (total(dayRow) >= MAX_PROVIDER_CALLS_PER_DAY) {
    throw rejected('DAILY_API_LIMIT', '本站今日高德 API 请求额度已用完，明日恢复')
  }
  if (manual && dayRow.manualCalls >= MAX_MANUAL_REFRESHES_PER_DAY) {
    throw rejected('MANUAL_WEATHER_LIMIT', '今日手动刷新次数已用完')
  }
  if (manual) {
    const last = dayRow.manualCities?.get?.(city) || dayRow.manualCities?.[city]
    if (last && now.getTime() - new Date(last).getTime() < MANUAL_CITY_COOLDOWN_MS) {
      throw rejected('MANUAL_WEATHER_COOLDOWN', '该城市刚刷新过，请稍后再试',
        new Date(new Date(last).getTime() + MANUAL_CITY_COOLDOWN_MS).toISOString())
    }
  }

  const field = group + 'Calls'
  const monthlyTotalLimit = { $expr: { $lt: [
    { $add: [{ $ifNull: ['$weatherCalls', 0] }, { $ifNull: ['$locationCalls', 0] }] },
    MAX_PROVIDER_CALLS_PER_MONTH
  ] } }
  const monthRecord = await AmapWeatherUsage.findOneAndUpdate({
    _id: monthId, ...monthlyTotalLimit
  }, { $inc: { [field]: 1 } }, { returnDocument: 'after' }).lean()
  if (!monthRecord) throw rejected('MONTHLY_API_LIMIT', '本站本月高德 API 请求额度已用完')

  const dailyFilter = {
    _id: dayId,
    $expr: { $lt: [
      { $add: [{ $ifNull: ['$weatherCalls', 0] }, { $ifNull: ['$locationCalls', 0] }] },
      MAX_PROVIDER_CALLS_PER_DAY
    ] },
    ...(manual && {
      manualCalls: { $lt: MAX_MANUAL_REFRESHES_PER_DAY },
      $or: [
        { ['manualCities.' + city]: { $exists: false } },
        { ['manualCities.' + city]: { $lte: cutoff } }
      ]
    })
  }
  const increments = { [field]: 1, ...(manual && { manualCalls: 1 }) }
  const dailyRecord = await AmapWeatherUsage.findOneAndUpdate(dailyFilter, {
    $inc: increments,
    $set: {
      lastRequestAt: now,
      ...(manual && { ['manualCities.' + city]: now })
    }
  }, { returnDocument: 'after' }).lean()

  if (!dailyRecord) {
    await AmapWeatherUsage.updateOne({ _id: monthId }, { $inc: { [field]: -1 } })
    const current = await AmapWeatherUsage.findById(dayId).lean()
    if (total(current) >= MAX_PROVIDER_CALLS_PER_DAY) {
      throw rejected('DAILY_API_LIMIT', '本站今日高德 API 请求额度已用完，明日恢复')
    }
    if (manual && current?.manualCalls >= MAX_MANUAL_REFRESHES_PER_DAY) {
      throw rejected('MANUAL_WEATHER_LIMIT', '今日手动刷新次数已用完')
    }
    const last = current?.manualCities?.get?.(city) || current?.manualCities?.[city]
    if (manual && last) {
      throw rejected('MANUAL_WEATHER_COOLDOWN', '该城市刚刷新过，请稍后再试',
        new Date(new Date(last).getTime() + MANUAL_CITY_COOLDOWN_MS).toISOString())
    }
    throw rejected('DAILY_API_LIMIT', '本站今日高德 API 请求额度已用完，明日恢复')
  }

  return {
    dailyRemaining: Math.max(0, MAX_PROVIDER_CALLS_PER_DAY - total(dailyRecord)),
    monthlyRemaining: Math.max(0, MAX_PROVIDER_CALLS_PER_MONTH - total(monthRecord)),
    ...(manual && { manualAvailableAt: new Date(now.getTime() + MANUAL_CITY_COOLDOWN_MS).toISOString() })
  }
}

/**
 * 占用一次天气服务额度，自动与手动请求使用同一每日和每月总上限。
 * @param {{city?:string,manual?:boolean}} options 城市编码与是否手动刷新。
 * @returns {Promise<{dailyRemaining:number,monthlyRemaining:number,manualAvailableAt?:string}>} 扣除本次请求后的剩余次数。
 * @throws {Error} 达到手动、日或月限额时在请求高德前拒绝。
 */
export function consumeWeatherCall(options = {}) {
  return consumeProviderCall('weather', options)
}

/**
 * 占用一次地点、坐标转换或逆地理编码服务额度。
 * @returns {Promise<{dailyRemaining:number,monthlyRemaining:number}>} 扣除本次请求后的剩余次数。
 * @throws {Error} 达到日或月限额时在请求高德前拒绝。
 */
export function consumeLocationCall() {
  return consumeProviderCall('location')
}

/**
 * 查看本日及本月天气与地点 API 总请求数和分类计数。
 * @returns {Promise<object>} 已使用、剩余、上限、最近请求和最近重置时间。
 */
export async function getWeatherUsage() {
  const { date, month, dayId, monthId } = periodIds()
  const [daily, monthly] = await Promise.all([
    ensureUsage(dayId, 'day', month),
    ensureUsage(monthId, 'month', month)
  ])
  return {
    date,
    month,
    daily: {
      used: total(daily),
      weatherCalls: daily.weatherCalls || 0,
      locationCalls: daily.locationCalls || 0,
      limit: MAX_PROVIDER_CALLS_PER_DAY,
      remaining: Math.max(0, MAX_PROVIDER_CALLS_PER_DAY - total(daily)),
      manualUsed: daily.manualCalls || 0,
      manualLimit: MAX_MANUAL_REFRESHES_PER_DAY,
      manualRemaining: Math.max(0, MAX_MANUAL_REFRESHES_PER_DAY - (daily.manualCalls || 0)),
      lastRequestAt: daily.lastRequestAt || daily.lastWeatherAt || null,
      resetAt: daily.resetAt || null
    },
    monthly: {
      used: total(monthly),
      weatherCalls: monthly.weatherCalls,
      locationCalls: monthly.locationCalls,
      limit: MAX_PROVIDER_CALLS_PER_MONTH,
      remaining: Math.max(0, MAX_PROVIDER_CALLS_PER_MONTH - total(monthly)),
      estimatedStandardCost: Number((total(monthly) * AMAP_STANDARD_PRICE_PER_10K / 10000).toFixed(3))
    },
    amapReference: {
      weatherMonthlyQuota: AMAP_REFERENCE_MONTHLY_QUOTAS.weather,
      locationMonthlyQuota: AMAP_REFERENCE_MONTHLY_QUOTAS.location,
      standardPricePer10K: AMAP_STANDARD_PRICE_PER_10K,
      checkedOn: getBusinessDate()
    }
  }
}

/**
 * 重置当天所有 AMap API 本地用量与天气手动冷却，不修改月累计。
 * @returns {Promise<object>} 重置后的当日和本月用量。
 */
export async function resetDailyWeatherUsage() {
  const { month, dayId, monthId } = periodIds()
  // 升级后的首次操作也可能是重置，先接续旧版日记录，避免清掉月累计的基数。
  await ensureUsage(monthId, 'month', month)
  await ensureUsage(dayId, 'day', month)
  await AmapWeatherUsage.updateOne({ _id: dayId }, {
    $set: {
      period: 'day',
      month,
      weatherCalls: 0,
      locationCalls: 0,
      manualCalls: 0,
      manualCities: {},
      resetAt: new Date()
    }
  })
  return getWeatherUsage()
}
