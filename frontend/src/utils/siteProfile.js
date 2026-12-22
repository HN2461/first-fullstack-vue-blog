import { DEFAULT_SITE_ENTRANCE_EFFECT } from './entranceEffects/siteEntranceEffect'

const SITE_PROFILE_STORAGE_KEY = 'blog-site-profile'

export const defaultSiteProfile = {
  brandName: 'Knowledge OS',
  icpRegistration: '皖ICP备2026019318号-1',
  policeRegistration: '皖公网安备34122202000573号',
  siteTitle: '浩南的全栈博客系统',
  siteDescription: '一个持续建设的个人技术知识库，记录前端、后端、数据库、项目部署与日常实践。',
  authorName: '浩南',
  commentEnabled: true,
  defaultTheme: 'light',
  homeGalleryEnabled: true,
  systemVersion: 'v1.0.0',
  accountRecovery: {
    enabled: true,
    instructions: '请联系站点管理员核验身份，核验通过后将获得一次性密码重置链接。',
    contactHours: '',
    qq: { enabled: false, account: '', allowLaunch: true, qrCodeUrl: '' },
    wechat: { enabled: false, account: '', qrCodeUrl: '' },
    email: { enabled: false, address: '' }
  },
  siteEntranceEffect: { ...DEFAULT_SITE_ENTRANCE_EFFECT }
}

// 旧版本可能把整份管理员表单写入公开缓存，丢弃结构不符的历史数据，等待公开接口刷新。
function publicFields(profile) {
  if (profile?.accountRecovery?.qq?.qrCode || profile?.accountRecovery?.wechat?.qrCode) {
    return { ...defaultSiteProfile }
  }
  return Object.fromEntries(Object.entries(defaultSiteProfile).map(([key, fallback]) => [key, profile?.[key] ?? fallback]))
}

export function getCachedSiteProfile() {
  try {
    const raw = localStorage.getItem(SITE_PROFILE_STORAGE_KEY)
    if (!raw) return { ...defaultSiteProfile }
    const profile = publicFields(JSON.parse(raw))
    if (raw !== JSON.stringify(profile)) setCachedSiteProfile(profile)
    return profile
  } catch {
    return { ...defaultSiteProfile }
  }
}

export function setCachedSiteProfile(profile) {
  localStorage.setItem(SITE_PROFILE_STORAGE_KEY, JSON.stringify(publicFields(profile)))
}

export function getSiteTitleSuffix() {
  return getCachedSiteProfile().siteTitle || defaultSiteProfile.siteTitle
}

export function buildDocumentTitle(routeTitle, siteTitle = getSiteTitleSuffix()) {
  return routeTitle ? `${routeTitle} - ${siteTitle}` : siteTitle
}
