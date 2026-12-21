<template>
  <div class="profile-page">
    <!-- 左侧卡片：个人信息 + Tab -->
    <div class="profile-sidebar">
      <div class="sidebar-card">
        <!-- 头像区域 -->
        <div class="avatar-section">
          <button
            class="avatar-wrapper"
            type="button"
            aria-label="预览头像"
            @click="openAvatarPreview"
          >
            <a-avatar :size="72" :src="userAvatar" class="user-avatar">
              {{ userInitial }}
            </a-avatar>
            <div class="avatar-overlay">
              <EyeOutlined v-if="userAvatar" />
              <CameraOutlined v-else />
            </div>
            <input
              ref="avatarInputRef"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              style="display: none"
              @change="handleAvatarFileSelect"
            />
          </button>
          <h3 class="user-name">{{ authStore.user?.username || '未设置昵称' }}</h3>
          <p class="user-email">{{ authStore.user?.email || '未绑定邮箱' }}</p>
          <a-tag :color="roleMeta.color" class="role-tag">
            {{ roleMeta.label }}
          </a-tag>
        </div>

        <!-- 头像裁剪弹窗 -->
        <a-modal
          v-model:open="cropperVisible"
          title="裁剪头像"
          :confirm-loading="uploadingAvatar"
          :width="720"
          :destroy-on-close="true"
          ok-text="确认上传"
          cancel-text="取消"
          @ok="handleCropConfirm"
          @cancel="handleCropCancel"
        >
          <div v-if="cropperSrc" class="avatar-cropper-modal__body">
            <AvatarCropper
              ref="avatarCropperRef"
              :src="cropperSrc"
              :compress="0.9"
              :aspect-ratio="1"
            />
          </div>
          <div class="avatar-cropper-modal__tip">
            <p>拖拽调整裁剪区域，滚轮缩放图片。上传后图片将裁剪为正方形。</p>
          </div>
        </a-modal>

        <!-- 统计数据 -->
        <div class="stats-section">
          <div class="stat-item">
            <span class="stat-num">{{ userStats.articles }}</span>
            <span class="stat-label">文章</span>
          </div>
          <div class="stat-item">
            <span class="stat-num">{{ userStats.comments }}</span>
            <span class="stat-label">评论</span>
          </div>
          <div class="stat-item">
            <span class="stat-num">{{ userStats.likes }}</span>
            <span class="stat-label">获赞</span>
          </div>
        </div>

        <!-- Tab 切换 -->
        <div class="tab-list">
          <div
            v-for="tab in tabs"
            :key="tab.key"
            class="tab-item"
            :class="{ active: activeTab === tab.key }"
            @click="activeTab = tab.key"
          >
            <component :is="tab.icon" />
            <span>{{ tab.label }}</span>
            <RightOutlined class="tab-arrow" />
          </div>
        </div>
      </div>
    </div>

    <!-- 右侧卡片：内容展示 -->
    <div class="profile-main">
      <div class="main-card">
        <!-- 基本资料 -->
        <div v-show="activeTab === 'basic'" class="tab-content">
          <h3 class="content-title">基本资料</h3>
          <div class="profile-avatar-panel">
            <button
              class="profile-avatar-preview-action"
              type="button"
              :aria-label="hasCustomAvatar ? '预览头像' : '预览默认头像'"
              @click="openAvatarPreview"
            >
              <a-avatar :size="72" :src="userAvatar" class="profile-avatar-preview">
              {{ userInitial }}
              </a-avatar>
            </button>
            <div class="profile-avatar-panel__body">
              <strong>个人头像</strong>
              <span>头像会同步展示在顶部用户区、个人信息页和互动场景。</span>
            </div>
            <a-space>
              <a-button @click="triggerAvatarUpload">
                <template #icon><CameraOutlined /></template>
                更新头像
              </a-button>
              <a-button danger :disabled="!hasCustomAvatar" :loading="deletingAvatar" @click="handleDeleteAvatar">
                删除头像
              </a-button>
            </a-space>
          </div>
          <a-form
            :model="profileForm"
            @finish="handleSaveProfile"
            layout="vertical"
            class="profile-form"
          >
            <a-row :gutter="24">
              <a-col :span="12">
                <a-form-item label="昵称" name="username">
                  <a-input
                    v-model:value="profileForm.username"
                    placeholder="请输入昵称"
                    :maxlength="32"
                    show-count
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="邮箱">
                  <a-input
                    :value="authStore.user?.email"
                    disabled
                    placeholder="未绑定邮箱"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <GenderPreference v-model="profileForm.gender" />
              </a-col>
            </a-row>
            <a-form-item label="个人简介" name="bio">
              <a-textarea
                v-model:value="profileForm.bio"
                placeholder="介绍一下自己..."
                :maxlength="240"
                :rows="4"
                show-count
              />
            </a-form-item>
            <a-row :gutter="24">
              <a-col :span="12">
                <a-form-item label="个人网站" name="website">
                  <a-input
                    v-model:value="profileForm.website"
                    placeholder="https://example.com"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="所在地" name="location">
                  <a-input
                    v-model:value="profileForm.location"
                    placeholder="城市/地区"
                  />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item>
              <a-button type="primary" html-type="submit" :loading="saving">
                保存修改
              </a-button>
            </a-form-item>
          </a-form>
        </div>

        <!-- 日期提醒 -->
        <div v-show="activeTab === 'dates'" class="tab-content">
          <h3 class="content-title">日期提醒</h3>
          <a-form
            :model="profileForm"
            layout="vertical"
            class="profile-form"
            @finish="handleSaveProfile"
          >
            <BirthdayPreference
              v-model:birthday="profileForm.birthday"
              v-model:birthday-calendar="profileForm.birthdayCalendar"
              v-model:close-birth-effect="profileForm.closeBirthEffect"
            />
            <PersonalDateSettings v-model="profileForm.personalDates" />
            <a-form-item>
              <a-button type="primary" html-type="submit" :loading="saving">
                保存日期设置
              </a-button>
            </a-form-item>
          </a-form>
        </div>

        <!-- 界面偏好 -->
        <div v-show="activeTab === 'preferences'" class="tab-content">
          <h3 class="content-title">界面偏好</h3>
          <a-form
            :model="profileForm"
            layout="vertical"
            class="profile-form"
            @finish="handleSaveProfile"
          >
            <ThemePreference
              v-model="profileForm.themePreference"
              :site-default-theme="appStore.siteDefaultTheme"
            />
            <WeatherPreference v-if="authStore.canAccessPath('/console/weather-map')" :value="profileForm.weather" />
            <WorkspaceTabsPreference v-model="profileForm.consoleTabsEnabled" />
            <EntranceEffectSettings v-model:value="profileForm.entranceEffect" />
            <SiteEntrancePreference v-model:value="profileForm.closeSiteEntranceEffect" />
            <FestivalPreference v-model:value="profileForm.closeMajorFestivalEffect" />
            <ArticleAuthorPreference v-model="profileForm.articleAuthorCardEnabled" />
            <a-form-item>
              <a-button type="primary" html-type="submit" :loading="saving">
                保存界面设置
              </a-button>
            </a-form-item>
          </a-form>
        </div>

        <!-- 安全设置 -->
        <div v-show="activeTab === 'security'" class="tab-content">
          <h3 class="content-title">修改密码</h3>
          <a-form
            ref="passwordFormRef"
            :model="passwordForm"
            :rules="passwordRules"
            @finish="handleChangePassword"
            layout="vertical"
            class="password-form"
          >
            <a-form-item label="原密码" name="oldPassword">
              <a-input-password
                v-model:value="passwordForm.oldPassword"
                placeholder="请输入原密码"
              />
            </a-form-item>
            <a-form-item label="新密码" name="newPassword">
              <a-input-password
                v-model:value="passwordForm.newPassword"
                placeholder="请输入新密码（至少8位）"
              />
            </a-form-item>
            <a-form-item label="确认新密码" name="confirmPassword">
              <a-input-password
                v-model:value="passwordForm.confirmPassword"
                placeholder="请再次输入新密码"
              />
            </a-form-item>
            <a-form-item>
              <a-button type="primary" html-type="submit" :loading="changingPassword">
                修改密码
              </a-button>
            </a-form-item>
          </a-form>

          <div class="vault-password-panel">
            <div class="vault-password-panel__heading">
              <div>
                <h3 class="content-title">密码箱密码修改</h3>
                <p>{{ vaultPasswordStatus.configured ? '修改后当前密码箱会话会立即失效，需要重新解锁。' : '当前还没有设置密码，设置后即可保护密码箱资源。' }}</p>
              </div>
              <a-tag :color="vaultPasswordStatus.configured ? 'green' : 'orange'" :bordered="false">
                {{ vaultPasswordStatus.configured ? '已设置' : '未设置' }}
              </a-tag>
            </div>
            <a-form
              :model="vaultPasswordForm"
              :rules="vaultPasswordRules"
              layout="vertical"
              class="password-form"
              @finish="handleChangeVaultPassword"
            >
              <a-form-item v-if="vaultPasswordStatus.configured" label="当前密码" name="oldPassword">
                <a-input-password v-model:value="vaultPasswordForm.oldPassword" placeholder="请输入当前密码箱密码" />
              </a-form-item>
              <a-form-item label="新密码" name="newPassword">
                <a-input-password v-model:value="vaultPasswordForm.newPassword" placeholder="请输入密码箱密码（至少 8 位）" />
              </a-form-item>
              <a-form-item label="确认新密码" name="confirmPassword">
                <a-input-password v-model:value="vaultPasswordForm.confirmPassword" placeholder="请再次输入密码箱密码" />
              </a-form-item>
              <a-form-item>
                <a-button type="primary" html-type="submit" :loading="changingVaultPassword">
                  {{ vaultPasswordStatus.configured ? '修改密码箱密码' : '设置密码箱密码' }}
                </a-button>
              </a-form-item>
            </a-form>
          </div>

          <!-- 登录记录 -->
          <h3 class="content-title" style="margin-top: 32px">登录记录</h3>
          <div v-if="loadingLoginRecords" class="record-loading">正在加载登录记录...</div>
          <div v-else-if="loginRecords.length" class="record-list">
            <div class="record-item" v-for="record in loginRecords" :key="record.id">
              <div class="record-icon"><DesktopOutlined /></div>
              <div class="record-info">
                <span class="record-title">{{ record.device || '未知设备' }}</span>
                <span class="record-desc">登录时间：{{ formatDate(record.loginAt) }}</span>
              </div>
              <a-tag v-if="record.current" color="green">当前会话</a-tag>
              <a-tag v-else-if="record.status === 'online'" color="blue">在线</a-tag>
            </div>
          </div>
          <a-empty
            v-else
            description="暂无登录记录"
            :image-style="{ height: '48px' }"
          />
        </div>

        <!-- 账号绑定 -->
        <div v-show="activeTab === 'binding'" class="tab-content">
          <h3 class="content-title">第三方账号绑定</h3>
          <div class="binding-list">
            <div class="binding-item" v-for="item in bindings" :key="item.key">
              <div class="binding-info">
                <span class="binding-icon" :style="{ color: item.color }">
                  <component :is="item.icon" />
                </span>
                <div>
                  <span class="binding-name">{{ item.name }}</span>
                  <span class="binding-desc">{{ item.desc }}</span>
                </div>
              </div>
              <a-button
                :type="item.bound ? 'default' : 'primary'"
                size="small"
                disabled
              >
                {{ item.bound ? '已绑定' : '去绑定' }}
              </a-button>
            </div>
          </div>
          <p class="feature-hint">第三方绑定模块已预留，后续接入正式授权接口。</p>
        </div>

        <!-- 通知设置 -->
        <div v-show="activeTab === 'notification'" class="tab-content">
          <h3 class="content-title">通知偏好</h3>
          <div class="setting-list">
            <div class="setting-item">
              <div class="setting-info">
                <span class="setting-title">邮件通知</span>
                <span class="setting-desc">接收评论回复、系统通知等邮件</span>
              </div>
              <a-switch v-model:checked="notificationSettings.email" />
            </div>
            <div class="setting-item">
              <div class="setting-info">
                <span class="setting-title">站内消息</span>
                <span class="setting-desc">接收站内私信和系统消息</span>
              </div>
              <a-switch v-model:checked="notificationSettings.site" />
            </div>
            <div class="setting-item">
              <div class="setting-info">
                <span class="setting-title">评论提醒</span>
                <span class="setting-desc">有人评论您的文章时通知</span>
              </div>
              <a-switch v-model:checked="notificationSettings.comment" />
            </div>
            <div class="setting-item">
              <div class="setting-info">
                <span class="setting-title">点赞提醒</span>
                <span class="setting-desc">有人点赞您的文章时通知</span>
              </div>
              <a-switch v-model:checked="notificationSettings.like" />
            </div>
          </div>
          <div class="notification-actions">
            <a-button type="primary" :loading="savingNotifications" @click="handleSaveNotifications">
              保存通知设置
            </a-button>
          </div>
        </div>

        <!-- 权限申请 -->
        <div v-show="activeTab === 'permission'" class="tab-content">
          <div class="permission-header">
            <div>
              <h3 class="content-title">权限申请</h3>
              <p>选择需要申请的角色并提交说明后，由超级管理员统一审批。</p>
            </div>
            <a-button type="primary" :disabled="hasPendingPermissionRequest" @click="openPermissionApplication">
              提交申请
            </a-button>
          </div>

          <div class="role-summary">
            <span>当前角色</span>
            <a-space wrap size="small">
              <a-tag
                v-for="role in authStore.user?.roles || []"
                :key="role.id || role.code"
                :color="role.isSuperAdmin ? 'red' : 'blue'"
                :bordered="false"
              >
                {{ role.name || role.code }}
              </a-tag>
              <a-tag v-if="!authStore.user?.roles?.length" :bordered="false">未分配</a-tag>
            </a-space>
          </div>

          <h3 class="content-title" style="margin-top: 28px">申请记录</h3>
          <div v-if="loadingPermissionRequests" class="record-loading">正在加载申请记录...</div>
          <div v-else-if="permissionRequests.length" class="permission-request-list">
            <div v-for="item in permissionRequests" :key="item.id" class="permission-request-item">
              <div>
                <strong>{{ item.targetRole?.name || '管理员基础角色' }}</strong>
                <p>{{ item.reason }}</p>
                <small v-if="item.rejectReason">驳回原因：{{ item.rejectReason }}</small>
              </div>
              <div class="permission-request-meta">
                <a-tag :color="getPermissionStatusMeta(item.status).color" :bordered="false">
                  {{ getPermissionStatusMeta(item.status).label }}
                </a-tag>
                <span>{{ formatDate(item.createdAt) }}</span>
              </div>
            </div>
          </div>
          <a-empty v-else description="暂无权限申请记录" :image-style="{ height: '48px' }" />
        </div>
      </div>
    </div>
  </div>

  <a-modal
    v-model:open="applicationVisible"
    title="提交权限申请"
    ok-text="提交申请"
    cancel-text="取消"
    :confirm-loading="submittingApplication"
    :destroy-on-close="true"
    @ok="submitPermissionApplication"
  >
    <a-form ref="applicationFormRef" :model="applicationForm" :rules="applicationRules" layout="vertical">
      <a-form-item label="申请角色" name="targetRoleId">
        <a-select
          v-model:value="applicationForm.targetRoleId"
          :loading="loadingApplicationRoles"
          :options="applicationRoleOptions"
          show-search
          option-filter-prop="label"
          placeholder="请选择要申请的角色"
        />
      </a-form-item>
      <a-form-item label="申请说明" name="reason">
        <a-textarea
          v-model:value="applicationForm.reason"
          :rows="5"
          :maxlength="500"
          show-count
          placeholder="请说明申请后台管理权限的用途，例如内容运营、评论审核或系统配置维护。"
        />
      </a-form-item>
    </a-form>
  </a-modal>

  <a-modal
    v-model:open="avatarPreviewVisible"
    title="头像预览"
    :footer="null"
    :width="720"
    centered
    :body-style="{ maxHeight: '72vh', overflow: 'auto' }"
  >
    <div class="avatar-preview-modal">
      <img v-if="userAvatar" :src="userAvatar" alt="头像预览">
      <a-empty v-else description="当前暂无头像" :image-style="{ height: '48px' }" />
    </div>
  </a-modal>
