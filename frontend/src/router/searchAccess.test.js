// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { router } from './index'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'

vi.mock('@/views/auth/LoginPage/index.vue', () => ({ default: {} }))
vi.mock('@/views/auth/RegisterPage/index.vue', () => ({ default: {} }))
vi.mock('@/views/console/ConsoleLayout/index.vue', () => ({ default: {} }))
vi.mock('@/views/public/SearchPage/index.vue', () => ({ default: {} }))

beforeEach(() => {
  // 这里验证真实路由守卫和回跳。jsdom 不支持浏览器的页面滚动。
  vi.stubGlobal('scrollTo', vi.fn())
  setActivePinia(createPinia())
  useAuthStore().ready = true
})

afterEach(() => vi.unstubAllGlobals())

it('游客从旧搜索地址进入登录，登录后的检索保留原关键词和锚点', async () => {
  await router.push('/search?q=Vue#matches')
  expect(router.currentRoute.value.name).toBe('Login')
  const redirect = router.currentRoute.value.query.redirect
  expect(redirect).toBe('/console/search?q=Vue#matches')

  useAuthStore().user = { id: 'member' }
  await router.push(redirect)
  expect(router.currentRoute.value.name).toBe('ConsoleSearch')
  expect(router.currentRoute.value.query).toEqual({ q: 'Vue' })
  expect(router.currentRoute.value.hash).toBe('#matches')
})

it('关闭注册时直达注册页转到登录并保留业务回跳，重新启用后可打开注册', async () => {
  const site = useSiteStore()
  const redirect = '/console/search?q=Vue#matches'
  site.setProfile({ registrationEnabled: false })
  await router.push({ name: 'Register', query: { redirect } })
  expect(router.currentRoute.value.name).toBe('Login')
  expect(router.currentRoute.value.query.redirect).toBe(redirect)
  site.setProfile({ registrationEnabled: true })
  await router.push({ name: 'Register', query: { redirect } })
  expect(router.currentRoute.value.name).toBe('Register')
})
