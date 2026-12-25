import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { message } from 'ant-design-vue'
import { useSiteStore } from '@/stores/site'
import http from '@/services/http'
import SiteIconSettings from './SiteIconSettings.vue'

vi.mock('vue', async original => ({ ...await original(), useSSRContext: () => ({ modules: new Set() }) }))
vi.mock('@/services/http', () => ({ default: { get: vi.fn(), put: vi.fn() } }))
const endpoint = '/api/admin/settings/site-icons'
const original = { logo: { builtin: 'book' }, favicon: null, version: 3 }
const mediaId = 'f'.repeat(24)
let editor

// 直接调用组件自身的草稿逻辑，确保上传响应和管理字段不会被写进访客缓存。
beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  vi.spyOn(message, 'success').mockImplementation(() => {})
  http.get.mockResolvedValue({ ...original, logoUrl: '/favicon.svg', faviconUrl: '/favicon.svg' })
  editor = SiteIconSettings.setup({}, { expose: vi.fn() })
})
afterEach(() => vi.restoreAllMocks())

describe('站点图标草稿', () => {
  it('仅在打开时读取，分别选择或跟随网站图标，正在上传时不能保存旧图片', async () => {
    expect(http.get).not.toHaveBeenCalled()
    editor.openEditor()
    await vi.waitFor(() => expect(editor.draft.value).toEqual(original))
    expect(http.get).toHaveBeenCalledWith(endpoint)
    editor.followLogo(false)
    editor.select('logo', { mediaId, url: '/old/file.png', originalName: 'logo.png' })
    expect(editor.logoUrl.value).toBe('/api/resources/' + mediaId + '/content')
    expect(editor.faviconUrl.value).toBe('/favicon.svg')
    editor.followLogo(true)
    expect(editor.faviconUrl.value).toBe(editor.logoUrl.value)
    editor.uploading.value = true
    await editor.save()
    expect(http.put).not.toHaveBeenCalled()
    editor.uploading.value = false
    const urls = { logoUrl: editor.logoUrl.value, faviconUrl: editor.faviconUrl.value }
    http.put.mockResolvedValue({ ...urls, version: 4, logo: { mediaId }, favicon: null })
    await editor.save()
    expect(http.put).toHaveBeenCalledWith(endpoint, { version: 3, logo: { mediaId }, favicon: null })
    expect(useSiteStore().profile.siteIcons).toEqual(urls)
    expect(editor.visible.value).toBe(false)
  })

  it('恢复内置后遇到旧版本冲突，保留草稿和已生效的站点图标', async () => {
    const before = useSiteStore().profile.siteIcons
    editor.openEditor()
    await vi.waitFor(() => expect(editor.draft.value).toEqual(original))
    editor.reset()
    http.put.mockRejectedValue(Object.assign(new Error('需要重新读取'), { code: 'SITE_ICONS_CONFLICT' }))
    await editor.save()
    expect(editor.draft.value).toEqual({ version: 3, logo: { builtin: 'pages' }, favicon: null })
    expect(editor.visible.value).toBe(true)
    expect(editor.conflict.value).toBe(true)
    expect(useSiteStore().profile.siteIcons).toEqual(before)
  })
})