</template>

<script setup>
import { reactive, ref, computed, onMounted, watch } from 'vue'
import WeatherPreference from './components/WeatherPreference.vue'
import { weatherPreferences } from '@/components/weather/weather'
import { message } from 'ant-design-vue'
import {
  UserOutlined,
  CalendarOutlined,
  SafetyOutlined,
  LinkOutlined,
  BellOutlined,
  KeyOutlined,
  CameraOutlined,
  DesktopOutlined,
  EyeOutlined,
  GithubOutlined,
  QqOutlined,
  WechatOutlined,
  RightOutlined
} from '@ant-design/icons-vue'
import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'
import {
  changePassword,
  changeMediaVaultPassword,
  createMyPermissionRequest,
  deleteAvatar,
  getLoginRecords,
  getMediaVaultStatus,
  getNotificationSettings,
  getProfile,
  getUserStats,
  listMyPermissionRequestRoles,
  listMyPermissionRequests,
  updateNotificationSettings,
  updateProfile,
  uploadAvatar
} from '@/services/http'
import AvatarCropper from '@/components/AvatarCropper.vue'
import EntranceEffectSettings from './components/EntranceEffectSettings.vue'
import SiteEntrancePreference from './components/SiteEntrancePreference.vue'
import FestivalPreference from './components/FestivalPreference.vue'
import BirthdayPreference from './components/BirthdayPreference.vue'
import PersonalDateSettings from './components/PersonalDateSettings.vue'
import WorkspaceTabsPreference from './components/WorkspaceTabsPreference.vue'
import ArticleAuthorPreference from './components/ArticleAuthorPreference.vue'
import ThemePreference from './components/ThemePreference.vue'
import GenderPreference from './components/GenderPreference.vue'
import { DEFAULT_ENTRANCE_EFFECT, normalizeEntranceEffectConfig } from '@/utils/entranceEffects/effectCatalog'
import { getUserAvatar, normalizeGender } from '@/utils/avatar'

