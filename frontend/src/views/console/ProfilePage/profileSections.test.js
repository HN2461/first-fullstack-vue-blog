import { describe, expect, it, vi } from 'vitest'
import { useSettingsDraft } from '@/composables/useSettingsDraft'
import { mergeWeatherUpdates, profileGroups, profileValues } from './profileSections'
import { getCachedSiteProfile } from '@/utils/siteProfile'

vi.mock('@/composables/useAdminUi', () => ({ useUnsavedChanges: () => ({ markClean: vi.fn() }) }))

function profile() {
  const values = profileValues({ username: '原名', birthday: '2000-01-01', weather: { city: '110000' } })
  const draft = useSettingsDraft(profileGroups, profileValues())
  draft.load(values)
  return draft
}

describe('个人中心分组保存', () => {
  it('只提交改动字段，保留其他页签与请求期间新增的修改', () => {
    const draft = profile()
    draft.form.birthday = '2001-02-03'
    draft.form.weather.city = '310000'
    draft.form.username = '新名'
    const sent = draft.changes('basic')
    expect(sent).toEqual({ username: '新名' })
    draft.form.username = '继续输入'
    draft.accept(sent, profileValues({ username: '新名' }))
    expect(draft.changes('basic')).toEqual({ username: '继续输入' })
    expect(draft.changes('dates')).toEqual({ birthday: '2001-02-03' })
    expect(draft.changes('weather').weather.city).toBe('310000')
    draft.reset('basic')
    expect(draft.form.username).toBe('新名')
    expect(draft.form.weather.city).toBe('310000')
  })

  it('快捷操作更新城市、收藏、主题时不清空其他草稿', () => {
    const draft = profile()
    draft.form.weather.tint = false
    draft.form.consoleTabsEnabled = false
    const weather = profileValues({ weather: { city: '310000', scenery: { liked: ['lake'] } } }).weather
    draft.syncExternal('weather', weather, mergeWeatherUpdates({ city: '110000' }))
    draft.syncExternal('themePreference', 'dark')
    expect(draft.changes('preferences')).toEqual({ consoleTabsEnabled: false })
    expect(draft.form.weather).toMatchObject({ city: '310000', tint: false, scenery: { liked: ['lake'] } })
    draft.reset('weather')
    expect(draft.form.weather.tint).toBe(true)
    expect(draft.form.weather.city).toBe('310000')
  })

  it('通知不携带未接入的邮件字段，未知页签不产生写入', () => {
    const draft = profile()
    draft.form.like = true
    expect(draft.changes('notification')).toEqual({ like: true })
    expect(draft.changes('security')).toEqual({})
  })

  it('旧缓存中的管理端二维码与媒体策略不可进入访客资料', () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({
      mediaConcurrency: 4, accountRecovery: { qq: { qrCode: { mediaId: 'test' } } }
    }), setItem })
    try {
      const cached = getCachedSiteProfile()
      expect(cached).not.toHaveProperty('mediaConcurrency')
      expect(cached.accountRecovery.qq).not.toHaveProperty('qrCode')
      expect(setItem).toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
