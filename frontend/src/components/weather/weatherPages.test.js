// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { routeLocationKey } from 'vue-router'
import Antd, { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { updateProfile } from '@/services/http'
import { getBrowserPosition } from './weather'
import { getWeather, getWeatherUsage, resolveCurrentCity } from '@/services/location'
import WeatherMapPage from '@/views/console/WeatherMapPage.vue'
import WeatherQuotaPage from '@/views/console/WeatherQuotaPage.vue'
import WeatherPreference from '@/views/console/ProfilePage/components/WeatherPreference.vue'
import { TOOL_CATALOG } from '@/views/console/ToolsPage/toolCatalog'

vi.mock('./weather', async original => ({ ...await original(), getBrowserPosition: vi.fn() }))
vi.mock('@/services/http', async original => ({ ...await original(), updateProfile: vi.fn(async data => data) }))
vi.mock('@/services/location', () => ({
  WEATHER_RESET_EVENT: 'weather-daily-reset',
  getDistricts: async () => [{ label: '北京市', value: '110000' }],
  getWeather: vi.fn(async city => ({
    adcode: city,
    city: '北京市',
    today: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()),
    forecastTime: '2026-12-20 08:00:00',
    forecastCheckedAt: Date.now(),
    days: [{
      date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()),
      dayweather: '晴',
      nightweather: '多云',
      daytemp: '18',
      nighttemp: '12'
    }]
  })),
  getWeatherUsage: vi.fn(async () => ({
    date: '2026-12-19', month: '2026-12',
    daily: { used: 5, remaining: 31, limit: 36, manualUsed: 1, manualLimit: 6 },
    monthly: { used: 12, limit: 1000, remaining: 988 }
  })),
  resetDailyWeatherUsage: vi.fn(),
  resolveCurrentCity: vi.fn(async () => ({ city: '110000', label: '北京市' })),
  findPlaces: async name => [{ name, location: name === '北京站' ? '116.4,39.9' : '116.5,39.9' }]
}))

let host
let app
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener() {}, removeListener() {} }))
  const style = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => style(element))
  vi.spyOn(message, 'success').mockImplementation(() => {})
  host = document.createElement('div')
  document.body.appendChild(host)
})
function mount(component, query = {}, props = {}) {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 'test', weather: { city: '' } }
  app = createApp({ render: () => h(component, props) })
  app.use(Antd).use(pinia)
  app.provide(routeLocationKey, { query })
  app.mount(host)
  return auth
}
afterEach(() => {
  app?.unmount()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('天气与地图、用量管理', () => {
  it('首次授权后只保存城市，不保存坐标', async () => {
    getBrowserPosition.mockResolvedValue({ latitude: 39.8, longitude: 116.4 })
    const auth = mount(WeatherMapPage)
    await vi.waitFor(() => expect(host.textContent).toContain('12° / 18°'))
    expect(auth.user.weather.city).toBe('110000')
    expect(JSON.stringify(updateProfile.mock.calls)).not.toContain('longitude')
    expect(resolveCurrentCity).toHaveBeenCalledTimes(1)
    host.querySelector('[aria-label="更新天气预报"]').click()
    await vi.waitFor(() => expect(getWeather).toHaveBeenCalledWith('110000', true))
  })
  it('拒绝后可手动选城市，重新打开不再自动弹出权限请求', async () => {
    getBrowserPosition.mockRejectedValue({ code: 'GEO_PERMISSION_DENIED' })
    mount(WeatherMapPage)
    await vi.waitFor(() => expect(host.textContent).toContain('未获得定位权限'))
    app.unmount()
    mount(WeatherMapPage)
    await nextTick()
    expect(host.querySelector('.city-picker')).toBeTruthy()
    expect(getBrowserPosition).toHaveBeenCalledTimes(1)
    expect(resolveCurrentCity).not.toHaveBeenCalled()
  })
  it('直接查看路线时不自动定位或获取天气，交换后丢弃旧结果', async () => {
    mount(WeatherMapPage, { view: 'route' })
    await vi.waitFor(() => expect(host.querySelectorAll('.fields input')).toHaveLength(2))
    host.querySelectorAll('.fields input').forEach((item, index) => {
      item.value = index ? '北京南站' : '北京站'
      item.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await nextTick()
    host.querySelector('.route-tool .ant-btn-primary').click()
    await vi.waitFor(() => expect(host.querySelector('.route-tool a')?.href).toContain('uri.amap.com/navigation'))
    host.querySelector('[aria-label="交换起终点"]').click()
    await nextTick()
    expect(host.querySelector('.route-tool a')).toBeNull()
    expect(getBrowserPosition).not.toHaveBeenCalled()
    expect(getWeather).not.toHaveBeenCalled()
  })
  it('用量页只读本地计数，原工具箱不再注册两个工具', async () => {
    mount(WeatherQuotaPage)
    await vi.waitFor(() => expect(host.textContent).toContain('12 / 1000'))
    expect(host.textContent).toContain('5 / 36')
    expect(getWeatherUsage).toHaveBeenCalledTimes(1)
    expect(getWeather).not.toHaveBeenCalled()
    expect(TOOL_CATALOG.some(tool => ['route', 'weather'].includes(tool.key))).toBe(false)
  })
  it('偏好中的单选、多选各自独占一个城市选择器列', () => {
    mount(WeatherPreference, {}, { value: { city: '', favorites: [] } })
    expect(host.querySelectorAll('.weather-settings > label > .city-picker .ant-select-selector')).toHaveLength(2)
  })
})
