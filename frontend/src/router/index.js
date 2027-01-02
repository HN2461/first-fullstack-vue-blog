import { createRouter, createWebHistory } from 'vue-router'
import { installNavigationFeedback } from './navigationFeedback'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import { registrationClosedTarget } from '@/utils/authRedirect'
import { afterAuthPath } from '@/utils/consoleHome'
import { buildDocumentTitle } from '@/utils/siteProfile'

const HomePage = () => import('@/views/public/HomePage/index.vue')
const ArticleListPage = () => import('@/views/public/ArticleListPage/index.vue')
const ArticleDetailPage = () => import('@/views/public/ArticleDetailPage/index.vue')
const SearchPage = () => import('@/views/public/SearchPage/index.vue')
const LoginPage = () => import('@/views/auth/LoginPage/index.vue')
const RegisterPage = () => import('@/views/auth/RegisterPage/index.vue')
const PasswordResetPage = () => import('@/views/auth/PasswordResetPage/index.vue')
const MediaSharePage = () => import('@/views/public/MediaSharePage/index.vue')
const PublicLayout = () => import('@/views/public/PublicLayout/index.vue')
const ConsoleLayout = () => import('@/views/console/ConsoleLayout/index.vue')
const AdminArticles = () => import('@/views/admin/AdminArticles/index.vue')
const AdminArticleImport = () => import('@/views/admin/AdminArticleImport/index.vue')
const AdminArticleEditor = () => import('@/views/admin/AdminArticleEditor/index.vue')
const AdminCategories = () => import('@/views/admin/AdminCategories/index.vue')
const AdminMigration = () => import('@/views/admin/AdminMigration/index.vue')
const AdminTags = () => import('@/views/admin/AdminTags/index.vue')
const AdminComments = () => import('@/views/admin/AdminComments/index.vue')
const AdminUsers = () => import('@/views/admin/AdminUsers/index.vue')
const AdminOnlineUsers = () => import('@/views/admin/AdminOnlineUsers/index.vue')
const AdminRoles = () => import('@/views/admin/AdminRoles/index.vue')
const AdminMenus = () => import('@/views/admin/AdminMenus/index.vue')
const AdminApprovals = () => import('@/views/admin/AdminApprovals/index.vue')
const AdminStats = () => import('@/views/admin/AdminStats/index.vue')
const AdminMonitor = () => import('@/views/admin/AdminMonitor/index.vue')
const AdminMedia = () => import('@/views/admin/AdminMedia/index.vue')
const AdminMediaShares = () => import('@/views/admin/AdminMediaShares/index.vue')
const AdminArticleShares = () => import('@/views/admin/AdminArticleShares/index.vue')
const AdminNotifications = () => import('@/views/admin/AdminNotifications/index.vue')
const AdminProjectTimeline = () => import('@/views/admin/AdminProjectTimeline/index.vue')
const AdminSettings = () => import('@/views/admin/AdminSettings/index.vue')
const AdminTrash = () => import('@/views/admin/AdminTrash/index.vue')
const MemoPage = () => import('@/views/console/MemoPage/index.vue')
const WorkLogListPage = () => import('@/views/console/WorkJournalPage/WorkLogListPage.vue')
const WorkReportPage = () => import('@/views/console/WorkJournalPage/WorkReportPage.vue')
const WorkEmploymentPage = () => import('@/views/console/WorkJournalPage/WorkEmploymentPage.vue')
const WorkTimeStatsPage = () => import('@/views/console/WorkJournalPage/WorkTimeStatsPage.vue')
const TodoPage = () => import('@/views/console/TodoPage/index.vue')
const DiscussionPage = () => import('@/views/console/DiscussionPage/index.vue')
const BookmarkPage = () => import('@/views/console/BookmarkPage/index.vue')
const LogRelayPage = () => import('@/views/console/LogRelayPage/index.vue')
const ToolsPage = () => import('@/views/console/ToolsPage/index.vue')
const ResumeListPage = () => import('@/views/console/ResumePage/ResumeList.vue')
const ResumeEditorPage = () => import('@/views/console/ResumePage/ResumeEditor.vue')
const ResumeInterviewPage = () => import('@/views/console/ResumePage/InterviewBank.vue')
const ResumeTemplatePage = () => import('@/views/console/ResumePage/TemplateList.vue')
const ResumeExportPage = () => import('@/views/console/ResumePage/ExportRecords.vue')
const LedgerPage = () => import('@/views/console/LedgerPage/index.vue')
const LedgerOverviewPage = () => import('@/views/console/LedgerPage/LedgerOverviewPage.vue')
const LedgerEntriesPage = () => import('@/views/console/LedgerPage/LedgerEntriesPage.vue')
const LedgerDailyPage = () => import('@/views/console/LedgerPage/LedgerDailyPage.vue')
const LedgerMonthlyPage = () => import('@/views/console/LedgerPage/LedgerMonthlyPage.vue')
const LedgerMomentsPage = () => import('@/views/console/LedgerPage/LedgerMomentsPage.vue')
const QuestionBankPage = () => import('@/views/console/QuestionBankPage/index.vue')
const QuestionBankOverviewPage = () => import('@/views/console/QuestionBankPage/QuestionBankOverviewPage.vue')
const QuestionListPage = () => import('@/views/console/QuestionBankPage/QuestionListPage.vue')
const QuestionPaperListPage = () => import('@/views/console/QuestionBankPage/QuestionPaperListPage.vue')
const QuestionPracticePage = () => import('@/views/console/QuestionBankPage/QuestionPracticePage.vue')
const QuestionReviewPage = () => import('@/views/console/QuestionBankPage/QuestionReviewPage.vue')
const QuestionAttemptHistoryPage = () => import('@/views/console/QuestionBankPage/QuestionAttemptHistoryPage.vue')
const QuestionAttemptPage = () => import('@/views/console/QuestionBankPage/QuestionAttemptPage.vue')
const ProfilePage = () => import('@/views/console/ProfilePage/index.vue')
const UnavailablePage = () => import('@/views/console/UnavailablePage/index.vue')

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: PublicLayout,
      children: [
        {
          path: '',
          name: 'Home',
          component: HomePage,
          meta: { title: '首页' }
        },
        { path: 'articles', name: 'PublicArticles', component: ArticleListPage, meta: { title: '公开文章' } },
        { path: 'articles/:slug', name: 'PublicArticle', component: ArticleDetailPage, meta: { title: '文章详情' } },
        { path: 'categories/:category', component: ArticleListPage, meta: { title: '分类文章' } },
        { path: 'tags/:tag', component: ArticleListPage, meta: { title: '标签文章' } }
      ]
    },
    {
      path: '/search',
      redirect: (to) => ({ name: 'ConsoleSearch', query: to.query, hash: to.hash })
    },
    {
      path: '/login',
      name: 'Login',
      component: LoginPage,
      meta: { title: '登录' }
    },
    {
      path: '/register',
      name: 'Register',
      component: RegisterPage,
      meta: { title: '注册' }
    },
    {
      path: '/reset-password',
      name: 'PasswordReset',
      component: PasswordResetPage,
      meta: { title: '设置新密码' }
    },
    {
      path: '/promo',
      name: 'PublicPromo',
      component: () => import('@/views/public/PromoPage/index.vue'),
      meta: { title: '宣传视频' }
    },
    {
      path: '/share/:publicId',
      name: 'PublicMediaShare',
      component: MediaSharePage,
      meta: { title: '资源分享' }
    },
    {
      path: '/s/:publicId',
      name: 'PublicArticleShare',
      component: () => import('@/views/public/ArticleSharePage/index.vue'),
      meta: { title: '共享阅读' }
    },
    {
      path: '/console',
      component: ConsoleLayout,
      meta: {
        title: '知识库',
        requiresAuth: true
      },
      children: [
        {
          path: '',
          name: 'AdminStats',
          component: AdminStats,
          meta: { title: '知识库首页', requiresAuth: true }
        },
        {
          path: 'workbench',
          name: 'PersonalWorkbench',
          component: () => import('@/views/console/PersonalWorkbench/index.vue'),
          meta: { title: '个人工作台', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'articles',
          name: 'ConsoleArticles',
          component: ArticleListPage,
          meta: { title: '全部文章', requiresAuth: true }
        },
        {
          path: 'articles/:slug',
          name: 'ConsoleArticleDetail',
          redirect: (to) => `/console/article-directory/articles/${to.params.slug}`,
          meta: { title: '文章详情', requiresAuth: true, deferTabTitle: true }
        },
        {
          path: 'article-directory',
          name: 'ConsoleArticleDirectory',
          component: ArticleListPage,
          meta: { title: '文章目录', requiresAuth: true }
        },
        {
          path: 'article-directory/articles/:slug',
          name: 'ConsoleDirectoryArticleDetail',
          component: ArticleDetailPage,
          // 文章详情属于高频阅读页，切换控制台标签时保留组件实例和滚动位置。
          meta: {
            title: '文章详情',
            requiresAuth: true,
            deferTabTitle: true,
            pageCacheEnabled: true
          }
        },
        {
          path: 'article-directory/categories/:category',
          name: 'ConsoleDirectoryCategoryArticles',
          component: ArticleListPage,
          meta: { title: '分类文章', requiresAuth: true }
        },
        {
          path: 'article-directory/tags/:tag',
          name: 'ConsoleDirectoryTagArticles',
          component: ArticleListPage,
          meta: { title: '标签文章', requiresAuth: true }
        },
        {
          path: 'categories/:category',
          name: 'ConsoleCategoryArticles',
          component: ArticleListPage,
          meta: { title: '分类文章', requiresAuth: true }
        },
        {
          path: 'tags/:tag',
          name: 'ConsoleTagArticles',
          component: ArticleListPage,
          meta: { title: '标签文章', requiresAuth: true }
        },
        {
          path: 'search',
          name: 'ConsoleSearch',
          component: SearchPage,
          meta: { title: '全文检索', requiresAuth: true }
        },
        {
          path: 'reading-history',
          name: 'ConsoleReadingHistory',
          component: () => import('@/views/console/ReadingHistoryPage/index.vue'),
          meta: { title: '最近阅读', requiresAuth: true }
        },
        {
          path: 'memos',
          name: 'ConsoleMemos',
          component: MemoPage,
          meta: { title: '个人记录', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'feedback',
          name: 'ConsoleFeedback',
          component: () => import('@/views/console/FeedbackPage/index.vue'),
          meta: { title: '意见反馈', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'manage/feedback',
          name: 'AdminFeedback',
          component: () => import('@/views/console/FeedbackPage/index.vue'),
          props: { management: true },
          meta: { title: '反馈管理', requiresAdmin: true }
        },
        {
          path: 'work-journal',
          redirect: '/console/work-journal/daily',
          meta: { title: '工作日记', requiresAuth: true }
        },
        {
          path: 'work-journal/daily',
          name: 'ConsoleWorkJournalDaily',
          component: WorkLogListPage,
          meta: { title: '工作日记 · 日报', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'work-journal/weekly',
          name: 'ConsoleWorkJournalWeekly',
          component: WorkReportPage,
          props: { period: 'week' },
          meta: { title: '工作日记 · 周报', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'work-journal/monthly',
          name: 'ConsoleWorkJournalMonthly',
          component: WorkReportPage,
          props: { period: 'month' },
          meta: { title: '工作日记 · 月报', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'work-journal/employments',
          name: 'ConsoleWorkJournalEmployments',
          component: WorkEmploymentPage,
          meta: { title: '工作日记 · 工作经历', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'work-journal/attendance',
          name: 'ConsoleWorkJournalAttendance',
          component: WorkTimeStatsPage,
          meta: { title: '工作日记 · 工时统计', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'work-journal/trash',
          name: 'ConsoleWorkJournalTrash',
          component: WorkLogListPage,
          props: { trash: true },
          meta: { title: '工作日记 · 回收站', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'todos',
          name: 'ConsoleTodos',
          component: TodoPage,
          meta: { title: '待办清单', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'discussions',
          name: 'ConsoleDiscussions',
          component: DiscussionPage,
          meta: { title: '项目讨论', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'bookmarks',
          name: 'ConsoleBookmarks',
          component: BookmarkPage,
          meta: { title: '书签中转站', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'log-relay',
          name: 'ConsoleLogRelay',
          component: LogRelayPage,
          meta: { title: '日志中转', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'weather-map',
          name: 'ConsoleWeatherMap',
          component: () => import('@/views/console/WeatherMapPage.vue'),
          meta: { title: '天气与地图', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'weather-quota',
          name: 'ConsoleWeatherQuota',
          component: () => import('@/views/console/WeatherQuotaPage.vue'),
          meta: { title: '高德用量', requiresAuth: true, requiresMenuAccess: true }
        },
        {
          path: 'tools',
          name: 'ConsoleTools',
          component: ToolsPage,
          meta: { title: '工具箱', requiresAuth: true, requiresMenuAccess: true, tabKey: 'console-tools' }
        },
        {
          path: 'tools/:toolKey',
          name: 'ConsoleTool',
          component: ToolsPage,
          meta: { title: '工具箱', requiresAuth: true, requiresMenuAccess: true, tabKey: 'console-tools' }
        },
        { path: 'resumes', name: 'ConsoleResumes', component: ResumeListPage, meta: { title: '简历列表', requiresAuth: true, requiresMenuAccess: true } },
        { path: 'resumes/editor', name: 'ConsoleResumeEditor', component: ResumeEditorPage, meta: { title: '简历编辑', requiresAuth: true, requiresMenuAccess: true } },
        { path: 'resume-interviews', name: 'ConsoleResumeInterviews', component: ResumeInterviewPage, meta: { title: '面试问答库', requiresAuth: true, requiresMenuAccess: true } },
        { path: 'resume-templates', name: 'ConsoleResumeTemplates', component: ResumeTemplatePage, meta: { title: '简历模板', requiresAuth: true, requiresMenuAccess: true } },
        { path: 'resume-exports', name: 'ConsoleResumeExports', component: ResumeExportPage, meta: { title: '导出记录', requiresAuth: true, requiresMenuAccess: true } },
        {
          path: 'ledger',
          component: LedgerPage,
          meta: { title: '账本', requiresAuth: true },
          children: [
            {
              path: '',
              redirect: { name: 'ConsoleLedgerOverview' }
            },
            {
              path: 'overview',
              name: 'ConsoleLedgerOverview',
              component: LedgerOverviewPage,
              meta: { title: '账本汇总', requiresAuth: true, requiresMenuAccess: true }
            },
            {
              path: 'entries',
              name: 'ConsoleLedgerEntries',
              component: LedgerEntriesPage,
              meta: { title: '账本明细', requiresAuth: true, requiresMenuAccess: true }
            },
            {
              path: 'daily',
              name: 'ConsoleLedgerDaily',
              component: LedgerDailyPage,
              meta: { title: '账本日表格', requiresAuth: true, requiresMenuAccess: true }
            },
            {
              path: 'monthly',
              name: 'ConsoleLedgerMonthly',
              component: LedgerMonthlyPage,
              meta: { title: '账本月表格', requiresAuth: true, requiresMenuAccess: true }
            },
            {
              path: 'moments',
              name: 'ConsoleLedgerMoments',
              component: LedgerMomentsPage,
              meta: { title: '账本重要记录', requiresAuth: true, requiresMenuAccess: true }
            }
          ]
        },
        {
          path: 'question-bank',
          component: QuestionBankPage,
          meta: { title: '题库', requiresAuth: true },
          children: [
            { path: '', redirect: { name: 'ConsoleQuestionBankOverview' } },
            { path: 'overview', name: 'ConsoleQuestionBankOverview', component: QuestionBankOverviewPage, meta: { title: '题库总览', requiresAuth: true, requiresMenuAccess: true } },
            { path: 'questions', name: 'ConsoleQuestionList', component: QuestionListPage, meta: { title: '题目库', requiresAuth: true, requiresMenuAccess: true } },
            { path: 'papers', name: 'ConsoleQuestionPapers', component: QuestionPaperListPage, meta: { title: '试卷库', requiresAuth: true, requiresMenuAccess: true } },
            { path: 'practice', name: 'ConsoleQuestionPractice', component: QuestionPracticePage, meta: { title: '快速练习', requiresAuth: true, requiresMenuAccess: true } },
            { path: 'review', name: 'ConsoleQuestionReview', component: QuestionReviewPage, meta: { title: '错题复习', requiresAuth: true, requiresMenuAccess: true } },
            { path: 'attempts', name: 'ConsoleQuestionAttempts', component: QuestionAttemptHistoryPage, meta: { title: '作答记录', requiresAuth: true, requiresMenuAccess: true } },
            { path: 'attempts/:id', name: 'ConsoleQuestionAttempt', component: QuestionAttemptPage, meta: { title: '答题工作区', requiresAuth: true, requiresMenuAccess: true } }
          ]
        },
        {
          path: 'profile',
          name: 'ConsoleProfile',
          component: ProfilePage,
          meta: { title: '个人中心', requiresAuth: true }
        },
        {
          path: 'unavailable',
          name: 'ConsoleUnavailable',
          component: UnavailablePage,
          meta: { title: '页面暂未开发', requiresAuth: true, pendingPage: true }
        },
        {
          path: 'manage/articles/import',
          name: 'AdminArticleImport',
          component: AdminArticleImport,
          meta: { title: '文章导入', requiresAdmin: true }
        },
        {
          path: 'write',
          name: 'AdminWriter',
          component: AdminArticleEditor,
          meta: { title: '新建文章', requiresAdmin: true }
        },
        {
          path: 'manage/articles/new',
          name: 'AdminArticleNew',
          component: AdminArticleEditor,
          meta: { title: '新建文章', requiresAdmin: true }
        },
        {
          path: 'manage/articles/:id([a-f\\d]{24})/read',
          name: 'AdminArticlePreview',
          component: ArticleDetailPage,
          meta: { title: '文章预览', requiresAdmin: true, adminArticlePreview: true, deferTabTitle: true }
        },
        {
          path: 'manage/articles/:id([a-f\\d]{24})',
          name: 'AdminArticleEdit',
          component: AdminArticleEditor,
          meta: { title: '编辑文章', requiresAdmin: true }
        },
        {
          path: 'manage/articles',
          name: 'AdminArticles',
          component: AdminArticles,
          meta: { title: '文章管理', requiresAdmin: true }
        },
        {
          path: 'manage/categories',
          name: 'AdminCategories',
          component: AdminCategories,
          meta: { title: '分类管理', requiresAdmin: true }
        },
        {
          path: 'manage/migration',
          name: 'AdminMigration',
          component: AdminMigration,
          meta: { title: '分类编排与文章迁移', requiresAdmin: true }
        },
        {
          path: 'manage/tags',
          name: 'AdminTags',
          component: AdminTags,
          meta: { title: '标签管理', requiresAdmin: true }
        },
        {
          path: 'manage/comments',
          name: 'AdminComments',
          component: AdminComments,
          meta: { title: '评论审核', requiresAdmin: true }
        },
        {
          path: 'manage/users',
          name: 'AdminUsers',
          component: AdminUsers,
          meta: { title: '用户管理', requiresAdmin: true }
        },
        {
          path: 'manage/online-users',
          name: 'AdminOnlineUsers',
          component: AdminOnlineUsers,
          meta: { title: '在线用户', requiresAdmin: true }
        },
        {
          path: 'manage/roles',
          name: 'AdminRoles',
          component: AdminRoles,
          meta: { title: '角色管理', requiresAdmin: true }
        },
        {
          path: 'manage/menus',
          name: 'AdminMenus',
          component: AdminMenus,
          meta: { title: '菜单管理', requiresAdmin: true }
        },
        {
          path: 'manage/approvals',
          name: 'AdminApprovals',
          component: AdminApprovals,
          meta: { title: '权限审批', requiresAdmin: true }
        },
        {
          path: 'manage/media',
          name: 'AdminMedia',
          component: AdminMedia,
          meta: { title: '媒体库', requiresAdmin: true }
        },
        {
          path: 'manage/media-categories',
          name: 'AdminMediaCategories',
          component: () => import('@/views/admin/AdminMedia/MediaCategoriesPage.vue'),
          meta: { title: '资源分类', requiresAdmin: true }
        },
        {
          path: 'manage/media-trash',
          name: 'AdminMediaTrash',
          component: () => import('@/views/admin/AdminMedia/MediaTrashPage.vue'),
          meta: { title: '资源回收站', requiresAdmin: true }
        },
        {
          path: 'manage/media-maintenance',
          name: 'AdminMediaMaintenance',
          component: () => import('@/views/admin/AdminMedia/maintenance/index.vue'),
          meta: { title: '资源维护', requiresAdmin: true }
        },
        {
          path: 'manage/media-shares',
          name: 'AdminMediaShares',
          component: AdminMediaShares,
          meta: { title: '资源分享', requiresAdmin: true }
        },
        {
          path: 'manage/promo-video',
          name: 'AdminPromo',
          component: () => import('@/views/admin/AdminPromo/index.vue'),
          meta: { title: '宣传视频', requiresAdmin: true }
        },
        {
          path: 'manage/article-shares',
          name: 'AdminArticleShares',
          component: AdminArticleShares,
          meta: { title: '共享阅读', requiresAdmin: true }
        },
        {
          path: 'manage/notifications',
          name: 'AdminNotifications',
          component: AdminNotifications,
          meta: { title: '公告管理', requiresAdmin: true }
        },
        {
          path: 'manage/settings',
          name: 'AdminSettings',
          component: AdminSettings,
          meta: { title: '系统设置', requiresAdmin: true }
        },
        {
          path: 'manage/monitor',
          name: 'AdminMonitor',
          component: AdminMonitor,
          meta: { title: '服务监控', requiresAdmin: true }
        },
        {
          path: 'manage/project-timeline',
          name: 'AdminProjectTimeline',
          component: AdminProjectTimeline,
          meta: { title: '项目记录台账', requiresAdmin: true }
        },
        {
          path: 'manage/trash',
          name: 'AdminTrash',
          component: AdminTrash,
          meta: { title: '回收站', requiresAdmin: true }
        }
      ]
    },
    {
      path: '/admin',
      redirect: '/console'
    },
    {
      path: '/admin/:pathMatch(.*)*',
      redirect: (to) => `/console/manage/${to.params.pathMatch || ''}`
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: UnavailablePage,
      meta: { title: '当前页面不存在' }
    }
  ],
  scrollBehavior() {
    return { top: 0 }
  }
})

function getConsoleTargetForLegacyPath(to) {
  if (to.path === '/articles') {
    return { name: 'ConsoleArticles', query: to.query, hash: to.hash }
  }

  const articleMatch = to.path.match(/^\/articles\/([^/]+)$/)
  if (articleMatch) {
    return {
      name: 'ConsoleArticleDetail',
      params: { slug: decodeURIComponent(articleMatch[1]) },
      query: to.query,
      hash: to.hash
    }
  }

  const categoryMatch = to.path.match(/^\/categories\/([^/]+)$/)
  if (categoryMatch) {
    return {
      name: 'ConsoleCategoryArticles',
      params: { category: decodeURIComponent(categoryMatch[1]) },
      query: to.query,
      hash: to.hash
    }
  }

  const tagMatch = to.path.match(/^\/tags\/([^/]+)$/)
  if (tagMatch) {
    return {
      name: 'ConsoleTagArticles',
      params: { tag: decodeURIComponent(tagMatch[1]) },
      query: to.query,
      hash: to.hash
    }
  }

  return null
}

function flattenMenus(items = []) {
  return items.flatMap((item) => [
    item,
    ...flattenMenus(item.children || [])
  ])
}

function findPendingMenuTarget(path, authStore) {
  if (!authStore.isLoggedIn || !path.startsWith('/console')) return null
  if (isImplementedConsolePath(path)) return null

  return flattenMenus(authStore.rootMenus || []).find((menu) => {
    if (!menu.routePath || menu.routePath === '/console') return false
    return path === menu.routePath || path.startsWith(`${menu.routePath}/`)
  }) || null
}

function isImplementedConsolePath(path) {
  const matched = router.resolve(path).matched
  return matched.some((record) => record.name && record.name !== 'NotFound' && record.name !== 'ConsoleUnavailable')
}

installNavigationFeedback(router)

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  if (!authStore.ready) {
    await authStore.restoreSession()
  }

  if (to.name === 'Register') {
    if (authStore.isLoggedIn) return afterAuthPath(to.query.redirect, authStore, router)
    const site = useSiteStore()
    // 直达注册链接时等待公开配置；临时断网仍允许已有账号回到登录页。
    const profile = await site.loadProfile().catch(() => null)
    if (!profile || profile.registrationEnabled === false) return registrationClosedTarget(to.query.redirect)
  }

  const consoleTarget = getConsoleTargetForLegacyPath(to)
  if (consoleTarget && authStore.isLoggedIn) return consoleTarget

  if (to.meta.requiresAuth && !authStore.isLoggedIn) {
    return {
      name: 'Login',
      query: { redirect: to.fullPath }
    }
  }

  if (to.meta.requiresMenuAccess && !authStore.canAccessPath(to.path)) {
    return authStore.isLoggedIn
      ? { name: 'ConsoleUnavailable' }
      : {
          name: 'Login',
          query: { redirect: to.fullPath }
        }
  }

  if (to.path === '/console' && authStore.isLoggedIn && !authStore.isAdmin) {
    return { name: 'ConsoleArticles' }
  }

  const pendingMenuTarget = findPendingMenuTarget(to.path, authStore)
  if (pendingMenuTarget && to.name !== 'ConsoleUnavailable') {
    return {
      name: 'ConsoleUnavailable',
      query: { from: to.fullPath, menu: pendingMenuTarget.code || pendingMenuTarget.id || '' }
    }
  }

  if (to.path === '/console' && authStore.isLoggedIn && !authStore.canAccessPath('/console')) {
    return { name: 'ConsoleUnavailable' }
  }

  if (to.meta.requiresAdmin && !authStore.canAccessPath(to.path)) {
    return authStore.isLoggedIn
      ? { name: 'ConsoleUnavailable' }
      : {
          name: 'Login',
          query: { redirect: to.fullPath }
        }
  }

  return true
})

router.afterEach((to, from, failure) => {
  if (!failure) document.title = buildDocumentTitle(to.meta.title)
})
