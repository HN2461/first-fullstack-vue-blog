import { env } from '#config/env'
import { getBusinessDate } from '#utils/businessDate.js'
import { consumeLocationCall, consumeWeatherCall } from './weatherUsage.service.js'

const minute = 60000
const hour = 60 * minute
const AUTO_REFRESH_MS = 8 * hour
const cache = new Map()
const pending = new Map()

function unavailable(code = 'LOCATION_UNAVAILABLE', message = '高德服务暂不可用，请稍后再试', retryAt = '') {
  return Object.assign(new Error(message), { code, statusCode: 503, retryAt })
}

// 上游地址包含密钥，禁止把原始请求、网络异常或第三方错误正文放进日志和接口响应。
async function query(path, params, options = {}) {
  if (!env.amapKey) throw unavailable('LOCATION_UNCONFIGURED', '尚未配置高德 Web 服务')
  const usage = path === 'weather/weatherInfo'
    ? await consumeWeatherCall({ city: params.city, manual: options.manual === true })
    : await consumeLocationCall()
  try {
    const search = new URLSearchParams({ ...params, key: env.amapKey })
    const response = await fetch('https://restapi.amap.com/v3/' + path + '?' + search, {
      signal: AbortSignal.timeout(6500),
      redirect: 'error'
    })
    if (response.ok) {
      const data = await response.json()
      if (data.status === '1') return { data, usage }
    }
  } catch {
    throw unavailable()
  }
  throw unavailable()
}

// 限流只阻止新的上游请求。不要将限额状态写入天气缓存，重置或跨日后可立即重试。
function cached(key, ttl, maxAge, load, refresh = false, failureBackoff = minute) {
  const entry = cache.get(key)
  const age = Date.now() - (entry?.time || 0)
  if (pending.has(key)) return pending.get(key)
  if (entry?.value && age < ttl && !refresh) return Promise.resolve(entry)
  if (entry?.retryAt > Date.now()) {
    if (entry.value && age < maxAge) return Promise.resolve({ ...entry, stale: true })
    return Promise.reject(entry.error)
  }
  const request = Promise.resolve().then(load).then(result => {
    const next = {
      value: result?.value ?? result,
      time: Date.now(),
      manualAvailableAt: result?.manualAvailableAt || entry?.manualAvailableAt || ''
    }
    cache.set(key, next)
    return next
  }).catch(error => {
    // 五分钟冷却和日、月预算由数据库负责；只有网络或上游故障才需要短暂退避。
    if (error.statusCode !== 429) {
      cache.set(key, { ...entry, error, retryAt: Date.now() + failureBackoff })
    }
    if (entry?.value && age < maxAge) {
      return { ...entry, stale: true, error, manualAvailableAt: error.retryAt || entry.manualAvailableAt }
    }
    throw error
  }).finally(() => {
    pending.delete(key)
    if (cache.size > 512) cache.delete(cache.keys().next().value)
  })
  pending.set(key, request)
  return request
}

/** 重置当日计数后清除内存中的冷却提示。无参数和返回值，保留有效天气以免重复计费。 */
export function clearWeatherCooldowns() {
  for (const entry of cache.values()) entry.manualAvailableAt = ''
}

/**
 * 按参考城市编码读取已缓存的画廊场景，访客访问永远不会发起高德请求。
 * @returns {string} 没有对应当日预报或缓存过期时返回空字符串，沿用普通轮播。
 */
export function getGalleryScene(city) {
  const entry = cache.get('all' + city)
  if (!entry?.value || Date.now() - entry.time >= AUTO_REFRESH_MS) return ''
  const weather = entry.value.days.find(day => day.date === getBusinessDate())?.dayweather || ''
  if (/雪/.test(weather)) return 'snow'
  if (/雨/.test(weather)) return 'rain'
  if (/晴/.test(weather)) return 'balloon'
  return 'bamboo'
}

/**
 * 获取可搜索城市及区县，无参数。返回编码与完整层级名称，直辖市跳过虚拟市辖区。
 * 上游出错时允许短期复用旧目录，没有可用数据则抛出服务异常。
 */
