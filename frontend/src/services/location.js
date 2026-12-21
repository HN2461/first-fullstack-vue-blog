import http from './http'

let districts
const pending = new Map()

/** 获取区划目录，无参数，返回可搜索的选项数组。失败后允许再次加载。 */
export function getDistricts() {
  districts ??= http.get('/api/location/districts').catch(error => {
    districts = null
    throw error
  })
  return districts
}

/** 无参数，返回已授权的天气风景与展示规则。权限或读取错误交给调用方重试，不触发高德查询。 */
export function getWeatherGallery() {
  return http.get('/api/location/weather-gallery')
}

/** 接收城市编码与手动刷新标志，返回逐日预报。仅合并在途请求，错误交给当前面板处理。 */
export function getWeather(city, refresh = false) {
  if (!pending.has(city)) {
    pending.set(city, http.post('/api/location/weather', { city, refresh }).finally(() => pending.delete(city)))
  }
  return pending.get(city)
}

/** 查询用户提交的地址，返回地点候选数组。无匹配返回空数组，网络错误向上传递。 */
export function findPlaces(address) {
  return http.post('/api/location/places', { address })
}

/** 接收本次授权取得的坐标，返回城市编码与名称；服务端不保留原始坐标。 */
export function resolveCurrentCity(position) {
  return http.post('/api/location/current-city', position)
}

// 用量刷新只读本站数据库，重置成功后让同一会话已打开的天气面板解除当日冷却。
export const WEATHER_RESET_EVENT = 'weather-daily-reset'

/** 读取本站今日及本月用量，无参数，未授权时返回权限错误。 */
export function getWeatherUsage() {
  return http.get('/api/location/usage')
}

/** 无参数，返回重置后的用量。失败不通知面板，月累计与高德账单不受影响。 */
export async function resetDailyWeatherUsage() {
  const usage = await http.post('/api/location/usage/reset-daily')
  window.dispatchEvent(new Event(WEATHER_RESET_EVENT))
  return usage
}
