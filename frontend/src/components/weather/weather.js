export const solarTermKey = Symbol('solarTerm')

export function weatherPreferences(saved) {
  return {
    city: '', mode: 'icon', tint: true, motion: true, trips: true, ...saved,
    sceneryChange: saved?.sceneryChange ?? saved?.motion !== false,
    scenery: { custom: false, liked: [], hidden: [], ...JSON.parse(JSON.stringify(saved?.scenery || {})) },
    favorites: [...(saved?.favorites || [])]
  }
}

// 使用气象站报告的当地时刻，避免设备时区不同把白天显示成夜晚。
export function sky(weather = '', time = '') {
  const hour = Number(time.slice(11, 13))
  const night = time && (hour < 6 || hour >= 18)
  if (/雷/.test(weather)) return 'storm'
  if (/雪|冰雹/.test(weather)) return 'snow'
  if (/雨/.test(weather)) return 'rain'
  if (/雾|霾|沙|尘/.test(weather)) return 'fog'
  if (/风/.test(weather)) return 'wind'
  if (weather === '晴') return night ? 'night' : 'sun'
  if (weather === '多云' && !night) return 'partly'
  return 'cloud'
}

export function forecastLabel(day) {
  if (!day) return ''
  return day.dayweather === day.nightweather ? day.dayweather : day.dayweather + '转' + day.nightweather
}

export function temperatureRange(day) {
  const temperatures = [Number(day.daytemp), Number(day.nighttemp)]
  if (!temperatures.every(Number.isFinite)) return '—'
  return Math.min(...temperatures) + '° / ' + Math.max(...temperatures) + '°'
}

export function weatherTip(report, term = '') {
  const day = report.days.find(row => row.date === report.today)
  const tomorrow = report.days.find(row => Date.parse(row.date) - Date.parse(report.today) === 86400000)
  const weather = day?.dayweather || ''
  const drop = Number(day?.daytemp) - Number(tomorrow?.daytemp)
  const notes = []
  if (term) notes.push('今日' + term + (term.includes('雪') && weather.includes('雪') ? '，恰逢落雪。' :
    term.includes('雨') && weather.includes('雨') ? '，恰逢一场雨。' : '。'))
  if (/雪/.test(weather + forecastLabel(day))) notes.push('路面可能湿滑，注意防滑。')
  else if (/雨/.test(weather + forecastLabel(day))) notes.push('今天有雨，出门记得带伞。')
  else if (Number(day?.daytemp) >= 35) notes.push('气温较高，注意防暑补水。')
  else if (Number(day?.daytemp) - Number(day?.nighttemp) >= 12) notes.push('昼夜温差大，带件外套。')
  if (drop >= 5) notes.push('明天白天气温下降 ' + drop + '°C，记得添衣。')
  return notes.join('')
}

export function routeUrl(from, to, mode) {
  if (!from || !to || from.location === to.location) return ''
  const point = item => item.location + ',' + item.name.replaceAll(',', '，')
  return 'https://uri.amap.com/navigation?' + new URLSearchParams({
    from: point(from), to: point(to), mode, src: 'KnowledgeOS', callnative: '1'
  })
}

/**
 * 在用户打开天气面板后读取一次浏览器位置，不开启后台追踪。
 * @param {Geolocation} geolocation 浏览器 Geolocation 能力。
 * @returns {Promise<{longitude:number,latitude:number}>} 仅保留换算城市所需的坐标。
 * @throws {Error} 浏览器不支持、用户拒绝、定位失败或超时。
 */
export function getBrowserPosition(geolocation = globalThis.navigator?.geolocation) {
  if (!geolocation?.getCurrentPosition) {
    return Promise.reject(Object.assign(new Error('此设备暂不支持浏览器定位'), { code: 'LOCATION_UNSUPPORTED' }))
  }
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(({ coords }) => {
      const longitude = Number(coords?.longitude)
      const latitude = Number(coords?.latitude)
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
          longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
        reject(Object.assign(new Error('浏览器返回了无效坐标'), { code: 'INVALID_POSITION' }))
        return
      }
      resolve({ longitude, latitude })
    }, error => {
      const reason = error?.code === 1 ? 'GEO_PERMISSION_DENIED'
        : error?.code === 3 ? 'GEO_TIMEOUT' : 'GEO_POSITION_UNAVAILABLE'
      reject(Object.assign(new Error('浏览器定位未完成'), { code: reason }))
    }, { maximumAge: 30 * 60 * 1000, timeout: 8000, enableHighAccuracy: false })
  })
}
