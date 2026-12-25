import { weatherPreferences } from '@/components/weather/weather'
import { normalizeEntranceEffectConfig } from '@/utils/entranceEffects/effectCatalog'
import { normalizeGender } from '@/utils/avatar'

export const profileGroups = {
  basic: ['username', 'gender', 'bio', 'website', 'location'],
  dates: ['birthday', 'birthdayCalendar', 'closeBirthEffect', 'personalDates', 'closeMajorFestivalEffect'],
  preferences: ['themePreference', 'consoleHomeMenuId', 'consoleTabsEnabled', 'entranceEffect', 'closeSiteEntranceEffect', 'articleAuthorCardEnabled'],
  weather: ['weather'],
  notification: ['site', 'comment', 'like']
}

/**
 * 将账号返回值转换成独立的表单数据，保留旧账号的默认偏好。
 * @param {object} user 当前账号，允许空对象或缺少部分历史字段
 * @returns {object} 个人资料及可用通知偏好，不包含密码、角色或预留的邮件字段
 */
export function profileValues(user = {}) {
  const notifications = user.notificationSettings || {}
  return {
    username: user.username || '',
    gender: normalizeGender(user.gender),
    bio: user.bio || '',
    website: user.website || '',
    location: user.location || '',
    birthday: user.birthday || '',
    birthdayCalendar: user.birthdayCalendar || 'solar',
    closeBirthEffect: Boolean(user.closeBirthEffect),
    weather: weatherPreferences(user.weather),
    personalDates: Array.isArray(user.personalDates) ? user.personalDates.map(item => ({ ...item })) : [],
    closeSiteEntranceEffect: Boolean(user.closeSiteEntranceEffect),
    closeMajorFestivalEffect: Boolean(user.closeMajorFestivalEffect),
    consoleTabsEnabled: user.consoleTabsEnabled !== false,
    consoleHomeMenuId: user.consoleHomeMenuId || '',
    articleAuthorCardEnabled: user.articleAuthorCardEnabled === true,
    themePreference: ['light', 'dark'].includes(user.themePreference) ? user.themePreference : 'default',
    entranceEffect: normalizeEntranceEffectConfig(user.entranceEffect),
    site: notifications.site ?? true,
    comment: notifications.comment ?? true,
    like: notifications.like ?? false
  }
}

/**
 * 只同步天气面板实际改变的城市、喜欢或隐藏列表。
 * @param {object} previous 操作前的账号天气偏好，首次读取可缺省
 * @returns {Function} 返回合并函数，保留表单中没有被快捷操作修改的字段
 */
export function mergeWeatherUpdates(previous) {
  return (current, weather) => {
    const result = { ...current, scenery: { ...current.scenery } }
    if (weather.city !== previous?.city) result.city = weather.city
    for (const key of ['liked', 'hidden']) {
      if (JSON.stringify(weather.scenery[key]) !== JSON.stringify(previous?.scenery?.[key] || [])) {
        result.scenery[key] = weather.scenery[key]
      }
    }
    return result
  }
}