export async function getDistricts() {
  const result = await cached('districts', 24 * 60 * minute, 7 * 24 * 60 * minute, async () => {
    const { data } = await query('config/district', { keywords: '100000', subdistrict: 3 })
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

function weatherForecast(city, refresh) {
  return cached('all' + city, AUTO_REFRESH_MS, 24 * hour, async () => {
    const { data, usage } = await query('weather/weatherInfo', { city, extensions: 'all' }, {
      manual: refresh
    })
    const forecast = data.forecasts?.[0]
    if (!forecast?.city || !forecast.reporttime || !forecast.casts?.length) throw unavailable()
    return {
      city: forecast.city,
      time: forecast.reporttime,
      days: forecast.casts.map(({ date, dayweather, nightweather, daytemp, nighttemp }) =>
        ({ date, dayweather, nightweather, daytemp, nighttemp })),
      manualAvailableAt: usage.manualAvailableAt || ''
    }
  }, refresh, 4 * hour)
}

/**
 * 按六位行政区编码读取预报。天气页面只发一次 extensions=all 请求，不额外获取实况。
 * 预报缓存 8 小时，与高德每天数次的预报发布时间大致对齐。
 * @param {string} city 已由区划目录核验的行政区编码。
 * @param {boolean} refresh 仅用户主动操作时提前更新预报。
 * @returns {Promise<object>} 天气、本站取数时间、数据源发布时间及额度状态。
 * @throws {Error} 无缓存、上游或全局额度都不可用时返回脱敏服务错误。
 */
export async function getWeather(city, refresh = false) {
  const result = await weatherForecast(city, refresh)
  const forecast = result.value
  const today = getBusinessDate()
  const days = forecast.days.filter(day => day.date >= today)
  if (!days.length) throw unavailable()
  return {
    city: forecast.city,
    adcode: city,
    today,
    days,
    forecastTime: forecast.time,
    forecastCheckedAt: result.time,
    manualAvailableAt: result.manualAvailableAt || '',
    manualLimitReached: result.error?.code === 'MANUAL_WEATHER_LIMIT',
    dailyLimitReached: result.error?.code === 'DAILY_API_LIMIT',
    monthlyLimitReached: result.error?.code === 'MONTHLY_API_LIMIT',
    stale: result.stale === true
  }
}

/**
 * 解析用户主动提交的地址，返回有限数量的候选坐标和完整地址供确认。
 * @param {string} address 城市与地点名称。地址不缓存，找不到结果时返回空数组。
 * @returns {Promise<Array>} 上游故障时抛出脱敏服务异常。
 */
export async function findPlaces(address) {
  const { data } = await query('geocode/geo', { address })
  return (data.geocodes || []).filter(item => item.formatted_address && /^\d+(\.\d+)?,\d+(\.\d+)?$/.test(item.location))
    .slice(0, 8).map(item => ({ name: item.formatted_address, location: item.location, level: item.level }))
}

/**
 * 将一次性的浏览器 GPS 坐标转换为高德坐标后，反查并核对可用行政区。
 * 原始位置只在当前请求内使用，不缓存、不写入数据库，也不写入应用日志。
 * @param {{longitude:number,latitude:number}} position 浏览器返回的 WGS-84 经纬度。
 * @returns {Promise<{city:string,label:string}>} 六位行政区编码及可读层级名称。
 * @throws {Error} 上游不可用或坐标无法映射到支持地区时返回脱敏服务异常。
 */
export async function resolveCurrentCity({ longitude, latitude }) {
  const gps = longitude.toFixed(6) + ',' + latitude.toFixed(6)
  const { data: converted } = await query('assistant/coordinate/convert', { locations: gps, coordsys: 'gps' })
  const location = typeof converted.locations === 'string' ? converted.locations.split(';')[0] : ''
  if (!location || !/^\d+(\.\d+)?,\d+(\.\d+)?$/.test(location)) throw unavailable()
  const point = location.split(',').map(part => Number(part).toFixed(6)).join(',')
  const { data: result } = await query('geocode/regeo', { location: point, extensions: 'base', radius: 1000 })
  const adcode = result.regeocode?.addressComponent?.adcode
  if (!/^\d{6}$/.test(String(adcode || ''))) {
    throw unavailable('LOCATION_CITY_UNRESOLVED', '无法识别当前位置所属城市')
  }
  const city = (await getDistricts()).find(item => item.value === adcode)
  if (!city) throw unavailable('LOCATION_CITY_UNRESOLVED', '当前地区暂不支持天气查询')
  return { city: city.value, label: city.label }
}
