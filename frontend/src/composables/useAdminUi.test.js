// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createPinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { Modal } from 'ant-design-vue'
import { useUnsavedChanges } from './useAdminUi'
import { useConsoleTabsStore } from '@/stores/consoleTabs'

it('用户同意离开后资源下载失败，原表单和标签仍受保护，真正离开后才清理', async () => {
  const text = ref('')
  const confirm = vi.spyOn(Modal, 'confirm').mockImplementation(({ onOk }) => onOk())
  const edit = {
    setup() {
      const { markClean } = useUnsavedChanges({ getSnapshot: () => text.value })
      markClean()
      return () => h('span', text.value)
    }
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/edit', name: 'Edit', component: edit },
      { path: '/next', name: 'Next', component: { render: () => h('div') } },
      { path: '/error', component: () => Promise.reject(new Error('下载失败')) }
    ]
  })
  router.onError(() => {})
  const app = createApp(RouterView)
  const pinia = createPinia()
  app.use(pinia)
  const tabs = useConsoleTabsStore(pinia)
  await router.push('/edit')
  const host = document.createElement('div')
  app.use(router)
  app.mount(host)
  try {
    text.value = '未保存的内容'
    await nextTick()
    expect(tabs.isDirty('Edit')).toBe(true)
    await expect(router.push('/error')).rejects.toThrow('下载失败')
    expect(tabs.isDirty('Edit')).toBe(true)
    expect(host.textContent).toBe('未保存的内容')
    expect(tabs.getGeneration('Edit')).toBe(0)
    await router.push('/next')
    await nextTick()
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(tabs.isDirty('Edit')).toBe(false)
    expect(tabs.getGeneration('Edit')).toBe(1)
  } finally {
    app.unmount()
    confirm.mockRestore()
  }
})
