// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import MediaCategoryWorkspace from './MediaCategoryWorkspace.vue'

let app
let host
let emitted

function createButtonStub() {
  return defineComponent({
    inheritAttrs: false,
    props: { disabled: Boolean },
    emits: ['click'],
    setup(props, { attrs, emit, slots }) {
      return () => h('button', {
        ...attrs,
        disabled: props.disabled,
        onClick: (event) => emit('click', event)
      }, slots.default?.())
    }
  })
}

function createTreeStub() {
  return defineComponent({
    props: {
      treeData: { type: Array, default: () => [] },
      height: Number,
      itemHeight: Number
    },
    emits: ['select', 'expand'],
    setup(props, { emit, slots }) {
      function renderNodes(nodes = []) {
        return nodes.map((node) => h('div', { class: 'test-tree-node', key: node.id }, [
          h('div', { class: 'test-tree-title', onClick: () => emit('select', [String(node.id)], {}) }, [slots.title?.(node)]),
          ...renderNodes(node.children)
        ]))
      }
      return () => h('div', {
        class: 'test-category-tree',
        'data-height': props.height,
        'data-item-height': props.itemHeight
      }, renderNodes(props.treeData))
    }
  })
}

function mountModal(props, handlers = {}) {
  emitted = handlers
  const passthrough = defineComponent({
    inheritAttrs: false,
    setup(_, { slots }) {
      return () => h('div', slots.default?.())
    }
  })
  const modalStub = defineComponent({
    props: { open: Boolean },
    setup(_props, { slots }) {
      return () => h('div', [slots.title?.(), slots.default?.()])
    }
  })
  const inputStub = defineComponent({
    props: { value: String, autofocus: Boolean },
    emits: ['update:value'],
    setup(inputProps, { emit, attrs }) {
      return () => h('input', {
        ...attrs,
        value: inputProps.value,
        onInput: (event) => emit('update:value', event.target.value)
      })
    }
  })
  const buttonStub = createButtonStub()
  app = createApp({
    render: () => h(MediaCategoryWorkspace, {
      ...props,
      onCreate: (value) => emitted.create?.(value),
      onUpdate: (id, value) => emitted.update?.(id, value),
      onDelete: (value) => emitted.delete?.(value)
    })
  })
  for (const name of ['a-button']) app.component(name, buttonStub)
  for (const name of ['a-tooltip', 'a-empty', 'a-form', 'a-form-item', 'a-tag', 'a-select', 'a-textarea']) app.component(name, passthrough)
  app.component('a-modal', modalStub)
  app.component('a-input', inputStub)
  app.component('a-tree', createTreeStub())
  host = document.createElement('div')
  document.body.appendChild(host)
  app.mount(host)
  return host
}

afterEach(() => {
  app?.unmount()
  host?.remove()
  vi.unstubAllGlobals()
})

describe('分类管理工作区', () => {
  it('从当前目录进入时直接创建子文件夹并显示完整父目录路径', () => {
    const root = { id: '111111111111111111111111', name: '项目资料', owner: 'admin', count: 0, childCount: 1 }
    const parent = { id: '222222222222222222222222', name: '博客系统', owner: 'admin', parentId: root.id, count: 0 }
    const host = mountModal({
      open: true,
      initialParentId: parent.id,
      currentUserId: 'admin',
      categories: [root, parent],
      saveVersion: 0,
      submitting: false
    })

    expect(host.querySelector('.media-category-manager__tree-scroll')).toBeTruthy()
    expect(host.textContent).toContain('新建子文件夹')
    expect(host.textContent).toContain('位置：项目资料 / 博客系统')
    expect(host.textContent).not.toContain('管理个人文件夹')
  })

  it('新建时发出文件夹名称和选定父级', async () => {
    const root = { id: '111111111111111111111111', name: '项目资料', owner: 'admin', count: 0 }
    const create = vi.fn()
    const host = mountModal({
      open: true,
      initialParentId: root.id,
      currentUserId: 'admin',
      categories: [root],
      saveVersion: 0,
      submitting: false
    }, { create })

    const nameInput = host.querySelector('input[placeholder="输入文件夹名称"]')
    nameInput.value = '页面截图'
    nameInput.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    const submit = [...host.querySelectorAll('button')].find((button) => button.textContent.includes('创建文件夹'))
    submit.click()
    await nextTick()

    expect(create).toHaveBeenCalledWith({ name: '页面截图', description: '', parentId: root.id })
  })

  it('在目录树的父文件夹行内提供新建子文件夹入口', async () => {
    const root = { id: '111111111111111111111111', name: '项目资料', owner: 'admin', count: 0 }
    const host = mountModal({
      open: true,
      initialParentId: '',
      currentUserId: 'admin',
      categories: [root],
      saveVersion: 0,
      submitting: false
    })

    const addChildButton = host.querySelector(`[aria-label="在${root.name}下新建子文件夹"]`)
    expect(addChildButton).toBeTruthy()
    addChildButton.click()
    await nextTick()

    expect(host.textContent).toContain('新建子文件夹')
    expect(host.textContent).toContain('位置：项目资料')
  })

  it('将左侧树的可用高度传给树组件作为内部滚动视口', async () => {
    let onResize
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) {
        onResize = callback
      }

      observe() {}
      disconnect() {}
    })

    const host = mountModal({
      open: true,
      initialParentId: '',
      currentUserId: 'admin',
      categories: [{ id: 'folder', name: '项目资料', owner: 'admin' }],
      saveVersion: 0,
      submitting: false
    })
    const scrollElement = host.querySelector('.media-category-manager__tree-scroll')
    Object.defineProperty(scrollElement, 'clientHeight', { configurable: true, value: 280 })

    onResize()
    await nextTick()

    expect(host.querySelector('.test-category-tree').dataset.height).toBe('280')
    expect(host.querySelector('.test-category-tree').dataset.itemHeight).toBe('36')
  })
})
