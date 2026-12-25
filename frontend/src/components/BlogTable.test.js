// @vitest-environment jsdom

import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BlogTable from './BlogTable.vue'

// 在模块导入处提供测试替身，保留真实的请求状态机与插槽交互。
const controls = vi.hoisted(() => ({}))
vi.mock('ant-design-vue/es', () => controls)

let app
let host
let tableRef

function registerStub(name, render) {
  controls[name] = defineComponent({
    inheritAttrs: false,
    props: ['dataSource', 'description', 'loading', 'message', 'title'],
    setup(props, { attrs, slots }) {
      return () => render(props, attrs, slots)
    }
  })
}

function mountTable(apiFn, autoLoad = false) {
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp(defineComponent({
    setup() {
      tableRef = ref(null)
      return () => h(BlogTable, {
        ref: tableRef,
        apiFn,
        columns: [{ title: '名称', dataIndex: 'title', key: 'title' }],
        autoLoad
      })
    }
  }))

  registerStub('Table', (props, _attrs, slots) => h('div', { class: 'stub-table' },
    props.dataSource?.length
      ? props.dataSource.map((record) => h('div', { class: 'stub-row', key: record.id }, record.title))
      : slots.empty?.()
  ))
  registerStub('Alert', (props, _attrs, slots) => h('div', { class: 'stub-alert', role: 'alert' }, [
    h('strong', props.message || props.title),
    h('p', props.description),
    ...(slots.action?.() || [])
  ]))
  registerStub('Button', (_props, attrs, slots) => h('button', {
    ...attrs,
    onClick: attrs.onClick
  }, slots.default?.()))
  registerStub('Empty', (props, _attrs, slots) => h('div', { class: 'stub-empty' }, slots.description?.() || props.description))
  registerStub('Tooltip', (_props, _attrs, slots) => h('span', slots.default?.()))
  registerStub('Popover', (_props, _attrs, slots) => h('span', slots.default?.()))
  registerStub('Pagination', () => h('div'))
  registerStub('Checkbox', (_props, _attrs, slots) => h('span', slots.default?.()))
  app.mount(host)
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('requestAnimationFrame', (callback) => window.setTimeout(callback, 0))
  vi.stubGlobal('cancelAnimationFrame', (id) => window.clearTimeout(id))
})

afterEach(async () => {
  app?.unmount()
  await nextTick()
  host?.remove()
  vi.unstubAllGlobals()
})

describe('BlogTable 请求失败状态', () => {
  it('首次加载失败时显示错误和重试，成功后进入真实空状态或数据显示', async () => {
    const apiFn = vi.fn()
      .mockRejectedValueOnce(new Error('服务暂不可用'))
      .mockResolvedValueOnce({ items: [{ id: 'article-1', title: '恢复后的文章' }], total: 1 })
    mountTable(apiFn, true)

    await vi.waitFor(() => expect(host.textContent).toContain('服务暂不可用'))

    expect(host.textContent).toContain('服务暂不可用')
    expect(host.textContent).toContain('重试')
    expect(host.textContent).not.toContain('暂无数据')

    host.querySelector('button').click()
    await vi.waitFor(() => expect(host.textContent).toContain('恢复后的文章'))
    expect(host.querySelector('.stub-alert')).toBeNull()
  })

  it('刷新失败时保留上次成功的行并标明数据可能未更新', async () => {
    const apiFn = vi.fn()
      .mockResolvedValueOnce({ items: [{ id: 'article-1', title: '上次成功的数据' }], total: 1 })
      .mockRejectedValueOnce(new Error('刷新请求超时'))
    mountTable(apiFn)

    await tableRef.value.loadData()
    await expect(tableRef.value.refresh()).rejects.toThrow('刷新请求超时')
    await nextTick()

    expect(host.textContent).toContain('上次成功的数据')
    expect(host.textContent).toContain('刷新请求超时')
    expect(host.textContent).toContain('列表加载失败，当前仍显示上次成功的数据')
  })

  it('请求成功但结果为空时仍显示空数据提示', async () => {
    const apiFn = vi.fn().mockResolvedValue({ items: [], total: 0 })
    mountTable(apiFn)

    await tableRef.value.loadData()
    await nextTick()

    expect(host.textContent).toContain('暂无数据')
    expect(host.textContent).not.toContain('数据加载失败')
  })
})
