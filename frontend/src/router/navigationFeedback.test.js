// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { hasNewEntry, installNavigationFeedback, navigationNotice } from './navigationFeedback'
import { navigateMenu, openMenuRoute } from '@/utils/menuNavigation'
import NavigationFeedback from '@/components/NavigationFeedback.vue'

const releases = []
const page = { render: () => h('span', '正文') }

function setup(loader, check = async () => false, notice = shallowRef(null)) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: page },
      { path: '/next', component: page },
      { path: '/private', component: page, beforeEnter: () => '/next' },
      { path: '/cancel', component: page, beforeEnter: () => false },
      { path: '/target', meta: { title: '个人记录' }, component: loader }
    ]
  })
  releases.push(installNavigationFeedback(router, notice, check))
  return { router, notice }
}

function render(router) {
  const host = document.createElement('div')
  const app = createApp({ render: () => [h(NavigationFeedback), h(RouterView)] })
  app.use(router)
  app.mount(host)
  releases.push(() => app.unmount())
  return host
}

afterEach(() => {
  while (releases.length) releases.pop()()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('资源失效可以连续恢复，保留查询和锚点，切换到已加载菜单后清除提示', async () => {
  const error = new TypeError('Failed to fetch dynamically imported module: /assets/old.js')
  const { router, notice } = setup(async () => { throw error }, async () => true, navigationNotice)
  await router.push('/')
  const host = render(router)
  const routePath = '/target?create=1#capture'
  for (let i = 0; i < 3; i++) {
    expect(await openMenuRoute(router, { routePath })).toBe(false)
    expect(router.currentRoute.value.path).toBe('/')
    expect(notice.value).toMatchObject({ status: 'updated', path: routePath })
  }
  await nextTick()
  expect(host.textContent).toContain('系统已更新')
  expect(host.textContent).toContain('正文')
  expect(host.querySelector('a').getAttribute('href')).toBe(routePath)
  expect(host.querySelector('a').target).toBe('_blank')
  expect(await navigateMenu(router, '/next')).toBe(true)
  expect(notice.value).toBeNull()
})

it('初次导航失败也能主动恢复，离线不探测或自动重载', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const check = vi.fn()
  const { router, notice } = setup(async () => { throw new TypeError('Importing a module script failed.') }, check, navigationNotice)
  // 首次安装应用会自动导航到当前历史位置。
  router.options.history.replace('/target?q=1#top')
  const host = render(router)
  await expect(router.isReady()).rejects.toThrow()
  await nextTick()
  expect(notice.value.status).toBe('offline')
  expect(check).not.toHaveBeenCalled()
  expect(notice.value.path).toBe('/target?q=1#top')
  expect(host.querySelector('button').textContent).toBe('重新加载')
  expect(host.querySelector('a')).toBeNull()
})

it('慢请求显示进度，已进入其他页面后忽略迟到的 CSS 失败', async () => {
  vi.useFakeTimers()
  let reject
  const { router, notice } = setup(() => new Promise((resolve, fail) => { reject = fail }))
  await router.push('/')
  const pending = navigateMenu(router, '/target')
  await vi.advanceTimersByTimeAsync(299)
  expect(notice.value).toBeNull()
  await vi.advanceTimersByTimeAsync(1)
  expect(notice.value.status).toBe('loading')
  await vi.advanceTimersByTimeAsync(9700)
  expect(notice.value.status).toBe('slow')
  notice.value.dismiss()
  expect(notice.value).toBeNull()
  await router.push('/next')
  reject(new Error('Unable to preload CSS for /assets/old.css'))
  expect(await pending).toBe(false)
  expect(router.currentRoute.value.path).toBe('/next')
  expect(notice.value).toBeNull()
  expect(vi.getTimerCount()).toBe(0)
})

it('收起慢加载提示后，最终失败仍提供恢复操作，取消后不保留过期目标', async () => {
  vi.useFakeTimers()
  let reject
  const { router, notice } = setup(() => new Promise((resolve, fail) => { reject = fail }))
  await router.push('/')
  const pending = navigateMenu(router, '/target')
  await vi.advanceTimersByTimeAsync(10000)
  notice.value.dismiss()
  reject(new Error('Unable to preload CSS for /assets/stale.css'))
  expect(await pending).toBe(false)
  expect(notice.value.status).toBe('failed')
  notice.value.dismiss()
  expect(notice.value).toBeNull()
})

it('同一路径连续导航只保留最新一次结果，过期的入口检查不重新打开提示', async () => {
  let finish
  let signal
  const check = vi.fn(arg => {
    signal = arg
    return new Promise(resolve => { finish = resolve })
  })
  const loader = vi.fn().mockRejectedValueOnce(new Error('Unable to preload CSS for /assets/a.css')).mockResolvedValue(page)
  const { router, notice } = setup(loader, check)
  await router.push('/')
  expect(await navigateMenu(router, '/target')).toBe(false)
  expect(notice.value.status).toBe('failed')
  expect(await navigateMenu(router, '/target')).toBe(true)
  expect(signal.aborted).toBe(true)
  finish(true)
  await nextTick()
  expect(notice.value).toBeNull()
})

it('登录或权限转向、用户取消和重复跳转不报资源错误，执行异常保留日志', async () => {
  const check = vi.fn()
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { router, notice } = setup(async () => { throw new Error('组件执行异常') }, check)
  await router.push('/')
  expect(await navigateMenu(router, '/cancel')).toBe(false)
  expect(await navigateMenu(router, '/')).toBe(false)
  expect(await navigateMenu(router, '/private')).toBe(true)
  expect(router.currentRoute.value.path).toBe('/next')
  expect(notice.value).toBeNull()
  expect(await navigateMenu(router, '/target')).toBe(false)
  expect(notice.value.status).toBe('exception')
  expect(log).toHaveBeenCalledOnce()
  expect(check).not.toHaveBeenCalled()
})

it('仅以同源 HTML 中的模块入口变更判断更新，探测失败时不误报', async () => {
  const tag = document.createElement('script')
  tag.type = 'module'
  tag.src = '/assets/a.js'
  document.head.appendChild(tag)
  releases.push(() => tag.remove())
  const response = (src, type = 'text/html') => ({
    ok: true, headers: { get: () => type },
    text: async () => '<script type="module" src="' + src + '"></script>'
  })
  const fetch = vi.fn()
    .mockResolvedValueOnce(response('/assets/a.js'))
    .mockResolvedValueOnce(response('/assets/b.js'))
    .mockResolvedValueOnce(response('/assets/b.js', 'text/plain'))
    .mockResolvedValueOnce(response('https://example.org/b.js'))
    .mockRejectedValueOnce(new Error('断网'))
  vi.stubGlobal('fetch', fetch)
  for (const result of [false, true, false, false, false]) {
    expect(await hasNewEntry(new AbortController().signal)).toBe(result)
  }
  expect(fetch).toHaveBeenCalledWith('/', expect.objectContaining({ cache: 'no-store', redirect: 'error' }))
})
