import { env } from '#config/env'
import { getBusinessDate } from '#utils/businessDate.js'
import { consumeWeatherCall } from './weatherUsage.service.js'

const minute = 60000
const hour = 60 * minute
const AUTO_REFRESH_MS = 8 * hour
const cache = new Map()
const pending = new Map()

function unavailable(code = 'LOCATION_UNAVAILABLE', message = '高德服务暂不可用，请稍后再试', retryAt = '') {
  return Object.assign(new Error(message), { code, statusCode: 503, retryAt })
}

// 上游地址包含密钥，禁止把原始请求、网络异常或第三方错误正文放进日志和接口响应。
async function query(path, params) {
  if (!env.amapKey) throw unavailable('LOCATION_UNCONFIGURED', '尚未配置高德 Web 服务')
  try {
    const search = new URLSearchParams({ ...params, key: env.amapKey })
    const response = await fetch('https://restapi.amap.com/v3/' + path + '?' + search, {
      signal: AbortSignal.timeout(6500),
      redirect: 'error'
    })
    if (response.ok) {
      const data = await response.json()
      if (data.status === '1') return data
    }
  } catch {
    throw unavailable()
  }
  throw unavailable()
}

// 同城市的不同入口共享在途请求，调用额度由 MongoDB 日计数器跨进程管理。
function cached(key, ttl, maxAge, load, refresh = false) {
  const entry = cache.get(key)
  const age = Date.now() - (entry?.time || 0)
  if (entry?.value && age < ttl && !refresh) {
    return Promise.resolve({
      value: entry.value, stale: false, checkedAt: entry.time,
      manualAvailableAt: entry.manualAvailableAt || '', manualLimitReached: entry.manualLimitReached === true,
      dailyLimitReached: entry.dailyLimitReached === true
    })
  }
  if (pending.has(key)) return pending.get(key)
  if (entry?.retryAt > Date.now()) {
    if (entry.value && age < maxAge) {
      return Promise.resolve({
        value: entry.value, stale: age >= ttl, checkedAt: entry.time,
        manualAvailableAt: entry.manualAvailableAt || '', manualLimitReached: entry.manualLimitReached === true,
        dailyLimitReached: entry.dailyLimitReached === true
      })
    }
    return Promise.reject(entry.error)
  }
  const request = Promise.resolve().then(load).then(result => {
    const value = result?.value ?? result
    const next = {
      time: Date.now(), value,
      manualAvailableAt: result?.manualAvailableAt || entry?.manualAvailableAt || '',
      manualLimitReached: false
    }
    cache.set(key, next)
    return {
      value, stale: false, checkedAt: next.time,
      manualAvailableAt: next.manualAvailableAt, manualLimitReached: false
    }
  }).catch(error => {
    const next = {
      ...entry, error, retryAt: Date.now() + minute,
      manualAvailableAt: error.retryAt || entry?.manualAvailableAt || '',
      manualLimitReached: error.code === 'MANUAL_WEATHER_LIMIT',
      dailyLimitReached: error.code === 'DAILY_WEATHER_LIMIT'
    }
    cache.set(key, next)
    if (entry?.value && age < maxAge) {
      return {
        value: entry.value, stale: age >= ttl, checkedAt: entry.time,
        manualAvailableAt: next.manualAvailableAt, manualLimitReached: next.manualLimitReached,
        dailyLimitReached: next.dailyLimitReached === true
      }
    }
    throw error
  }).finally(() => {
    pending.delete(key)
    if (cache.size > 512) cache.delete(cache.keys().next().value)
  })
  pending.set(key, request)
  return request
}

/**
 * 获取可搜索城市及区县，无参数。返回编码与完整层级名称，直辖市跳过虚拟市辖区。
 * 上游出错时允许短期复用旧目录，没有可用数据则抛出服务异常。
 */
export async function getDistricts() {
  const result = await cached('districts', 24 * 60 * minute, 7 * 24 * 60 * minute, async () => {
    const data = await query('config/district', { keywords: '100000', subdistrict: 3 })
    const options = new Map()
    function visit(node, parents = []) {
      if (!node || node.level === 'street') return
      const hidden = ['市辖区', '县', '省直辖县级行政区划', '自治区直辖县级行政区划'].includes(node.name)
      const names = hidden ? parents : [...parents, node.name]
      if (!hidden && (node.level !== 'province' || /市$|特别行政区$/.test(node.name))) {
        options.set(node.adcode, { value: node.adcode, label: names.join(' / ') })
      }
      for (const child of node.districts || []) visit(child, names)
    }
    for (const province of data.districts?.[0]?.districts || []) visit(province)
    if (!options.size) throw unavailable()
    return [...options.values()]
  })
  return result.value
}

