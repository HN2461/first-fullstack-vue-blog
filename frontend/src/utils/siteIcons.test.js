import { createSSRApp, h, ref } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SiteLogo from '@/components/SiteLogo.vue'
import { builtinIcons, siteIconUrl, siteLogoKey, updateFavicon } from './siteIcons'

const file = '/api/resources/' + 'a'.repeat(24) + '/content'
afterEach(() => vi.unstubAllGlobals())

describe('站点图标', () => {
  it('只展示登记的内置图片和公开接口返回的本站资源地址', () => {
    for (const url of [builtinIcons.pages, builtinIcons.book, file]) expect(siteIconUrl(url)).toBe(url)
    for (const bad of [null, [], [file], 'https://example.com/test.png', '/uploads/test.png', file + '?download=1']) {
      expect(siteIconUrl(bad)).toBe(builtinIcons.pages)
    }
  })

  it('门户与登录页使用相同公开地址并保留原布局的图片样式，独立预览可使用默认值', async () => {
    const render = () => h(SiteLogo, { class: 'public-brand-icon' })
    const app = createSSRApp({ render })
    const url = ref(file)
    app.provide(siteLogoKey, url)
    const result = await renderToString(app)
    expect(result).toContain(file)
    expect(result).toContain('class="public-brand-icon"')
    expect(await renderToString(createSSRApp({ render }))).toContain(builtinIcons.pages)
  })

  it('更换标签图标后忽略旧图片的延迟失败，当前图片失效时回退蓝色书页', () => {
    const images = []
    const link = {
      href: builtinIcons.pages,
      getAttribute(key) { return this[key] },
      setAttribute(key, value) { this[key] = value }
    }
    vi.stubGlobal('document', { querySelector: () => link })
    vi.stubGlobal('Image', class { constructor() { images.push(this) } })
    updateFavicon(file)
    expect(link.href).toBe(file)
    updateFavicon(builtinIcons.book)
    images[0].onerror()
    expect(link.href).toBe(builtinIcons.book)
    images[1].onerror()
    expect(link.href).toBe(builtinIcons.pages)
  })
})
