import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, effectScope, h, nextTick, reactive } from 'vue'
import { renderToString } from '@vue/server-renderer'
import Antd from 'ant-design-vue'
import { useMediaDownloadStore } from '@/stores/mediaDownload'
import { useMediaUploadStore } from '@/stores/mediaUpload'
import MediaTransferCenter from '@/components/media-upload/MediaTransferCenter.vue'
import FestivalCountdownPanel from '@/components/festival/FestivalCountdownPanel.vue'
import FestivalEffectHost from '@/components/festival/FestivalEffectHost.vue'
import { getFestivalEffectState } from '@/services/http'
import ConsoleHeaderActions from './ConsoleHeaderActions.vue'

// 服务端渲染检查入口顺序，操作逻辑直接使用组件和真实传输队列，无需启动浏览器。
const fixture = vi.hoisted(() => ({ auth: null, app: null, push: vi.fn() }))
vi.mock('vue', async original => ({
  ...await original(),
  useSSRContext: () => ({ modules: new Set() }),
  onBeforeUnmount: vi.fn(),
  onMounted: vi.fn(),
  onUnmounted: vi.fn()
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/console/articles' }),
  useRouter: () => ({ push: fixture.push })
}))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => fixture.auth }))
vi.mock('@/stores/app', () => ({ useAppStore: () => fixture.app }))
vi.mock('@/components/NotificationBell.vue', () => ({ default: { render: () => h('button', { 'aria-label': '公告与消息' }) } }))
vi.mock('@/components/weather/TripWeather.vue', () => ({ default: {} }))
vi.mock('@/services/http', () => ({ getFestivalEffectState: vi.fn() }))
vi.mock('@/services/public', () => ({ getPublicFestivalCalendar: vi.fn() }))
vi.mock('@/services/mediaUpload', () => ({}))

