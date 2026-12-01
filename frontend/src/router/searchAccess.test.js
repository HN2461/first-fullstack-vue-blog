// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { router } from './index'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/views/auth/LoginPage/index.vue', () => ({ default: {} }))
vi.mock('@/views/console/ConsoleLayout/index.vue', () => ({ default: {} }))
vi.mock('@/views/public/SearchPage/index.vue', () => ({ default: {} }))

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().ready = true
})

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
