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

/** 接收城市编码与手动刷新标志，返回实况及预报。仅合并在途请求，错误交给当前面板处理。 */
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
