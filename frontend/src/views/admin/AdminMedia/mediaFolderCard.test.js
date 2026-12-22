// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h } from 'vue'
import { Tag } from 'ant-design-vue'
import MediaFolderCard from './MediaFolderCard.vue'

let app

function renderCard(folder) {
  const host = document.createElement('div')
  const open = vi.fn()
  app = createApp(MediaFolderCard, { folder, onOpen: open })
  app.component('a-tag', Tag)
  // 浮层实际挂载到页面外部，这里只检查卡片交给浮层的完整内容。
  app.component('a-tooltip', {
    props: { title: String },
    setup(props, { slots }) {
      return () => h('span', { 'data-tooltip': props.title }, slots.default())
    }
  })
  app.mount(host)
  const card = host.querySelector('.media-folder-card')
  return {
    card, open,
    title: card.querySelector('strong'),
    meta: card.querySelector('.media-folder-card__meta').textContent,
    footer: card.querySelector('.media-folder-card__footer').textContent,
    tooltip: card.querySelector('[data-tooltip]').dataset.tooltip
  }
}

afterEach(() => app?.unmount())

describe('媒体资产文件夹卡片', () => {
  it('内置目录将子文件夹数量放在底行，简短说明保留完整提示', () => {
    const folder = { name: '内置资源', system: true, origin: 'builtin', count: 412, childCount: 7, description: '随项目发布的原始文件，按用途查看和下载。' }
    const { card, title, meta, footer, tooltip } = renderCard(folder)
    expect(title.textContent).toBe(folder.name)
    expect(meta).toContain('412 个资源')
    expect(meta).toContain('只读')
    expect(meta).not.toContain('子文件夹')
    expect(footer).toContain('7 个子文件夹')
    expect(footer).toContain('随项目发布')
    expect(tooltip).toBe(folder.description)
    expect(card.getAttribute('aria-description')).toBe(tooltip)
  })

  it.each([
    [{ system: true, name: '文章快照原始文档' }, '系统'],
    [{ system: true, name: '密码箱', builtinKey: 'vault' }, '密码保护'],
    [{ name: '密码箱', accessMode: 'vault' }, '密码保护']
  ])('空目录保留资源数量与对应状态，点击和键盘打开同一目录 %o', (folder, status) => {
    const { card, meta, open } = renderCard(folder)
    expect(meta).toContain('0 个资源')
    expect(meta).toContain(status)
    card.click()
    for (const key of ['Enter', ' ']) card.dispatchEvent(new KeyboardEvent('keydown', { key }))
    expect(open.mock.calls).toEqual([[folder], [folder], [folder]])
  })

  it('同名子目录搜索结果复用说明行，长名称、路径、归属和备注都可查看', () => {
    const name = '旅行摄影原始素材'.repeat(4)
    const folder = { name, path: '相册 / ' + name, parentId: 'parent', ownerName: '小林', description: '归档原片' }
    const { title, footer, tooltip, card } = renderCard(folder)
    expect(title.title).toBe(name)
    expect(footer).toBe(folder.path)
    expect(tooltip).toContain(folder.path)
    expect(tooltip).toContain('归属：小林')
    expect(tooltip).toContain(folder.description)
    expect(card.children).toHaveLength(4)
  })
})