const authStore = useAuthStore()
const appStore = useAppStore()

const userAvatar = computed(() => getUserAvatar(authStore.user))
const hasCustomAvatar = computed(() => Boolean(authStore.user?.avatar))
const userInitial = computed(() => {
  const name = authStore.user?.username || authStore.user?.email || ''
  return name.charAt(0).toUpperCase()
})
const roleMeta = computed(() => {
  if (authStore.user?.isSuperAdmin || authStore.user?.role === 'super_admin') {
    return { label: '超级管理员', color: 'red' }
  }

  if (authStore.isAdmin) {
    return { label: '管理员', color: 'blue' }
  }

  return { label: '普通用户', color: 'default' }
})

const userStats = reactive({
  articles: 0,
  comments: 0,
  likes: 0
})

const tabs = [
  { key: 'basic', label: '基本资料', icon: UserOutlined },
  { key: 'dates', label: '日期提醒', icon: CalendarOutlined },
  { key: 'preferences', label: '界面偏好', icon: DesktopOutlined },
  { key: 'security', label: '安全设置', icon: SafetyOutlined },
  { key: 'binding', label: '账号绑定', icon: LinkOutlined },
  { key: 'notification', label: '通知设置', icon: BellOutlined },
  { key: 'permission', label: '权限申请', icon: KeyOutlined }
]

