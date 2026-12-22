<template>
  <a-dropdown
    v-model:open="dropdownVisible"
    :trigger="['click']"
    :disabled="notificationStore.popupVisible || timelineVisible || detailVisible"
    overlay-class-name="announce-bell-dropdown"
    placement="bottomRight"
  >
    <a-badge
      :count="totalBadgeCount"
      :overflow-count="99"
      size="small"
      :class="['announce-bell-badge', { 'announce-bell-badge--active': totalBadgeCount > 0 }]"
    >
      <a-button
        :class="['enterprise-icon-action announce-bell-btn', { 'announce-bell-btn--active': totalBadgeCount > 0 }]"
        type="text"
        aria-label="公告与消息"
        title="公告与消息"
      >
        <template #icon><BellOutlined /></template>
      </a-button>
    </a-badge>
    <template #overlay>
      <div class="notify-dropdown-panel">
        <a-tabs v-model:active-key="activeTab" size="small">
          <a-tab-pane key="announcements">
            <template #tab>
              <NotificationTabLabel label="公告与通知" :count="notificationStore.unreadCount" />
            </template>
          </a-tab-pane>
          <a-tab-pane key="messages">
            <template #tab>
              <NotificationTabLabel label="消息" :count="discussionNotification.unreadCount.value" />
            </template>
          </a-tab-pane>
        </a-tabs>
        <AnnouncementDropdownPanel
          v-if="activeTab === 'announcements'"
          :announcements="announcementList"
          :loading="loading"
          :has-unread="notificationStore.hasUnread"
          :can-manage="canManageNotifications"
          :get-level-text="getLevelText"
          :get-level-color="getLevelColor"
          :format-time-ago="formatTimeAgo"
          :get-snippet="getSnippet"
          @select="handleItemClick"
          @mark-all-read="handleMarkAllRead"
          @view-all="handleViewAll"
          @manage="handleManageAnnouncements"
        />
        <MessageDropdownPanel
          v-if="activeTab === 'messages'"
          :messages="discussionMessages"
          :format-time-ago="formatTimeAgo"
          @select="handleDiscussionMessageClick"
          @clear="clearDiscussionMessages"
          @view-discussions="handleViewDiscussions"
        />
      </div>
    </template>
  </a-dropdown>

  <AnnouncementDetailModal
    v-model:open="detailVisible"
    :announcement="detailData"
    :get-level-text="getLevelText"
    :get-level-color="getLevelColor"
    :format-date="formatDate"
  />
  <AnnouncementTimelineModal
    v-model:open="timelineVisible"
    :announcements="timelineList"
    :loading="timelineLoading"
    :has-unread="notificationStore.hasUnread"
    :get-level-text="getLevelText"
    :get-level-color="getLevelColor"
    :format-date="formatDate"
    :get-snippet="getSnippet"
    @select="handleTimelineItemClick"
    @mark-all-read="handleMarkAllRead"
  />
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { BellOutlined } from '@ant-design/icons-vue'
import { useNotificationStore } from '@/stores/notification'
import { useAuthStore } from '@/stores/auth'
import { listPublicAnnouncements } from '@/services/public'
import { useDiscussionNotifications } from '@/composables/useDiscussionNotifications'
import AnnouncementDetailModal from '@/components/announcement/AnnouncementDetailModal.vue'
import AnnouncementDropdownPanel from '@/components/announcement/AnnouncementDropdownPanel.vue'
import AnnouncementTimelineModal from '@/components/announcement/AnnouncementTimelineModal.vue'
import MessageDropdownPanel from '@/components/notification/MessageDropdownPanel.vue'
import NotificationTabLabel from '@/components/notification/NotificationTabLabel.vue'

const router = useRouter()
const notificationStore = useNotificationStore()
const authStore = useAuthStore()
const discussionNotification = useDiscussionNotifications()

const dropdownVisible = ref(false)
const activeTab = ref('announcements')
const loading = ref(false)
const announcementList = ref([])
const detailVisible = ref(false)
const detailData = ref(null)
const timelineVisible = ref(false)
const timelineLoading = ref(false)
const timelineList = ref([])
const canManageNotifications = computed(() => authStore.canAccessPath('/console/manage/notifications'))
const discussionMessages = computed(() => discussionNotification.messages.value)
const totalBadgeCount = computed(() => notificationStore.unreadCount + discussionNotification.unreadCount.value)

let pollTimer = null

const levelMap = {
  info: { text: '功能更新', color: 'blue' },
  warning: { text: '重要提醒', color: 'orange' },
  error: { text: '紧急高危', color: 'red' }
}

function getLevelText(level) {
  return levelMap[level]?.text || '提示'
}

