import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useSiteStore } from './site'
import { getPublicSiteProfile } from '@/services/public'
import { usePortalDisplay } from '@/composables/usePortalDisplay'
import { DEFAULT_PORTAL_DISPLAY } from '@/utils/siteProfile'
import { normalizeSiteEntranceEffectConfig } from '@/utils/entranceEffects/siteEntranceEffect'

vi.mock('@/services/public', () => ({ getPublicSiteProfile: vi.fn() }))
beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
})

describe('站点资料与公开文案', () => {
  it('允许主动清空描述、副标题和欢迎触发列表', async () => {
    getPublicSiteProfile.mockResolvedValue({ siteDescription: '' })
    const site = useSiteStore()
    await site.loadProfile()
    expect(site.siteDescription).toBe('')
    expect(normalizeSiteEntranceEffectConfig({ subtitle: '', triggerPages: [] })).toMatchObject({ subtitle: '', triggerPages: [] })
  })

  it('加载失败允许下次重试，重叠普通请求共用同一份资料', async () => {
    const site = useSiteStore()
    getPublicSiteProfile.mockRejectedValueOnce(new Error('连接中断')).mockResolvedValue({ siteTitle: '重试成功' })
    await expect(site.loadProfile()).rejects.toThrow('连接中断')
    await Promise.all([site.loadProfile(), site.loadProfile()])
    expect(getPublicSiteProfile).toHaveBeenCalledTimes(2)
    expect(site.siteTitle).toBe('重试成功')
    expect(site.ready).toBe(true)
  })

  it('较晚返回的旧请求不覆盖刚保存的设置', async () => {
    let finish
    getPublicSiteProfile.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce({ siteTitle: '新名称', registrationEnabled: false })
    const site = useSiteStore()
    const pending = site.loadProfile()
    await site.loadProfile(true)
    finish({ siteTitle: '旧名称', registrationEnabled: true })
    await pending
    expect(site.siteTitle).toBe('新名称')
    expect(site.profile.registrationEnabled).toBe(false)
  })

  it('登录注册介绍只使用公开文案，切换语言时保留自定义中文回退', () => {
    const site = useSiteStore()
    const display = { ...DEFAULT_PORTAL_DISPLAY, loginTitle: '登录测试', registerTitle: '', showAuthStats: false,
      features: [{ icon: 'book', title: '我的自定义功能', detail: '简介', titleEn: '', detailEn: 'Details' }] }
    site.setProfile({ portalDisplay: display })
    const lang = ref('zh')
    const login = usePortalDisplay('login', lang)
    const register = usePortalDisplay('register', lang)
    expect(login.heading.value).toBe('登录测试')
    expect(register.heading.value).toBe('')
    expect(register.showStats.value).toBe(false)
    expect(login.featureItems.value[0].desc).toBe('简介')
    lang.value = 'en'
    expect(register.featureItems.value[0]).toMatchObject({ title: '我的自定义功能', desc: 'Details' })
    site.setProfile({ portalDisplay: { ...display, showFeatures: false } })
    expect(login.featureItems.value).toEqual([])
  })
})