const activeTab = ref('basic')

const profileForm = reactive({
  username: '',
  gender: 'unknown',
  bio: '',
  website: '',
  location: '',
  birthday: '',
  birthdayCalendar: 'solar',
  closeBirthEffect: false,
  personalDates: [],
  weather: weatherPreferences(),
  closeSiteEntranceEffect: false,
  closeMajorFestivalEffect: false,
  consoleTabsEnabled: true,
  articleAuthorCardEnabled: false,
  themePreference: 'default',
  entranceEffect: { ...DEFAULT_ENTRANCE_EFFECT }
})

const passwordForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})

const vaultPasswordForm = reactive({
  oldPassword: '',
  newPassword: '',
  confirmPassword: ''
})
const vaultPasswordStatus = reactive({ configured: false, unlocked: false })

const bindings = [
  { key: 'github', name: 'GitHub', desc: '用于快捷登录', icon: GithubOutlined, color: '#333', bound: false },
  { key: 'qq', name: 'QQ', desc: '用于快捷登录', icon: QqOutlined, color: '#12B7F5', bound: false },
  { key: 'wechat', name: '微信', desc: '用于快捷登录', icon: WechatOutlined, color: '#07C160', bound: false }
]

const notificationSettings = reactive({
  email: true,
  site: true,
  comment: true,
  like: false
})

