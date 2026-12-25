// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, KeepAlive, nextTick, onActivated, onDeactivated, watch } from 'vue'
import { createMemoryHistory, createRouter, RouterView, useRoute } from 'vue-router'
import { useArticlePageActivity } from './useArticlePageActivity'

let app
afterEach(() => app?.unmount())

async function mount(tabs) {
  const cache = vi.fn()
  const load = vi.fn()
  const auth = { user: { consoleTabsEnabled: tabs } }
  const reader = {
    setup() {
      const route = useRoute()
      const active = useArticlePageActivity(auth, cache)
      onActivated(() => { active.value = true })
      onDeactivated(() => { active.value = false })
      watch(() => route.params.slug, slug => {
        if (active.value) load(slug)
      }, { immediate: true })
      return () => h('div')
    }
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'reader', path: '/console/articles/:slug', component: reader },
      { path: '/slow', component: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')) },
      { path: '/cancel', component: {}, beforeEnter: () => false },
      { path: '/other', component: { render: () => h('span') } }
    ]
  })
  router.onError(() => {})
  await router.push('/console/articles/one')
  app = createApp({ render: () => h(RouterView, {}, {
    default: ({ Component, route }) => tabs
      ? h(KeepAlive, null, { default: () => h(Component, { key: route.fullPath }) })
      : h(Component, { key: route.name })
  }) })
  app.use(router)
  app.mount(document.createElement('div'))
  return { router, load, cache }
}

it('离开失败和守卫取消都不会冻结复用中的文章', async () => {
  const { router, load, cache } = await mount(false)
  await router.push('/console/articles/two')
  await expect(router.push('/slow')).rejects.toThrow('Failed to fetch')
  await router.push('/console/articles/three')
  await router.push('/cancel')
  await router.push('/console/articles/four')
  await nextTick()
  expect(cache).toHaveBeenCalledTimes(2)
  expect(load.mock.calls.flat()).toEqual(['one', 'two', 'three', 'four'])
})

it('已缓存标签切换时只让新实例加载，切回已读文章不重复拉取', async () => {
  const { router, load, cache } = await mount(true)
  await router.push('/console/articles/two')
  await router.push('/other')
  await router.push('/console/articles/one')
  await nextTick()
  expect(cache).toHaveBeenCalledTimes(2)
  expect(load.mock.calls.flat()).toEqual(['one', 'two'])
})
