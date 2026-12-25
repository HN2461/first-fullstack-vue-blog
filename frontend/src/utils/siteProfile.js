import { DEFAULT_SITE_ENTRANCE_EFFECT } from './entranceEffects/siteEntranceEffect'

export const SITE_PROFILE_STORAGE_KEY = 'blog-site-profile'

export const DEFAULT_PORTAL_DISPLAY = {
  loginTitle: '回到你的工作台',
  loginTitleEn: 'Welcome back',
  registerTitle: '创建你的账号',
  registerTitleEn: 'Create your account',
  showFeatures: true,
  showAuthStats: true,
  showHomeStats: true,
  statsScope: 'site',
  homeLabel: '技术文章',
  recentLimit: 5,
  recommendedLimit: 4,
  features: [
    { icon: 'book', title: '阅读与检索', detail: '按目录浏览文章，搜索感兴趣的内容', titleEn: 'Read and search', detailEn: 'Browse articles and search by keyword' },
    { icon: 'history', title: '继续阅读', detail: '保存阅读进度，回到上次读到的位置', titleEn: 'Reading history', detailEn: 'Pick up where you left off' },
    { icon: 'star', title: '文章收藏', detail: '收藏常用文章，方便日后查阅', titleEn: 'Favorites', detailEn: 'Keep useful articles close at hand' },
    { icon: 'message', title: '交流与反馈', detail: '分享想法，提出问题和建议', titleEn: 'Feedback', detailEn: 'Share ideas and ask questions' }
  ]
}

export const defaultSiteProfile = {
  portalDisplay: DEFAULT_PORTAL_DISPLAY,
  registrationEnabled: true,
  registrationRoleRequestEnabled: true,
  brandClickTarget: 'home',
  siteIcons: { logoUrl: '/site-pages.png', faviconUrl: '/site-pages.png' },
  brandName: 'Haonan Station',
  icpRegistration: '皖ICP备2026019318号-1',
  policeRegistration: '皖公网安备34122202000573号',
  siteTitle: '浩南驿站',
  siteDescription: '这里是我的个人数字空间。我在这里写技术笔记，整理资料，记录工作与生活，也把有用的经验分享给你。',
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
  try {
    localStorage.setItem(SITE_PROFILE_STORAGE_KEY, JSON.stringify(publicFields(profile)))
  } catch {
    // 禁用本地存储时仍应采用本次接口返回的站点资料。
  }
}

export function getSiteTitleSuffix() {
  return getCachedSiteProfile().siteTitle || defaultSiteProfile.siteTitle
}

export function buildDocumentTitle(routeTitle, siteTitle = getSiteTitleSuffix()) {
  return routeTitle ? `${routeTitle} - ${siteTitle}` : siteTitle
}
