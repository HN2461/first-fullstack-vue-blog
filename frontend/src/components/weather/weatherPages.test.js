// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, ref } from 'vue'
import { createPinia } from 'pinia'
import { routeLocationKey, routerKey } from 'vue-router'
import Antd, { message } from 'ant-design-vue'
import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'
import { updateProfile } from '@/services/http'
import { getBrowserPosition, solarTermKey, weatherPreferences } from './weather'
import { useWeatherScenery } from './useWeatherScenery'
import { galleryFrom } from './weatherGallery'
import { getWeather, getWeatherUsage, resolveCurrentCity } from '@/services/location'
import WeatherMapPage from '@/views/console/WeatherMapPage.vue'
import AdminStats from '@/views/admin/AdminStats/index.vue'
import WeatherQuotaPage from '@/views/console/WeatherQuotaPage.vue'
import WeatherPreference from '@/views/console/ProfilePage/components/WeatherPreference.vue'
import { TOOL_CATALOG } from '@/views/console/ToolsPage/toolCatalog'

vi.mock('./weather', async original => ({ ...await original(), getBrowserPosition: vi.fn() }))
vi.mock('@/services/admin', () => ({
  getAdminStats: async () => ({}),
  getAdminDashboardContext: async () => ({}),
  listRecentAdminAnnouncements: async () => [],
  listRecentAdminArticles: async () => []
}))
vi.mock('@/services/readingProgress', () => ({ listArticleReadingProgress: async () => ({ items: [] }) }))
vi.mock('@/services/http', async original => ({ ...await original(), updateProfile: vi.fn(async data => data) }))
vi.mock('@/services/location', () => ({
  WEATHER_RESET_EVENT: 'weather-daily-reset',
  getWeatherGallery: async () => ({ configured: false }),
  getDistricts: async () => [{ label: '北京市', value: '110000' }, { label: '上海市', value: '310000' }, { label: '浙江省 / 杭州市', value: '330100' }],
  getWeather: vi.fn(async city => ({
    adcode: city,
    city: ({ 110000: '北京市', 310000: '上海市', 330100: '杭州市' })[city],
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
function mount(component, query = {}, props = {}, width = 1280) {
  const pinia = createPinia()
  useAppStore(pinia).viewportWidth = width
  const auth = useAuthStore(pinia)
  auth.user = { id: 'test', weather: { city: '' } }
  app = createApp({ render: () => h(component, props) })
  app.use(Antd).use(pinia)
  app.provide(routeLocationKey, { query })
  app.provide(routerKey, { push: vi.fn() })
  app.provide(solarTermKey, ref('冬至'))
  app.mount(host)
  return auth
}
afterEach(() => {
  app?.unmount()
  vi.useRealTimers()
  host.remove()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('天气与地图、用量管理', () => {
  it('使用配置的停留与过渡时长，暂停后可手动切换，失效图片不会继续展示', async () => {
    vi.useFakeTimers()
    const pending = []
    vi.stubGlobal('Image', class { constructor() { pending.push(this) } })
    const gallery = ref(galleryFrom())
    // 固定为三张，第三张失效时才能验证回到第一张的行为。
    gallery.value.groups.rain = ['canal', 'west-lake', 'valley']
    Object.assign(gallery.value.playback, { stay: 7, transition: 2, direction: 'left' })
    let view
    app = createApp({
      setup() {
        view = useWeatherScenery(ref({ landscape: 'rain' }), ref(weatherPreferences()), gallery)
        return () => null
      }
    })
    app.mount(host)
    await nextTick()
    vi.advanceTimersByTime(6999)
    expect(pending).toHaveLength(0)
    vi.advanceTimersByTime(1)
    pending[0].onload()
    expect(view.value.nextItem.id).toBe('west-lake')
    vi.advanceTimersByTime(1999)
    expect(view.value.item.id).toBe('canal')
    vi.advanceTimersByTime(1)
    expect(view.value.item.id).toBe('west-lake')
    view.value.pause()
    await nextTick()
    vi.advanceTimersByTime(20000)
    expect(pending).toHaveLength(1)
    view.value.next()
    pending[1].onload()
    expect(view.value.item.id).toBe('valley')
    view.value.onError(view.value.photo)
    await nextTick()
    expect(view.value.count).toBe(2)
    expect(view.value.item.id).toBe('canal')
  })

  it('横条查看照片地点，收藏只保存编号并可以隐藏', async () => {
    const auth = mount(AdminStats)
    auth.user.weather = weatherPreferences({ city: '110000' })
    auth.user.permissions = { menuPaths: ['/console', '/console/weather-map'] }
    await vi.waitFor(() => expect(host.querySelector('.scenery-controls button')).toBeTruthy())
    host.querySelector('.scenery-controls button').click()
    const info = () => document.querySelector('.scenery-info')
    await vi.waitFor(() => expect(info()?.textContent).toContain('图中地点'))
    expect(info().textContent).not.toContain('管理这张风景')
    info().querySelector('button').click()
    await vi.waitFor(() => expect(auth.user.weather.scenery.liked).toHaveLength(1))
    const id = auth.user.weather.scenery.liked[0]
    expect(JSON.stringify(updateProfile.mock.calls)).not.toContain('.webp')
    info().querySelectorAll('button')[1].click()
    await vi.waitFor(() => expect(auth.user.weather.scenery.hidden).toEqual([id]))
    expect(auth.user.weather.scenery.liked).toEqual([])
  })

  it('切景在图片就绪后渐显，关闭、隐藏、加载失败或减少动态效果时不继续替换', async () => {
    vi.useFakeTimers()
    const pending = []
    vi.stubGlobal('Image', class { constructor() { pending.push(this) } })
    const media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }
    vi.stubGlobal('matchMedia', () => media)
    const prefs = ref(weatherPreferences({ motion: false, sceneryChange: true }))
    const sky = ref({ landscape: 'rain', precipitation: 'rain' })
    let scene
    app = createApp({
      setup() {
        scene = useWeatherScenery(sky, prefs)
        return () => null
      }
    })
    app.mount(host)
    await nextTick()
    const original = scene.value.photo
    expect(original).toContain('canal.webp')
    vi.advanceTimersByTime(18000)
    expect(scene.value.incoming).toBe('')
    pending[0].onerror()
    vi.advanceTimersByTime(18000)
    pending[1].onload()
    expect(scene.value.photo).toBe(original)
    expect(scene.value.incoming).toBe(pending[1].src)
    vi.advanceTimersByTime(6000)
    expect(scene.value.photo).toBe(pending[1].src)
    expect(scene.value.incoming).toBe('')
    vi.advanceTimersByTime(18000)
    prefs.value.sceneryChange = false
    await nextTick()
    expect(pending[2].onload).toBeNull()
    expect(scene.value.photo).toBe(original)
    media.matches = true
    media.addEventListener.mock.calls[0][1]()
    prefs.value.sceneryChange = true
    await nextTick()
    vi.advanceTimersByTime(40000)
    expect(pending).toHaveLength(3)
    media.matches = false
    media.addEventListener.mock.calls[0][1]()
    await nextTick()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()
    vi.advanceTimersByTime(40000)
    expect(pending).toHaveLength(3)
  })

  it.each([1440, 375])('宽度 %i 时在欢迎栏打开预报弹窗，节气和已加载的数据保持可用', async width => {
    const auth = mount(AdminStats, {}, {}, width)
    auth.user.weather = weatherPreferences({ city: '110000', mode: 'temperature' })
    await nextTick()
    expect(host.querySelector('.welcome-weather')).toBeNull()
    expect(getWeather).not.toHaveBeenCalled()

    auth.user.permissions = { menuPaths: ['/console', '/console/weather-map'] }
    const trigger = () => host.querySelector('.weather-summary .welcome-weather')
    await vi.waitFor(() => expect(trigger()?.textContent).toContain('°C'))
    expect(host.querySelector('.weather-scene.moving .photo')?.getAttribute('src')).toBeTruthy()
    trigger().click()
    await vi.waitFor(() => expect(document.querySelector('.ant-modal .weather-report')?.textContent).toContain('今日冬至'))
    expect(document.querySelector('.ant-modal table')?.textContent).toContain('白天夜间')
    expect(document.querySelector('.ant-modal .photo').src).toBe(host.querySelector('.weather-scene .photo').src)
    expect(getWeather).toHaveBeenCalledTimes(1)
    expect(getBrowserPosition).not.toHaveBeenCalled()

    auth.user.weather = weatherPreferences({ city: '110000', mode: 'icon', tint: false, motion: false })
    await nextTick()
    expect(trigger().querySelector('.sky')).toBeTruthy()
    expect(trigger().querySelector('.moving, .weather-colored')).toBeNull()
    expect(trigger().textContent).not.toContain('°C')
    expect(document.querySelector('.weather-scene')).toBeNull()
    expect(document.querySelector('.ant-modal .weather-report.weather-colored')).toBeNull()
    auth.user.weather.mode = 'off'
    await nextTick()
    expect(trigger()).toBeNull()
    expect(getWeather).toHaveBeenCalledTimes(1)
  })

  it('下拉列表和弹窗共享临时城市，迟到响应不会串城，仅显式保存才修改常用城市', async () => {
    const auth = mount(AdminStats)
    auth.user.weather = weatherPreferences({ city: '110000', favorites: ['110000', '310000', '330100'] })
    auth.user.permissions = { menuPaths: ['/console', '/console/weather-map'] }
    await vi.waitFor(() => expect(host.querySelector('.switch-city')?.textContent).toContain('北京市'))
    host.querySelector('.switch-city').click()
    const buttons = () => document.querySelectorAll('.city-list button[aria-pressed]')
    await vi.waitFor(() => expect(buttons()).toHaveLength(3))
    expect(getWeather).toHaveBeenCalledTimes(1)
    let release
    getWeather.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    buttons()[1].click()
    await nextTick()
    expect(host.querySelector('.weather-scene')).toBeNull()
    host.querySelector('.welcome-weather').click()
    await vi.waitFor(() => expect(document.querySelectorAll('.saved-cities button')).toHaveLength(3))
    document.querySelectorAll('.saved-cities button')[2].click()
    await vi.waitFor(() => expect(document.querySelector('.ant-modal .summary')?.textContent).toContain('杭州市'))
    release({ adcode: '310000', city: '上海市', days: [] })
    await nextTick()
    expect(host.querySelector('.switch-city').textContent).toContain('杭州市')
    expect(updateProfile).not.toHaveBeenCalled()
    expect(auth.user.weather.city).toBe('110000')
    document.querySelector('.weather-actions .ant-btn-primary').click()
    await vi.waitFor(() => expect(auth.user.weather.city).toBe('330100'))
    expect(getWeather).toHaveBeenCalledTimes(3)
    expect(getBrowserPosition).not.toHaveBeenCalled()
  })

  it('欢迎栏预览实时反映实景、动效及显示模式，不定位或查询天气', async () => {
    const value = reactive(weatherPreferences({ mode: 'temperature' }))
    mount(WeatherPreference, {}, { value })
    const sample = host.querySelector('.weather-sample')
    await vi.waitFor(() => expect(sample.textContent).toContain('9 ~ 16°C'))
    expect(sample.querySelector('.weather-scene.moving .rain')).toBeTruthy()
    host.querySelector('[aria-label="风景缓慢切换"]').click()
    await nextTick()
    expect(value.sceneryChange).toBe(false)
    expect(sample.querySelector('.weather-scene.moving .rain')).toBeTruthy()
    host.querySelector('[aria-label="天气实景背景"]').click()
    host.querySelector('[aria-label="天气动效"]').click()
    await nextTick()
    expect(sample.querySelector('.weather-scene, .moving')).toBeNull()
    value.mode = 'off'
    await nextTick()
    expect(sample.textContent).toContain('已隐藏')
    expect(getBrowserPosition).not.toHaveBeenCalled()
    expect(getWeather).not.toHaveBeenCalled()
  })

  it('个人风景弹窗取消不改变表单，完成后仅提交本人隐藏和喜欢的编号', async () => {
    const value = reactive(weatherPreferences())
    mount(WeatherPreference, {}, { value })
    const button = text => [...document.querySelectorAll('button')].find(item => item.textContent.replace(/\s/g, '') === text)
    await vi.waitFor(() => expect(button('自定义风景与切换效果')).toBeTruthy())
    button('自定义风景与切换效果').click()
    await vi.waitFor(() => expect(button('喜欢')).toBeTruthy())
    button('喜欢').click()
    await nextTick()
    button('取消').click()
    await nextTick()
    expect(value.scenery.liked).toEqual([])
    button('自定义风景与切换效果').click()
    await vi.waitFor(() => expect(button('不再显示')).toBeTruthy())
    button('不再显示').click()
    await nextTick()
    button('完成').click()
    await nextTick()
    expect(value.scenery.hidden).toEqual(['west-lake'])
    expect(value.scenery.liked).toEqual([])
    expect(updateProfile).not.toHaveBeenCalled()
  })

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