function weatherPart(city, kind, refresh) {
  const live = kind === 'base'
  return cached(kind + city, AUTO_REFRESH_MS, live ? 24 * hour : 48 * hour, async () => {
    const usage = await consumeWeatherCall({ city, manual: live && refresh })
    const data = await query('weather/weatherInfo', { city, extensions: kind })
    const row = live ? data.lives?.[0] : data.forecasts?.[0]
    if (!row?.city || !row.reporttime) throw unavailable()
    if (live) {
      const { weather, temperature, humidity, winddirection, windpower } = row
      if (!weather || !/^-?\d+(\.\d+)?$/.test(temperature)) throw unavailable()
      return {
        value: { city: row.city, time: row.reporttime, weather, temperature, humidity, winddirection, windpower },
        manualAvailableAt: usage.manualAvailableAt || ''
      }
    }
    if (!row.casts?.length) throw unavailable()
    return {
      city: row.city, time: row.reporttime,
      days: row.casts.map(({ date, dayweather, nightweather, daytemp, nighttemp }) =>
        ({ date, dayweather, nightweather, daytemp, nighttemp }))
    }
  }, refresh)
}

/**
 * 按六位行政区编码读取实况与预报。自动缓存八小时；手动刷新使用独立的日额度和冷却。
 * @param {string} city 已由区划目录核验的行政区编码。
 * @param {boolean} refresh 仅用户主动操作时提前更新实况。
 * @returns {Promise<object>} 天气、本站取数时间、数据源发布时间及额度状态。
 * @throws {Error} 无缓存、上游或全局额度都不可用时返回脱敏服务错误。
 */
export async function getWeather(city, refresh = false) {
  const [now, forecast] = await Promise.allSettled([weatherPart(city, 'base', refresh), weatherPart(city, 'all', false)])
  const live = now.value?.value
  const outlook = forecast.value?.value
  const today = getBusinessDate()
  const days = outlook?.days.filter(day => day.date >= today) || []
  if (!live && !days.length) throw now.reason || unavailable()
  return {
    city: live?.city || outlook.city, adcode: city, today, live: live || null, days,
    forecastTime: outlook?.time || '',
    liveCheckedAt: now.value?.checkedAt || null,
    forecastCheckedAt: forecast.value?.checkedAt || null,
    manualAvailableAt: now.value?.manualAvailableAt || '',
    manualLimitReached: now.value?.manualLimitReached === true,
    dailyLimitReached: now.value?.dailyLimitReached === true,
    stale: Boolean(now.value?.stale || forecast.value?.stale)
  }
}

/**
 * 为随机画廊获取公开参考城市的场景提示。仅返回场景名，缺失缓存时后台预热，绝不阻塞首页。
 * @param {string} city 管理员单独设定的区划码，空值关闭联动。
 * @returns {string} 未命中或上游失败时为空字符串。
 */
export function getGalleryScene(city) {
  if (!city) return ''
  const entry = cache.get('base' + city)
  if (!entry || Date.now() - entry.time >= AUTO_REFRESH_MS) {
    weatherPart(city, 'base', false).catch(() => {})
  }
  if (!entry?.value || Date.now() - entry.time >= 24 * hour) return ''
  const weather = entry.value.weather
  if (/雪/.test(weather)) return 'snow'
  if (/雨/.test(weather)) return 'rain'
  if (/晴/.test(weather)) return 'balloon'
  return 'bamboo'
}

/**
 * 解析用户主动提交的地址，返回有限数量的候选坐标和完整地址供确认。
 * @param {string} address 城市与地点名称。地址不缓存，找不到结果时返回空数组。
 * @returns {Promise<Array>} 上游故障时抛出脱敏服务异常。
 */
export async function findPlaces(address) {
  const data = await query('geocode/geo', { address })
  return (data.geocodes || []).filter(item => item.formatted_address && /^\d+(\.\d+)?,\d+(\.\d+)?$/.test(item.location))
    .slice(0, 8).map(item => ({ name: item.formatted_address, location: item.location, level: item.level }))
}
