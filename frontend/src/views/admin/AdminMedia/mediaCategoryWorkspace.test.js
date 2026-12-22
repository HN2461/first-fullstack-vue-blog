// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import { Tree } from 'ant-design-vue'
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

function mountModal(props, handlers = {}, treeComponent = Tree) {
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
      onBrowse: (value) => emitted.browse?.(value),
      onUpdate: (id, value) => emitted.update?.(id, value),
      onDelete: (value) => emitted.delete?.(value)
    })
  })
  for (const name of ['a-button']) app.component(name, buttonStub)
  for (const name of ['a-tooltip', 'a-empty', 'a-form', 'a-form-item', 'a-tag', 'a-select', 'a-textarea']) app.component(name, passthrough)
  app.component('a-modal', modalStub)
  app.component('a-input', inputStub)
  // 分组、标题点击和受控展开使用真实树组件，只有视口尺寸测试需要截取传入参数。
  app.component('a-tree', treeComponent)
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
  const categories = [
    { id: 'system', name: '文章封面', system: true, count: 5 },
    { id: 'vault', name: '密码箱', owner: 'admin', builtinKey: 'vault' },
    { id: 'other', name: '其他资料', owner: 'other', ownerName: '甲用户' },
    { id: 'mine', name: '个人资料', owner: 'admin', childCount: 1 },
    { id: 'child', name: '截图', owner: 'admin', parentId: 'mine' }
  ]

  async function search(value) {
    const input = host.querySelector('input[aria-label="搜索文件夹"]')
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
  }

  it('内置目录与密码箱并列，搜索子级保留完整路径，只能查看', async () => {
    const browse = vi.fn()
    const builtin = { id: 'builtin', name: '内置资源', origin: 'builtin', system: true }
    const group = { ...builtin, id: 'builtin:weather', name: '天气风景', parentId: 'builtin' }
    const photo = { ...builtin, id: 'builtin:weather:photo', name: '风景照片', parentId: group.id }
    mountModal({ currentUserId: 'admin', categories: [...categories, builtin, group, photo], canView: true }, { browse })
    const tree = host.querySelector('.category-tree')
    expect([...tree.querySelectorAll('strong')].slice(0, 2).map(n => n.textContent)).toEqual(['密码箱', '内置资源'])
    await search('风景照片')
    await vi.waitFor(() => expect(tree.querySelector('[title="风景照片"]')).toBeTruthy())
    tree.querySelector('[title="风景照片"]').click()
    await nextTick()
    const detail = host.querySelector('.media-category-manager__detail-pane')
    expect(detail.textContent).toContain('内置资源 / 天气风景 / 风景照片')
    expect(detail.textContent).toContain('只读')
    expect(detail.querySelectorAll('button')).toHaveLength(1)
    detail.querySelector('button').click()
    expect(browse).toHaveBeenCalledWith(photo)
  })

  it('密码箱置顶，自定义分类默认展开，系统分类默认收起且只允许查看', async () => {
    const browse = vi.fn()
    mountModal({ currentUserId: 'admin', categories, canView: true }, { browse })
    const tree = host.querySelector('.category-tree')
    const detail = host.querySelector('.media-category-manager__detail-pane')
    const systemGroup = tree.querySelector('.category-tree-group.is-system')
    expect([...tree.querySelectorAll('strong')].map((title) => title.textContent)).toEqual([
      '密码箱', '自定义资源分类', '个人资料', '其他资料', '系统资源分类'
    ])
    expect(tree.textContent).toContain('甲用户')
    expect(tree.querySelector('[aria-label="在其他资料下新建子文件夹"]')).toBeNull()
    expect(systemGroup.getAttribute('aria-expanded')).toBe('false')
    tree.querySelector('[title="个人资料"]').click()
    await nextTick()
    expect(detail.textContent).toContain('编辑或移动')
    systemGroup.click()
    await nextTick()
    expect(systemGroup.getAttribute('aria-expanded')).toBe('true')
    expect(detail.textContent).toContain('个人资料')
    expect(tree.querySelector('[aria-label="在文章封面下新建子文件夹"]')).toBeNull()
    tree.querySelector('[title="文章封面"]').click()
    await nextTick()
    expect(detail.textContent).toContain('只读')
    expect([...detail.querySelectorAll('button')].map((button) => button.textContent.trim())).toEqual(['查看资源'])
    detail.querySelector('button').click()
    expect(browse).toHaveBeenCalledWith(categories[0])
    systemGroup.click()
    await vi.waitFor(() => expect(tree.textContent).not.toContain('文章封面'))
  })

  it('通过标题收起或箭头展开自定义分类时，文件夹图标与实际状态同步', async () => {
    mountModal({ currentUserId: 'admin', categories })
    const group = host.querySelector('.category-tree-group.is-custom')
    expect(group.querySelector('.anticon-folder-open')).toBeTruthy()
    group.click()
    await nextTick()
    expect(group.getAttribute('aria-expanded')).toBe('false')
    expect(group.querySelector('.anticon-folder')).toBeTruthy()
    expect(group.querySelector('.anticon-folder-open')).toBeNull()
    expect([...host.querySelectorAll('.category-tree-row strong')].map((title) => title.textContent)).toEqual([
      '密码箱', '自定义资源分类', '系统资源分类'
    ])

    group.closest('.ant-tree-treenode').querySelector('.ant-tree-switcher').click()
    await nextTick()
    expect(group.getAttribute('aria-expanded')).toBe('true')
    expect(group.querySelector('.anticon-folder-open')).toBeTruthy()
    expect(host.querySelector('.category-tree-row.is-vault .anticon-lock')).toBeTruthy()
    expect(host.querySelector('.category-tree-group.is-system .anticon-setting')).toBeTruthy()
  })

  it.each(['accessMode', 'builtinKey'])('通过 %s 识别独立密码箱，显示锁和密码保护标记，不能编辑或直接浏览', async (field) => {
    const vault = { id: 'v', name: '密码箱', owner: 'admin', [field]: 'vault' }
    mountModal({ currentUserId: 'admin', categories: [vault], canView: true })
    const row = host.querySelector('.category-tree-row.is-vault')
    expect(row.querySelector('.anticon-lock')).toBeTruthy()
    expect(row.textContent).toContain('密码保护')
    expect(row.querySelector('button')).toBeNull()
    row.click()
    await nextTick()
    const detail = host.querySelector('.media-category-manager__detail-pane')
    expect(detail.querySelector('.anticon-lock')).toBeTruthy()
    expect(detail.textContent).toContain('密码保护')
    expect(detail.querySelector('button')).toBeNull()
  })

  it('搜索临时展开命中路径，清空时恢复原来的目录展开状态', async () => {
    mountModal({ currentUserId: 'admin', categories })
    const pane = host.querySelector('.category-tree-pane')
    pane.querySelector('.category-tree-group.is-custom').click()
    await vi.waitFor(() => expect(pane.textContent).not.toContain('个人资料'))
    await search('封面')
    expect(pane.textContent).toContain('文章封面')
    expect(pane.textContent).not.toContain('密码箱')
    await search('个人资料 / 截图')
    expect(pane.querySelector('.category-tree-group.is-custom .anticon-folder-open')).toBeTruthy()
    expect(pane.textContent).toContain('个人资料')
    expect(pane.textContent).toContain('截图')
    await search('不存在的路径')
    expect(pane.textContent).toContain('没有匹配的文件夹')
    pane.querySelector('.category-tree-empty button').click()
    await nextTick()
    expect(pane.textContent).toContain('自定义资源分类')
    expect(pane.querySelector('.category-tree-group.is-custom .anticon-folder')).toBeTruthy()
    expect(pane.textContent).not.toContain('个人资料')
    expect(pane.textContent).not.toContain('文章封面')
    expect(pane.textContent).toContain('密码箱')
  })

  it('新建后展开曾收起的个人目录并定位到真实分类，分组不进入保存路径', async () => {
    const props = reactive({ currentUserId: 'admin', categories, saveVersion: 0 })
    const create = vi.fn()
    mountModal(props, { create })
    host.querySelector('[aria-label="在个人资料下新建子文件夹"]').click()
    await nextTick()
    const input = host.querySelector('input[placeholder="输入文件夹名称"]')
    input.value = '草图'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    host.querySelector('.category-tree-group.is-custom').click()
    await nextTick()
    host.querySelector('.media-category-manager__actions button:last-child').click()
    expect(create).toHaveBeenCalledWith({ name: '草图', description: '', parentId: 'mine' })
    props.categories = [...categories, { id: 'new', parentId: 'mine', name: '草图', owner: 'admin' }]
    props.saveVersion++
    await vi.waitFor(() => expect(host.querySelector('.ant-tree-node-selected')?.textContent).toContain('草图'))
    expect(host.querySelector('.media-category-manager__selected-title').textContent).toContain('个人资料 / 草图')
  })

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

  it('长目录在树内滚动，搜索栏和详情不跟随滚动，清空无结果搜索后仍按可用高度显示', async () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const folders = Array.from({ length: 40 }, (_, i) => ({
      id: String(i + 1), name: `目录${i + 1}`, owner: 'admin'
    }))
    mountModal({ currentUserId: 'admin', categories: folders })
    const viewport = host.querySelector('.media-category-manager__tree-scroll')
    const detail = host.querySelector('.media-category-manager__detail-pane')
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 180 })
    window.dispatchEvent(new Event('resize'))
    await nextTick()

    const holder = viewport.querySelector('.ant-tree-list-holder')
    expect(holder.style.maxHeight).toBe('180px')
    expect(viewport.querySelector('input[aria-label="搜索文件夹"]')).toBeNull()
    expect(viewport.querySelector('[title="目录40"]')).toBeNull()
    detail.scrollTop = 60
    holder.scrollTop = 36 * 36
    holder.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(viewport.querySelector('[title="目录40"]')).toBeTruthy()
    expect(detail.scrollTop).toBe(60)
    viewport.querySelector('[title="目录40"]').click()
    await nextTick()
    expect(detail.scrollTop).toBe(0)
    expect(detail.textContent).toContain('目录40')

    await search('无匹配目录')
    await search('')
    expect(viewport.querySelector('.ant-tree-list-holder').style.maxHeight).toBe('180px')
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
    }, {}, createTreeStub())
    const scrollElement = host.querySelector('.media-category-manager__tree-scroll')
    Object.defineProperty(scrollElement, 'clientHeight', { configurable: true, value: 280 })

    onResize()
    await nextTick()

    expect(host.querySelector('.test-category-tree').dataset.height).toBe('280')
    expect(host.querySelector('.test-category-tree').dataset.itemHeight).toBe('36')
  })
})