const saving = ref(false)
const changingPassword = ref(false)
const changingVaultPassword = ref(false)
const savingNotifications = ref(false)
const loadingLoginRecords = ref(false)
const loadingPermissionRequests = ref(false)
const loadingApplicationRoles = ref(false)
const loginRecords = ref([])
const permissionRequests = ref([])
const applicationRoles = ref([])
const avatarInputRef = ref(null)
const passwordFormRef = ref(null)
const applicationFormRef = ref(null)
const applicationVisible = ref(false)
const submittingApplication = ref(false)

// 裁剪相关状态
const cropperVisible = ref(false)
const cropperSrc = ref('')
const uploadingAvatar = ref(false)
const deletingAvatar = ref(false)
const avatarPreviewVisible = ref(false)
const avatarCropperRef = ref(null)
const applicationForm = reactive({ targetRoleId: undefined, reason: '' })
const applicationRules = {
  targetRoleId: [
    { required: true, message: '请选择申请角色' }
  ],
  reason: [
    { required: true, message: '请填写申请说明' },
    { max: 500, message: '申请说明不能超过 500 个字符' }
  ]
}
const hasPendingPermissionRequest = computed(() => permissionRequests.value.some((item) => item.status === 'pending'))
const applicationRoleOptions = computed(() => applicationRoles.value.map((role) => ({
  label: role.remarkName ? `${role.name}（${role.remarkName}）` : role.name,
  value: role.id
})))

const passwordRules = {
  oldPassword: [
    { required: true, message: '请输入原密码' }
  ],
  newPassword: [
    { required: true, message: '请输入新密码' },
    { min: 8, message: '新密码至少需要 8 个字符' },
    { max: 72, message: '新密码不能超过 72 个字符' },
    {
      validator: async (_rule, value) => {
        if (value && value === passwordForm.oldPassword) {
          throw new Error('新密码不能与原密码相同')
        }
      }
    }
  ],
  confirmPassword: [
    { required: true, message: '请确认新密码' },
    {
      validator: async (_rule, value) => {
        if (value && value !== passwordForm.newPassword) {
          throw new Error('两次输入的新密码不一致')
        }
      }
    }
  ]
}

const vaultPasswordRules = computed(() => ({
  oldPassword: vaultPasswordStatus.configured ? [{ required: true, message: '请输入当前密码箱密码' }] : [],
  newPassword: [
    { required: true, message: '请输入新密码箱密码' },
    { min: 8, message: '密码箱密码至少需要 8 个字符' },
    { max: 72, message: '密码箱密码不能超过 72 个字符' },
    {
      validator: async (_rule, value) => {
        if (value && value === vaultPasswordForm.oldPassword) throw new Error('新密码不能与当前密码相同')
      }
    }
  ],
  confirmPassword: [
    { required: true, message: '请确认新密码箱密码' },
    {
      validator: async (_rule, value) => {
        if (value && value !== vaultPasswordForm.newPassword) throw new Error('两次输入的密码箱密码不一致')
      }
    }
  ]
}))

function triggerAvatarUpload() {
  avatarInputRef.value?.click()
}

function openAvatarPreview() {
  if (!userAvatar.value) return
  avatarPreviewVisible.value = true
}

function syncProfileForm(user = {}) {
  profileForm.username = user.username || ''
  profileForm.gender = normalizeGender(user.gender)
  profileForm.bio = user.bio || ''
  profileForm.website = user.website || ''
  profileForm.location = user.location || ''
  profileForm.birthday = user.birthday || ''
  profileForm.birthdayCalendar = user.birthdayCalendar || 'solar'
  profileForm.closeBirthEffect = Boolean(user.closeBirthEffect)
  profileForm.weather = weatherPreferences(user.weather)
  profileForm.personalDates = Array.isArray(user.personalDates) ? user.personalDates.map((item) => ({ ...item })) : []
  profileForm.closeSiteEntranceEffect = Boolean(user.closeSiteEntranceEffect)
  profileForm.closeMajorFestivalEffect = Boolean(user.closeMajorFestivalEffect)
  profileForm.consoleTabsEnabled = user.consoleTabsEnabled !== false
  profileForm.articleAuthorCardEnabled = user.articleAuthorCardEnabled === true
  profileForm.themePreference = ['light', 'dark'].includes(user.themePreference) ? user.themePreference : 'default'
  profileForm.entranceEffect = normalizeEntranceEffectConfig(user.entranceEffect)
}

function syncNotificationSettings(settings = {}) {
  notificationSettings.email = settings.email ?? true
  notificationSettings.site = settings.site ?? true
  notificationSettings.comment = settings.comment ?? true
  notificationSettings.like = settings.like ?? false
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-'
}

function getPermissionStatusMeta(status) {
  if (status === 'approved') return { label: '已通过', color: 'green' }
  if (status === 'rejected') return { label: '已驳回', color: 'red' }
  return { label: '待审批', color: 'gold' }
}

