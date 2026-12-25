// 介绍条目独立于角色菜单，访客只收到管理员选定的文案和预设图标。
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
