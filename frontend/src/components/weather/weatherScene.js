import { forecastLabel, sky } from './weather'

// 高德覆盖的行政区采用北京时间。预报发布时间和设备时区都不能代表当前昼夜。
export function weatherDate(now) {
  return new Date(now + 8 * 3600000).toISOString().slice(0, 10)
}

export function forecastTemperature(raw) {
  if (raw == null || !String(raw).trim() || !Number.isFinite(Number(raw))) return '—'
  return String(Number(raw)).replace('-', '−') + '°C'
}

function rangeOf(day) {
  const low = forecastTemperature(day.nighttemp)
  const high = forecastTemperature(day.daytemp)
  if (low === '—' || high === '—') return '—'
  if (low === high) return high
  return Number(day.nighttemp) < Number(day.daytemp)
    ? low.slice(0, -2) + ' ~ ' + high
    : high.slice(0, -2) + ' ~ ' + low
}

/**
 * 用同一条日预报生成横条和详情所需的画面及文案。
 * @param {object} day 对应日期的昼夜预报。
 * @param {number} now 当前时间戳（毫秒），用于选择当地时段。
 * @returns {object|null} 无当日预报时不套用其他日期的场景，缺温度显示横线。
 */
export function weatherScene(day, now) {
  if (!day) return null
  const hour = new Date(now + 8 * 3600000).getUTCHours()
  const night = hour < 6 || hour >= 18
  const weather = night ? day.nightweather : day.dayweather
  if (!weather) return null
  const kind = sky(weather)
  let landscape = kind === 'wind' ? 'partly' : kind
  if (night && kind === 'sun') landscape = 'night'
  else if (night && ['cloud', 'partly', 'wind'].includes(kind)) landscape = 'night-cloud'
  else if ((hour === 6 || hour === 17) && ['sun', 'partly'].includes(kind)) landscape = 'dusk'
  return {
    landscape, night, weather,
    precipitation: kind === 'snow' ? 'snow' : ['rain', 'storm'].includes(kind) ? 'rain' : '',
    heavy: /大雨|大雪|暴|雷/.test(weather),
    label: night ? '夜间' + weather : day.nightweather ? forecastLabel(day) : weather,
    temperature: night ? forecastTemperature(day.nighttemp) : rangeOf(day)
  }
}
