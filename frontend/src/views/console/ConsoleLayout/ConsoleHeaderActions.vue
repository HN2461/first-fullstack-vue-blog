<template>
  <div class="enterprise-topnav-actions">
    <PersonalFinder v-if="canFind" />
    <a-tooltip v-if="!compact" :title="canFind ? '统一查找 (Ctrl + K)' : '全文检索'">
      <a-button class="enterprise-icon-action" :aria-label="canFind ? '统一查找' : '全文检索'" @click="search">
        <template #icon><SearchOutlined /></template>
      </a-button>
    </a-tooltip>

    <a-dropdown v-if="createActions.length" :trigger="['click']" placement="bottomRight">
      <a-tooltip :title="compact ? '更多操作' : '快速新建'">
        <a-button class="enterprise-icon-action" :aria-label="compact ? '更多操作' : '快速新建'" aria-haspopup="menu">
          <template #icon>
            <MoreOutlined v-if="compact" />
            <SquarePen v-else :size="16" />
          </template>
        </a-button>
      </a-tooltip>
      <template #overlay>
        <a-menu class="console-quick-menu" @click="handleQuickAction">
          <a-menu-item v-if="compact" key="search">
            <template #icon><SearchOutlined /></template>
            {{ canFind ? '统一查找' : '全文检索' }}
          </a-menu-item>
          <a-menu-divider v-if="compact" />
          <a-menu-item v-for="item in createActions" :key="item.key">
            <template #icon><component :is="item.icon" /></template>
            {{ item.label }}
          </a-menu-item>
        </a-menu>
      </template>
    </a-dropdown>

    <MediaTransferCenter ref="transferCenter" />
    <!-- 临时传输入口放在日历前，任务出现或结束时不挪动日历和通知。 -->
    <!-- 节日面板由 FestivalEffectHost 挂载。切换屏幕宽度时保持同一挂载点。 -->
    <span id="festival-countdown-action" class="enterprise-topnav-action-slot"></span>
    <span class="enterprise-topnav-notifications"><NotificationBell /></span>
    <span class="console-action-divider" aria-hidden="true"></span>

    <a-dropdown
      :trigger="appStore.isMobile ? ['click'] : ['hover']"
      placement="bottomRight"
    >
      <button class="enterprise-profile-button" type="button" aria-label="打开用户菜单" aria-haspopup="menu">
        <a-avatar class="enterprise-avatar" :src="getUserAvatar(authStore.user)">{{ userInitial }}</a-avatar>
        <span class="enterprise-profile-copy">
          <strong>{{ authStore.user?.username || '用户' }}</strong>
          <small>{{ userRoleLabel }}</small>
        </span>
        <DownOutlined />
      </button>
      <template #overlay>
        <a-menu class="console-profile-menu" @click="handleProfileAction">
          <a-menu-item key="profile">
            <template #icon><UserOutlined /></template>
            个人中心
          </a-menu-item>
          <a-menu-item key="reading-history">
            <template #icon><HistoryOutlined /></template>
            最近阅读
          </a-menu-item>
          <a-menu-item v-if="downloads.hasHistory" key="downloads">
            <template #icon><DownloadOutlined /></template>
            下载记录
          </a-menu-item>
          <a-menu-divider />
          <a-menu-item key="home">
            <template #icon><HomeOutlined /></template>
            门户首页
          </a-menu-item>
          <!-- 触屏直接展开选项，避免二级浮层超出窄屏或依赖悬停。 -->
          <component :is="appStore.isMobile ? Menu.ItemGroup : Menu.SubMenu" key="theme">
            <template #icon><SkinOutlined /></template>
            <template #title>
              外观主题
              <span v-if="!appStore.isMobile" class="console-theme-summary">{{ currentThemeLabel }}</span>
            </template>
            <a-menu-item v-for="item in themeOptions" :key="item.key" :disabled="themeSaving">
              <template #icon><component :is="item.icon" :size="14" /></template>
              {{ item.label }}
              <CheckOutlined v-if="appStore.userThemePreference === item.value" class="console-theme-check" aria-label="已选中" />
            </a-menu-item>
          </component>
          <a-menu-item v-if="authStore.canAccessPath('/console/feedback')" key="feedback">
            <template #icon><MessageOutlined /></template>
            意见反馈
          </a-menu-item>
          <a-menu-divider />
          <a-menu-item key="logout" danger>
            <template #icon><LogoutOutlined /></template>
            退出登录
          </a-menu-item>
        </a-menu>
      </template>
    </a-dropdown>
  </div>
</template>

