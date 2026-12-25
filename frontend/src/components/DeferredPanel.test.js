// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import DeferredPanel from './DeferredPanel.vue'

it('按需面板失败后可重试，挂载时使用最新属性并保留业务事件', async () => {
  const label = ref('旧内容')
  const loader = vi.fn().mockRejectedValueOnce(new Error('断网')).mockResolvedValue({
    default: {
      props: ['title'],
      emits: ['update:range'],
      render() {
        return h('button', { onClick: () => this.$emit('update:range', 7) }, this.title)
      }
    }
  })
  const update = vi.fn()
  const host = document.createElement('div')
  const app = createApp({ render: () => h(DeferredPanel, {
    loader, label: '账本分析', title: label.value, 'onUpdate:range': update
  }) })
  app.mount(host)
  try {
    expect(host.textContent).toContain('正在加载')
    await vi.waitFor(() => expect(host.textContent).toContain('加载失败'))
    host.querySelector('button').click()
    label.value = '本月'
    await nextTick()
    await vi.waitFor(() => expect(host.textContent).toBe('本月'))
    host.querySelector('button').click()
    expect(update).toHaveBeenCalledWith(7)
    expect(loader).toHaveBeenCalledTimes(2)
  } finally {
    app.unmount()
  }
})