/** 选择文件后，打开裁剪弹窗 */
function handleAvatarFileSelect(e) {
  const file = e.target.files[0]
  if (!file) return

  // 校验文件类型
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    message.error('仅支持 JPG/PNG/GIF/WebP 格式')
    e.target.value = ''
    return
  }

  // 校验文件大小
  if (file.size > 5 * 1024 * 1024) {
    message.error('图片大小不能超过 5MB')
    e.target.value = ''
    return
  }

  // 读取为 base64，打开裁剪弹窗
  const reader = new FileReader()
  reader.onload = (ev) => {
    cropperSrc.value = ev.target.result
    cropperVisible.value = true
  }
  reader.readAsDataURL(file)
  e.target.value = ''
}

/** 裁剪确认 → 上传 */
async function handleCropConfirm() {
  if (!avatarCropperRef.value) return

  uploadingAvatar.value = true
  try {
    const croppedFile = await avatarCropperRef.value.getCropFile('avatar.jpg', 'image/jpeg')
    const result = await uploadAvatar(croppedFile)
    authStore.user = { ...authStore.user, ...result }
    message.success('头像上传成功')
    cropperVisible.value = false
    cropperSrc.value = ''
  } catch (error) {
    message.error(error.message || '头像上传失败')
  } finally {
    uploadingAvatar.value = false
  }
}

/** 取消裁剪 */
function handleCropCancel() {
  cropperSrc.value = ''
}

// 顶栏会直接保存主题，已打开的个人信息表单也要同步，避免之后保存资料还原旧偏好。
watch(() => appStore.userThemePreference, preference => {
  profileForm.themePreference = preference
})

// 工作台和天气页可以直接更换常用城市，已打开的个人页不能再用旧城市覆盖它。
watch(() => authStore.user?.weather?.city, city => {
  profileForm.weather.city = city || ''
})
// 工作台可随时收藏和隐藏，避免缓存的偏好表单在保存时覆盖这些修改。
watch(() => authStore.user?.weather?.scenery, (next, previous) => {
  if (!next) return
  for (const key of ['liked', 'hidden']) {
    if (JSON.stringify(next[key]) !== JSON.stringify(previous?.[key])) {
      profileForm.weather.scenery[key] = [...next[key]]
    }
  }
})

async function handleSaveProfile() {
  saving.value = true
  try {
    const result = await updateProfile({
      username: profileForm.username,
      gender: profileForm.gender,
      bio: profileForm.bio,
      website: profileForm.website,
      location: profileForm.location,
      birthday: profileForm.birthday,
      birthdayCalendar: profileForm.birthdayCalendar,
      closeBirthEffect: profileForm.closeBirthEffect,
      personalDates: profileForm.personalDates,
      ...(activeTab.value === 'preferences' && authStore.canAccessPath('/console/weather-map') && { weather: profileForm.weather }),
      closeSiteEntranceEffect: profileForm.closeSiteEntranceEffect,
      closeMajorFestivalEffect: profileForm.closeMajorFestivalEffect,
      consoleTabsEnabled: profileForm.consoleTabsEnabled,
      articleAuthorCardEnabled: profileForm.articleAuthorCardEnabled,
      themePreference: profileForm.themePreference,
      entranceEffect: normalizeEntranceEffectConfig(profileForm.entranceEffect)
    })
    authStore.user = { ...authStore.user, ...result }
    appStore.syncUserThemePreference(authStore.user)
    syncProfileForm(result)
    message.success('个人资料更新成功')
  } catch (error) {
    message.error(error.message || '更新失败')
  } finally {
    saving.value = false
  }
}

async function handleDeleteAvatar() {
  deletingAvatar.value = true
  try {
    const result = await deleteAvatar()
    authStore.user = { ...authStore.user, ...result }
    message.success('头像已删除')
  } catch (error) {
    message.error(error.message || '头像删除失败')
  } finally {
    deletingAvatar.value = false
  }
}

async function handleSaveNotifications() {
  savingNotifications.value = true
  try {
    const result = await updateNotificationSettings({ ...notificationSettings })
    syncNotificationSettings(result)
    authStore.user = {
      ...authStore.user,
      notificationSettings: { ...result }
    }
    message.success('通知设置已保存')
  } catch (error) {
    message.error(error.message || '通知设置保存失败')
  } finally {
    savingNotifications.value = false
  }
}

async function handleChangePassword() {
  try {
    await passwordFormRef.value?.validate()
  } catch {
    return
  }

  changingPassword.value = true
  try {
    await changePassword({
      oldPassword: passwordForm.oldPassword,
      newPassword: passwordForm.newPassword
    })
    message.success('密码修改成功')
    passwordForm.oldPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
  } catch (error) {
    message.error(error.message || '密码修改失败')
  } finally {
    changingPassword.value = false
  }
}

async function loadVaultPasswordStatus() {
  try {
    const result = await getMediaVaultStatus()
    vaultPasswordStatus.configured = result?.configured === true
    vaultPasswordStatus.unlocked = result?.unlocked === true
  } catch (error) {
    console.error('获取密码箱状态失败:', error)
  }
}

async function handleChangeVaultPassword() {
  changingVaultPassword.value = true
  try {
    await changeMediaVaultPassword({
      oldPassword: vaultPasswordForm.oldPassword,
      newPassword: vaultPasswordForm.newPassword
    })
    vaultPasswordStatus.configured = true
    vaultPasswordStatus.unlocked = false
    vaultPasswordForm.oldPassword = ''
    vaultPasswordForm.newPassword = ''
    vaultPasswordForm.confirmPassword = ''
    message.success('密码箱密码已更新，请重新解锁密码箱')
  } catch (error) {
    message.error(error.message || '密码箱密码更新失败')
  } finally {
    changingVaultPassword.value = false
  }
}