<script setup>
import { defineAsyncComponent } from 'vue'
const PersonalFinder = defineAsyncComponent(() => import('../PersonalWorkbench/PersonalFinder.vue'))
import { navigateMenu } from '@/utils/menuNavigation'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Menu, message } from 'ant-design-vue'
import {
  CheckOutlined, CheckSquareOutlined, DesktopOutlined, DownOutlined, DownloadOutlined,
  FileTextOutlined, FormOutlined, HistoryOutlined, HomeOutlined, LogoutOutlined,
  MessageOutlined, MoreOutlined, PictureOutlined, SearchOutlined,
  SkinOutlined, UserOutlined
} from '@ant-design/icons-vue'
import { Moon, SquarePen, Sun } from '@lucide/vue'
import NotificationBell from '@/components/NotificationBell.vue'
import MediaTransferCenter from '@/components/media-upload/MediaTransferCenter.vue'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useMediaDownloadStore } from '@/stores/mediaDownload'
import { getUserAvatar } from '@/utils/avatar'

const emit = defineEmits(['reading-history'])
const router = useRouter()
const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()
const downloads = useMediaDownloadStore()
const transferCenter = ref(null)
const themeSaving = ref(false)

const userInitial = computed(() => (authStore.user?.username || authStore.user?.email || 'U').slice(0, 1).toUpperCase())
const userRoleLabel = computed(() => {
  if (authStore.user?.isSuperAdmin || authStore.user?.role === 'super_admin') return '超级管理员'
  return authStore.isAdmin ? '管理员' : '普通用户'
})
const themeOptions = [
  { key: 'theme-light', value: 'light', label: '浅色模式', shortLabel: '浅色', icon: Sun },
  { key: 'theme-dark', value: 'dark', label: '深色模式', shortLabel: '深色', icon: Moon },
  { key: 'theme-default', value: 'default', label: '跟随站点默认', shortLabel: '跟随站点', icon: DesktopOutlined }
]
const currentThemeLabel = computed(() => themeOptions.find(item => item.value === appStore.userThemePreference)?.shortLabel)

// 权限匹配使用业务路径，打开备忘录时再附加创建参数。
const quickActions = [
  { key: 'article', label: '新建文章', path: '/console/manage/articles/new', icon: FileTextOutlined },
  { key: 'media', label: '上传媒体资产', path: '/console/manage/media', icon: PictureOutlined },
  { key: 'memo', label: '新建备忘录', path: '/console/memos', query: { create: '1' }, icon: FormOutlined },
  { key: 'todo', label: '新建待办清单', path: '/console/todos', icon: CheckSquareOutlined }
]
const createActions = computed(() => quickActions.filter(item => authStore.canAccessPath(item.path)))
// 没有新建权限时保留独立搜索，不显示只有一项的“更多”菜单。
const compact = computed(() => appStore.viewportWidth <= 480 && createActions.value.length > 0)

const canFind = computed(() => authStore.menuPaths?.includes('/console/workbench'))
function search() {
  if (canFind.value) window.dispatchEvent(new Event('personal-find'))
  else navigateMenu(router, '/console/search')
}

function handleQuickAction({ key }) {
  if (key === 'search') return search()
  const action = createActions.value.find(item => item.key === key)
  if (action) return navigateMenu(router, { path: action.path, query: action.query })
}

async function handleProfileAction({ key }) {
  const theme = themeOptions.find(item => item.key === key)
  if (theme) {
    if (themeSaving.value || theme.value === appStore.userThemePreference) return
    themeSaving.value = true
    try {
      await appStore.setUserThemePreference(theme.value)
    } catch (error) {
      message.error(error.message || '主题偏好保存失败')
    } finally {
      themeSaving.value = false
    }
    return
  }

  if (key === 'profile') return navigateMenu(router, '/console/profile')
  if (key === 'reading-history') return emit('reading-history')
  if (key === 'downloads') return transferCenter.value?.showDownloadHistory()
  if (key === 'home') return navigateMenu(router, '/')
  if (key === 'feedback' && authStore.canAccessPath('/console/feedback')) {
    return navigateMenu(router, { path: '/console/feedback', query: { create: '1', from: route.path } })
  }
  // 菜单扩展或权限变化时，未知操作不能触发退出。
  if (key === 'logout') {
    await authStore.logout()
    appStore.resetToSiteDefault()
    navigateMenu(router, '/')
  }
}
</script>

<style scoped>
.console-action-divider {
  width: 1px;
  height: 18px;
  margin: 0 8px;
  background: var(--console-border);
}

:root[data-device='mobile'] .console-action-divider {
  display: none;
}

.console-quick-menu,
.console-profile-menu {
  min-width: 156px;
  max-height: calc(100dvh - var(--console-header-height) - 24px);
  overflow-y: auto;
}

.console-profile-menu {
  min-width: 184px;
}

.console-theme-summary {
  margin-left: 12px;
  color: var(--console-text-secondary);
  font-size: 12px;
}

.console-theme-check {
  margin-left: 10px;
  color: var(--console-primary);
}
</style>
