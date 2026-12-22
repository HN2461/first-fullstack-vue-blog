import { Router } from 'express'
import { requireAuth, requireMenuAccess, requireSuperAdmin } from '#middlewares/auth.js'
import { ok, fail } from '#utils/apiResponse.js'
import { asyncHandler } from '#utils/asyncHandler.js'
import { findPlaces, getDistricts, getWeather, resolveCurrentCity, clearWeatherCooldowns } from '../services/amap.service.js'
import { weatherQuerySchema, placeQuerySchema, currentPositionSchema } from '../validators/location.validator.js'
import { getWeatherUsage, resetDailyWeatherUsage } from '../services/weatherUsage.service.js'
import { getWeatherGallery } from '#modules/settings/services/weatherGallery.service.js'

export const locationRouter = Router()
const windows = new Map()

locationRouter.use(requireAuth, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  const id = String(req.user._id)
  const now = Date.now()
  const counter = windows.get(id)
  if (!counter || now >= counter.until) {
    for (const [key, row] of windows) if (now >= row.until) windows.delete(key)
    windows.set(id, { count: 1, until: now + 60000 })
  } else if (++counter.count > 30) {
    return res.status(429).json(fail('查询过于频繁，请稍后再试', 'LOCATION_RATE_LIMIT'))
  }
  next()
})

/** 读取可用风景与默认规则，无参数，无天气菜单权限返回 403，不调用高德。 */
locationRouter.get('/weather-gallery', requireMenuAccess('/console/weather-map'), asyncHandler(async (_req, res) => {
  res.json(ok(await getWeatherGallery()))
}))

/** 获取区划选项，无参数，返回城市与区县数组。上游不可用时返回 503。 */
locationRouter.get('/districts', requireMenuAccess('/console/weather-map'), asyncHandler(async (_req, res) => {
  res.json(ok(await getDistricts()))
}))

/** 根据 city 和可选 refresh 查询预报，区划非法返回 400，服务不可用返回 503。 */
locationRouter.post('/weather', requireMenuAccess('/console/weather-map'), asyncHandler(async (req, res) => {
  const input = weatherQuerySchema.safeParse(req.body)
  if (!input.success) return res.status(400).json(fail('请选择城市或区县', 'INVALID_CITY'))
  const { city, refresh } = input.data
  const districts = await getDistricts()
  if (!districts.some(row => row.value === city)) return res.status(400).json(fail('暂不支持该地区', 'INVALID_CITY'))
  res.json(ok(await getWeather(city, refresh)))
}))

/** 通过请求体 address 查询候选地址，避免访问日志记录地址。未授权天气与地图菜单返回 403，输入非法返回 400。 */
locationRouter.post('/places', requireMenuAccess('/console/weather-map'), asyncHandler(async (req, res) => {
  const input = placeQuerySchema.safeParse(req.body)
  if (!input.success) return res.status(400).json(fail('请填写城市和详细地点', 'INVALID_ADDRESS'))
  res.json(ok(await findPlaces(input.data.address)))
}))

/** 用一次定位的 longitude、latitude 反查城市编码和名称。坐标非法返回 400，不保存位置。 */
locationRouter.post('/current-city', requireMenuAccess('/console/weather-map'), asyncHandler(async (req, res) => {
  const input = currentPositionSchema.safeParse(req.body)
  if (!input.success) return res.status(400).json(fail('定位坐标不正确', 'INVALID_POSITION'))
  res.json(ok(await resolveCurrentCity(input.data)))
}))

/** 无需参数，返回本站当日和当月高德用量及剩余额度。无用量菜单权限时返回 403。 */
locationRouter.get('/usage', requireMenuAccess('/console/weather-quota'), asyncHandler(async (_req, res) => {
  res.json(ok(await getWeatherUsage()))
}))

/** 无需参数，重置本站今日计数和冷却并返回最新用量。月累计不变，仅有用量菜单权限的超级管理员可操作，其他账号返回 403。 */
locationRouter.post('/usage/reset-daily', requireMenuAccess('/console/weather-quota'), requireSuperAdmin, asyncHandler(async (_req, res) => {
  const usage = await resetDailyWeatherUsage()
  clearWeatherCooldowns()
  res.json(ok(usage, '当日计数已重置，本月计数保持不变'))
}))