async function loadPermissionRequests() {
  loadingPermissionRequests.value = true
  try {
    const result = await listMyPermissionRequests({ pageSize: 20 })
    permissionRequests.value = result.items || []
  } catch (error) {
    permissionRequests.value = []
    console.error('获取权限申请记录失败:', error)
  } finally {
    loadingPermissionRequests.value = false
  }
}

async function loadApplicationRoles() {
  loadingApplicationRoles.value = true
  try {
    applicationRoles.value = await listMyPermissionRequestRoles()
    if (!applicationForm.targetRoleId && applicationRoles.value.length === 1) {
      applicationForm.targetRoleId = applicationRoles.value[0].id
    }
  } catch (error) {
    applicationRoles.value = []
    message.error(error.message || '可申请角色加载失败')
  } finally {
    loadingApplicationRoles.value = false
  }
}

async function openPermissionApplication() {
  applicationVisible.value = true
  if (!applicationRoles.value.length) {
    await loadApplicationRoles()
  }
}

async function submitPermissionApplication() {
  try {
    await applicationFormRef.value?.validate()
  } catch {
    return
  }

  submittingApplication.value = true
  try {
    await createMyPermissionRequest({
      targetRoleId: applicationForm.targetRoleId,
      reason: applicationForm.reason
    })
    message.success('权限申请已提交')
    applicationVisible.value = false
    applicationForm.targetRoleId = undefined
    applicationForm.reason = ''
    await loadPermissionRequests()
  } catch (error) {
    message.error(error.message || '权限申请提交失败')
  } finally {
    submittingApplication.value = false
  }
}

onMounted(async () => {
  loadingLoginRecords.value = true
  const [profileResult, notificationResult, recordResult] = await Promise.allSettled([
    getProfile(),
    getNotificationSettings(),
    getLoginRecords(),
    loadVaultPasswordStatus()
  ])

  if (profileResult.status === 'fulfilled') {
    const profile = profileResult.value || {}
    authStore.user = { ...authStore.user, ...profile }
    syncProfileForm(profile)
    if (notificationResult.status !== 'fulfilled') {
      syncNotificationSettings(profile.notificationSettings)
    }
  } else {
    syncProfileForm(authStore.user || {})
    console.error('获取个人资料失败:', profileResult.reason)
  }

  if (notificationResult.status === 'fulfilled') {
    syncNotificationSettings(notificationResult.value)
  } else {
    syncNotificationSettings(authStore.user?.notificationSettings)
    console.error('获取通知设置失败:', notificationResult.reason)
  }

  if (recordResult.status === 'fulfilled') {
    loginRecords.value = recordResult.value.items || []
  } else {
    loginRecords.value = []
    console.error('获取登录记录失败:', recordResult.reason)
  }
  loadingLoginRecords.value = false

  // 获取用户统计数据
  try {
    const stats = await getUserStats()
    userStats.articles = stats.articles || 0
    userStats.comments = stats.comments || 0
    userStats.likes = stats.likes || 0
  } catch (error) {
    console.error('获取统计数据失败:', error)
  }

  await loadPermissionRequests()
})
</script>

<style scoped>
.profile-page {
  display: grid;
  grid-template-columns: 280px 1fr;
  gap: 16px;
  height: calc(var(--console-page-available-height) - 16px);
  overflow: hidden;
  min-height: 0;
}

/* ========== 左侧卡片 ========== */
.profile-sidebar {
  height: 100%;
  min-height: 0;
}