let scope, pinia, header, uploads, downloads
const permissions = new Set()
const setup = (component, props = {}) => scope.run(() => component.setup(props, { expose: vi.fn(), emit: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  permissions.clear()
  fixture.auth = reactive({
    user: { id: 'owner', username: '测试用户' },
    canAccessPath: path => permissions.has(path),
    logout: vi.fn()
  })
  fixture.app = reactive({
    viewportWidth: 1440, isMobile: false, userThemePreference: 'dark',
    setUserThemePreference: vi.fn(), resetToSiteDefault: vi.fn()
  })
  pinia = createPinia()
  setActivePinia(pinia)
  scope = effectScope()
  uploads = useMediaUploadStore()
  downloads = useMediaDownloadStore()
  header = setup(ConsoleHeaderActions)
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function renderHeader() {
  const app = createSSRApp(ConsoleHeaderActions)
  app.use(Antd).use(pinia)
  return renderToString(app)
}

describe('控制台右侧工具', () => {
  it('桌面按搜索、新建、日历、通知、账号排列，门户和主题移出常驻工具', async () => {
    permissions.add('/console/memos')
    const html = await renderHeader()
    const order = ['全文检索', '快速新建', 'festival-countdown-action', '公告与消息', '打开用户菜单'].map(label => html.indexOf(label))
    expect(order.every(index => index >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(html).toContain('lucide-square-pen')
    expect(html).not.toMatch(/门户首页|切换深色模式|切换浅色模式/)
  })

  it('传输任务出现时日历与通知仍然相邻，未获新建权限时不显示铅笔', async () => {
    downloads.$patch({ running: true, state: 'active', tasks: [{ status: 'downloading' }] })
    const html = await renderHeader()
    expect(html).toMatch(/全文检索.*transfer-center-trigger.*festival-countdown-action.*公告与消息/s)
    expect(html).not.toContain('lucide-square-pen')
  })

  it('窄屏优先保留日历，没权限新建时搜索直接可达', async () => {
    fixture.app.viewportWidth = 320
    fixture.app.isMobile = true
    const html = await renderHeader()
    expect(html).toContain('festival-countdown-action')
    expect(html).toContain('全文检索')
    expect(html).not.toMatch(/更多操作|快速新建/)
    permissions.add('/console/memos')
    const compact = await renderHeader()
    expect(compact).toMatch(/更多操作.*festival-countdown-action.*公告与消息/s)
    expect(compact).not.toContain('lucide-square-pen')
  })

  it('仅开放获准的创建动作，保留备忘录创建参数', () => {
    permissions.add('/console/memos')
    expect(header.createActions.value.map(item => item.key)).toEqual(['memo'])
    header.handleQuickAction({ key: 'article' })
    expect(fixture.push).not.toHaveBeenCalled()
    header.handleQuickAction({ key: 'memo' })
    expect(fixture.push).toHaveBeenCalledWith({ path: '/console/memos', query: { create: '1' } })
  })

  it('头像菜单支持回门户和跟随站点主题，未知操作不会退出', async () => {
    await header.handleProfileAction({ key: 'home' })
    await header.handleProfileAction({ key: 'theme-default' })
    await header.handleProfileAction({ key: 'unknown' })
    expect(fixture.push).toHaveBeenCalledWith('/')
    expect(fixture.app.setUserThemePreference).toHaveBeenCalledWith('default')
    expect(fixture.auth.logout).not.toHaveBeenCalled()
  })

  it('日历蓝点只提示今天的重要日期，同日的普通节气不遮挡个人提醒', () => {
    const props = reactive({ schedule: [{ daysUntil: 0, type: 'solar-term', name: '冬至' }], history: [] })
    const panel = setup(FestivalCountdownPanel, props)
    expect(panel.todayReminder.value).toBeUndefined()
    props.schedule.push({ daysUntil: 1, type: 'personal', name: '出行' })
    expect(panel.todayReminder.value).toBeUndefined()
    props.schedule[1].daysUntil = 0
    expect(panel.tooltipTitle.value).toBe('出行 · 今天')
    props.schedule[1] = { daysUntil: 0, type: 'birthday', name: '生日' }
    expect(panel.todayReminder.value.name).toBe('生日')
    props.schedule[1] = { daysUntil: 0, level: 'major', name: '元旦' }
    expect(panel.todayReminder.value.name).toBe('元旦')
  })

  it('日历首次加载失败后可重试，获取空日程也保留日期面板', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const host = setup(FestivalEffectHost)
    getFestivalEffectState.mockRejectedValueOnce(new Error('暂时离线'))
      .mockResolvedValueOnce({ serverDate: '2026-12-21', calendar: {} })
    fixture.auth.ready = true
    fixture.auth.isLoggedIn = true
    await host.init()
    expect(host.calendarState.value).toBe('error')
    await host.init()
    expect(host.calendarState.value).toBe('ready')
    expect(host.solarSummary.value).toContain('12')
    expect(host.schedule.value).toHaveLength(0)
  })
})

describe('传输中心', () => {
  it('仅本人有媒体权限且上传弹窗已收起时显示上传，下载记录不能绕过权限', async () => {
    uploads.$patch({ ownerId: 'owner', started: true, state: 'paused', tasks: [{ status: 'paused' }] })
    const center = setup(MediaTransferCenter)
    expect(center.visible.value).toBe(false)
    permissions.add('/console/manage/media')
    uploads.modalOpen = true
    await nextTick()
    expect(center.hasUpload.value).toBe(false)
    uploads.modalOpen = false
    expect(center.visible.value).toBe(true)
    downloads.$patch({ tasks: [{ status: 'success' }], state: 'success' })
    center.handleOpenChange(true)
    expect(center.showUpload.value).toBe(true)
    fixture.auth.user.id = 'another'
    expect(center.showUpload.value).toBe(false)
    center.showUploadDetails()
    expect(uploads.modalOpen).toBe(false)
  })

  it('下载开始时展示等待状态，结束后收起并可从历史重新打开', async () => {
    vi.useFakeTimers()
    const center = setup(MediaTransferCenter)
    let finish
    const task = downloads.enqueue({ fileName: '资料.pdf', request: () => new Promise(resolve => { finish = resolve }) })
    await nextTick()
    expect(center.open.value).toBe(true)
    expect(center.waiting.value).toBe(true)
    expect(center.summary.value).not.toContain('%')
    center.handleOpenChange(false)
    finish({ size: 1024 })
    await task
    await nextTick()
    expect(center.open.value).toBe(false)
    vi.advanceTimersByTime(2100)
    expect(center.visible.value).toBe(false)
    center.showDownloadHistory()
    expect(center.visible.value).toBe(true)
    expect(center.open.value).toBe(true)
    downloads.clearCompleted()
    await nextTick()
    expect(center.visible.value).toBe(false)
    expect(center.open.value).toBe(false)
  })

  it('并行传输时分别展示真实进度，清空下载记录后仍能继续处理上传', async () => {
    permissions.add('/console/manage/media')
    uploads.$patch({
      ownerId: 'owner', started: true, running: true, state: 'active',
      tasks: [{ status: 'uploading' }], progress: { total: 100, percent: 34 }
    })
    downloads.$patch({
      running: true, state: 'active', tasks: [{ status: 'downloading' }],
      progress: { total: 300, percent: 15 }
    })
    const center = setup(MediaTransferCenter)
    expect(center.summary.value).toContain('34%')
    expect(center.summary.value).toContain('15%')
    center.handleOpenChange(true)
    expect(center.focus.value).toBe(downloads)
    center.selected.value = 'upload'
    expect(center.focus.value).toBe(uploads)
    downloads.$patch({ running: false, state: 'success', tasks: [{ status: 'success' }] })
    downloads.clearCompleted()
    await nextTick()
    expect(center.open.value).toBe(true)
    expect(center.showUpload.value).toBe(true)
    center.showUploadDetails()
    expect(uploads.modalOpen).toBe(true)
    expect(center.visible.value).toBe(false)
  })
})