function getLevelColor(level) {
  return levelMap[level]?.color || 'blue'
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`
  return formatDate(dateStr)
}

function getSnippet(text, maxLength = 60) {
  if (!text) return ''
  const normalized = text.replace(/\n/g, ' ')
  const snippet = normalized.slice(0, maxLength)
  return normalized.length > maxLength ? snippet + '…' : snippet
}

async function loadAnnouncementList() {
  loading.value = true
  try {
    const result = await listPublicAnnouncements({ pageSize: 10 })
    announcementList.value = result.items || []
  } catch {
    announcementList.value = []
  } finally {
    loading.value = false
  }
}

async function loadTimelineList() {
  timelineLoading.value = true
  try {
    const result = await listPublicAnnouncements({ pageSize: 50 })
    timelineList.value = result.items || []
  } catch {
    timelineList.value = []
  } finally {
    timelineLoading.value = false
  }
}

function handleItemClick(item) {
  markLocalAnnouncementRead(item)
  dropdownVisible.value = false
  if (openSystemNotification(item)) return
  detailData.value = item
  detailVisible.value = true
}

function handleTimelineItemClick(item) {
  markLocalAnnouncementRead(item)
  timelineVisible.value = false
  if (openSystemNotification(item)) return
  detailData.value = item
  detailVisible.value = true
}

function openSystemNotification(item) {
  if (item.type !== 'system') return false
  const link = item.link || ''
  // 仅允许识别过的站内目标，兼容旧版审批结果中的个人页地址。
  if (link === '/console/profile' || /^\/console\/profile\?section=permission&request=[a-f\d]{24}$/i.test(link)) {
    router.push(link === '/console/profile' ? '/console/profile?section=permission' : link)
    return true
  }
  if (!/^\/console\/(?:manage\/)?feedback\?id=[a-f\d]{24}$/i.test(link)
    && !/^\/console\/articles\/[\w%-]+$/.test(link)) return false
  router.push(link)
  return true
}

function markLocalAnnouncementRead(item) {
  if (item.isRead) return
  notificationStore.markRead(item.id)
  item.isRead = true
  const dropdownItem = announcementList.value.find((record) => record.id === item.id)
  if (dropdownItem) dropdownItem.isRead = true
  const timelineItem = timelineList.value.find((record) => record.id === item.id)
  if (timelineItem) timelineItem.isRead = true
}

async function handleMarkAllRead() {
  await notificationStore.markAllRead()
  announcementList.value.forEach(item => { item.isRead = true })
  timelineList.value.forEach(item => { item.isRead = true })
}

function handleViewAll() {
  dropdownVisible.value = false
  timelineVisible.value = true
  loadTimelineList()
}

function handleManageAnnouncements() {
  dropdownVisible.value = false
  router.push('/console/manage/notifications')
}

function handleDiscussionMessageClick(item) {
  dropdownVisible.value = false
  discussionNotification.openMessage(item)
}

function handleViewDiscussions() {
  dropdownVisible.value = false
  discussionNotification.openDiscussions()
}

function clearDiscussionMessages() {
  discussionNotification.clearMessages()
}

// 自动公告可能在展开列表后返回，统一收起低层浮框。
watch([() => notificationStore.popupVisible, timelineVisible, detailVisible], ([popup, timeline, detail]) => {
  if (popup || timeline || detail) dropdownVisible.value = false
  if (popup) {
    timelineVisible.value = false
    detailVisible.value = false
  }
})

// 下拉面板展开时刷新列表
watch(dropdownVisible, (visible) => {
  if (visible && authStore.isLoggedIn) {
    loadAnnouncementList()
  }
})

// 登录状态变化时刷新未读数
watch(() => authStore.isLoggedIn, (logged) => {
  if (logged) {
    notificationStore.fetchUnreadCount()
  } else {
    notificationStore.reset()
  }
})

onMounted(() => {
  if (authStore.isLoggedIn) {
    notificationStore.fetchUnreadCount()
    notificationStore.fetchPopupAnnouncements()
  }
  // 每60秒轮询未读数
  pollTimer = setInterval(() => {
    if (authStore.isLoggedIn) {
      notificationStore.fetchUnreadCount()
    }
  }, 60000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<style>
/* 注意：dropdown overlay 挂载在 body 下，不用 scoped */
.announce-bell-dropdown .ant-dropdown-content {
  padding: 0;
  overflow: hidden;
  border-radius: 10px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12);
}
</style>

<style scoped>
.announce-bell-btn {
  border: 0 !important;
  box-shadow: none !important;
}

.announce-bell-btn--active :deep(.anticon) {
  color: var(--console-primary, #1668dc);
  transform-origin: 50% 8%;
  animation: announce-bell-swing 1.6s ease-in-out infinite;
}

.announce-bell-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.announce-bell-badge--active::after {
  position: absolute;
  inset: 6px;
  border: 1px solid var(--console-primary, #1668dc);
  border-radius: 8px;
  animation: announce-bell-pulse 1.6s ease-out infinite;
  content: '';
  opacity: 0;
  pointer-events: none;
}

.announce-bell-badge :deep(.ant-badge-count) {
  top: 5px;
  right: 5px;
  transform: translate(50%, -50%);
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  border-radius: 8px;
  font-size: 11px;
  line-height: 16px;
  box-shadow: none;
}

@keyframes announce-bell-swing {
  0%, 42%, 100% {
    transform: rotate(0deg);
  }

  8% {
    transform: rotate(12deg);
  }

  18% {
    transform: rotate(-10deg);
  }

  28% {
    transform: rotate(7deg);
  }
}

@keyframes announce-bell-pulse {
  0% {
    opacity: 0.34;
    transform: scale(0.82);
  }

  70%, 100% {
    opacity: 0;
    transform: scale(1.16);
  }
}

@media (prefers-reduced-motion: reduce) {
  .announce-bell-btn--active :deep(.anticon),
  .announce-bell-badge--active::after {
    animation: none;
  }
}

.notify-dropdown-panel {
  width: 380px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--console-surface, #fff);
}

.notify-dropdown-panel :deep(.ant-tabs-nav) {
  margin: 0;
  padding: 0 14px;
  border-bottom: 1px solid var(--console-border, #e5e7eb);
}

.notify-dropdown-panel :deep(.ant-tabs-tab) {
  padding: 10px 0;
}

.notify-dropdown-panel :deep(.announce-panel),
.notify-dropdown-panel :deep(.message-panel) {
  width: 100%;
  border-radius: 0;
}

@media (max-width: 640px) {
  .notify-dropdown-panel {
    width: min(92vw, 380px);
  }
}
</style>