.sidebar-card {
  background: var(--console-surface);
  border: 1px solid var(--console-border);
  border-radius: 8px;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.avatar-section {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  grid-template-rows: auto auto auto;
  column-gap: 14px;
  row-gap: 2px;
  align-items: center;
  padding: 20px;
  text-align: left;
  background: linear-gradient(135deg, #f0f7ff 0%, #e6f4ff 100%);
}

.avatar-wrapper {
  position: relative;
  display: inline-block;
  border: 0;
  padding: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
  grid-row: 1 / -1;
  margin: 0;
}

.user-avatar {
  background: linear-gradient(135deg, #1677ff, #4096ff);
  font-size: 32px;
  font-weight: 600;
}

.avatar-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.3s;
  color: #fff;
  font-size: 20px;
}

.avatar-wrapper:hover .avatar-overlay {
  opacity: 1;
}

.user-name {
  font-size: 16px;
  font-weight: 600;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-email {
  color: var(--console-text-secondary);
  font-size: 13px;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.role-tag {
  justify-self: start;
  font-size: 12px;
}

/* 统计区域 */
.stats-section {
  display: flex;
  justify-content: space-around;
  padding: 12px 16px;
  border-bottom: 1px solid var(--console-border);
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.stat-num {
  font-size: 18px;
  font-weight: 600;
  color: var(--console-text);
}

.stat-label {
  font-size: 12px;
  color: var(--console-text-secondary);
  margin-top: 2px;
}

/* Tab 列表 */
.tab-list {
  padding: 8px;
  flex: 1;
  overflow-y: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.tab-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  color: var(--console-menu-text);
  transition: all 0.2s;
}

.tab-item:hover {
  background: var(--console-surface-hover);
  color: var(--console-text);
}

.tab-item.active {
  background: var(--console-primary-soft);
  color: var(--console-primary-strong);
  font-weight: 500;
}

.tab-arrow {
  margin-left: auto;
  font-size: 12px;
  color: var(--console-text-secondary);
}

.tab-item.active .tab-arrow {
  color: var(--console-primary-strong);
}

/* ========== 右侧卡片 ========== */
.profile-main {
  min-width: 0;
  height: 100%;
  min-height: 0;
}

.main-card {
  background: var(--console-surface);
  border: 1px solid var(--console-border);
  border-radius: 8px;
  padding: 24px 32px;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.tab-list::-webkit-scrollbar,
.main-card::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.content-title {
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--console-border);
}

.vault-password-panel {
  margin-top: 28px;
  padding-top: 24px;
  border-top: 1px solid var(--console-border);
}

.vault-password-panel__heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.vault-password-panel__heading .content-title {
  margin-bottom: 8px;
  padding-bottom: 0;
  border-bottom: 0;
}

.vault-password-panel__heading p {
  margin: 0 0 18px;
  color: var(--console-text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.profile-avatar-panel {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px;
  margin-bottom: 24px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
}

.profile-avatar-preview-action {
  flex-shrink: 0;
  border: 0;
  padding: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
}

.profile-avatar-preview {
  flex-shrink: 0;
  background: linear-gradient(135deg, #1677ff, #4096ff);
  font-size: 28px;
  font-weight: 600;
}

.avatar-preview-modal {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

.avatar-preview-modal img {
  display: block;
  max-width: 100%;
  max-height: 68vh;
  border-radius: 8px;
  object-fit: contain;
}

.profile-avatar-panel__body {
  display: grid;
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.profile-avatar-panel__body strong {
  color: var(--console-text);
  font-size: 14px;
}

.profile-avatar-panel__body span {
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

/* 记录列表 */
.record-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.record-loading {
  padding: 16px;
  color: var(--console-text-secondary);
  background: var(--console-surface-muted);
  border-radius: 8px;
  text-align: center;
}

.record-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: var(--console-surface-muted);
  border-radius: 8px;
}

.record-icon {
  font-size: 18px;
  color: var(--console-text-secondary);
}

.record-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.record-title {
  font-weight: 500;
  font-size: 14px;
}

.record-desc {
  font-size: 12px;
  color: var(--console-text-secondary);
  margin-top: 2px;
}

.feature-hint {
  text-align: center;
  color: var(--console-text-secondary);
  font-size: 13px;
  margin: 16px 0 0;
  font-style: italic;
}

/* 绑定列表 */
.binding-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.binding-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  background: var(--console-surface-muted);
  border-radius: 8px;
}

.binding-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.binding-icon {
  font-size: 24px;
}

.binding-name {
  font-weight: 500;
  display: block;
  font-size: 14px;
}

.binding-desc {
  font-size: 12px;
  color: var(--console-text-secondary);
}

/* 设置列表 */
.setting-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  background: var(--console-surface-muted);
  border-radius: 8px;
}

.setting-info {
  display: flex;
  flex-direction: column;
}

.setting-title {
  font-weight: 500;
  font-size: 14px;
}

.setting-desc {
  font-size: 12px;
  color: var(--console-text-secondary);
  margin-top: 2px;
}

.notification-actions {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.permission-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.permission-header .content-title {
  margin-bottom: 8px;
}

.permission-header p {
  margin: 0;
  color: var(--console-text-secondary);
  font-size: 13px;
}

.role-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
}

.role-summary > span {
  color: var(--console-menu-text);
  font-weight: 600;
}

.permission-request-list {
  display: grid;
  gap: 12px;
}

.permission-request-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
}

.permission-request-item strong {
  display: block;
  font-size: 14px;
}

.permission-request-item p {
  margin: 6px 0 0;
  color: var(--console-menu-text);
  line-height: 1.7;
}

.permission-request-item small {
  display: block;
  margin-top: 6px;
  color: #cf1322;
}

.permission-request-meta {
  flex: 0 0 auto;
  display: grid;
  justify-items: end;
  gap: 6px;
  color: var(--console-text-secondary);
  font-size: 12px;
}

/* ========== 头像裁剪弹窗 ========== */
.avatar-cropper-modal__body {
  margin-top: 8px;
}

.avatar-cropper-modal__tip {
  margin-top: 12px;
  padding: 10px 12px;
  background: var(--console-surface-muted);
  border-radius: 6px;
}

.avatar-cropper-modal__tip p {
  margin: 0;
  font-size: 12px;
  color: var(--console-text-secondary);
  line-height: 1.6;
}

/* 响应式 */
@media (max-width: 768px) {
  .profile-page {
    grid-template-columns: 1fr;
    height: auto;
    overflow: visible;
  }

  .profile-sidebar {
    height: auto;
  }

  .sidebar-card {
    height: auto;
  }

  .tab-list {
    max-height: 200px;
  }

  .profile-main {
    height: auto;
  }

  .main-card {
    height: auto;
    min-height: 400px;
    padding: 20px 16px;
  }

  .profile-avatar-panel {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
