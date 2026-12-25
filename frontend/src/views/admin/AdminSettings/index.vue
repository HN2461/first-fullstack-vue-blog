<template>
  <div class="settings-page">
    <div class="settings-workspace">
      <div v-if="loadError && activeSection !== 'calendar'" class="settings-alert settings-alert--error">
        <ExclamationCircleOutlined />
        <span>{{ loadError }}</span>
        <a-button type="link" size="small" @click="loadSettings">重新加载</a-button>
      </div>
      <div v-else-if="loading && activeSection !== 'calendar'" class="settings-alert">正在读取站点设置…</div>
      <a-alert v-if="conflictSection === activeSection" type="warning" show-icon
               message="其他窗口已更新这组设置。当前草稿已保留，重新读取将放弃本组未保存的修改。">
        <template #action><a-button size="small" :loading="loading" @click="reloadSection">重新读取本组</a-button></template>
      </a-alert>
      <a-tabs v-model:active-key="activeSection" class="settings-tabs">
        <a-tab-pane v-if="authStore.isSuperAdmin" key="site" tab="站点资料">
          <section class="settings-section" :inert="loading || !!loadError">
            <div class="settings-section__header">
              <h3>站点资料</h3>
              <span>站点身份、公开描述和版本信息</span>
            </div>
            <a-form layout="vertical" class="settings-form">
              <div id="setting-siteTitle" class="form-item">
                <div class="field-header">
                  <label for="siteTitle">站点标题</label>
                  <a-tooltip :title="settingHelp.siteTitle">
                    <QuestionCircleOutlined class="field-help" />
                  </a-tooltip>
                </div>
                <a-input
                  id="siteTitle"
                  v-model:value.trim="form.siteTitle"
                  placeholder="显示在浏览器标签页"
                  :maxlength="60"
                  show-count
                >
                  <template #prefix><FontColorsOutlined /></template>
                </a-input>
                <span class="form-hint">同步显示在浏览器标题栏、门户页眉和控制台品牌下方</span>
              </div>

              <div class="form-item" id="setting-brandName">
                <label for="brandName">产品品牌</label>
                <a-input id="brandName" v-model:value.trim="form.brandName" :maxlength="24" placeholder="用于控制台和共享阅读" />
              </div>

              <SiteIconSettings id="setting-siteIcons" />
              <div id="setting-brandClickTarget" class="form-item">
                <label>点击控制台品牌后前往</label>
                <a-radio-group v-model:value="form.brandClickTarget">
                  <a-radio value="home">个人默认首页</a-radio>
                  <a-radio value="articles">全部文章</a-radio>
                  <a-radio value="portal">门户首页</a-radio>
                </a-radio-group>
              </div>
              <div id="setting-siteDescription" class="form-item">
                <div class="field-header">
                  <label for="siteDescription">站点描述</label>
                  <a-tooltip :title="settingHelp.siteDescription">
                    <QuestionCircleOutlined class="field-help" />
                  </a-tooltip>
                </div>
                <a-textarea
                  id="siteDescription"
                  v-model:value.trim="form.siteDescription"
                  placeholder="简要描述你的站点内容..."
                  :rows="3"
                  :maxlength="200"
                  show-count
                />
                <span class="form-hint">显示在经典首页、浏览器描述和电脑端认证介绍区，留空则隐藏</span>
              </div>

              <div class="form-row">
                <div id="setting-authorName" class="form-item form-item--half">
                  <div class="field-header">
                    <label for="authorName">站点署名</label>
                    <a-tooltip :title="settingHelp.authorName">
                      <QuestionCircleOutlined class="field-help" />
                    </a-tooltip>
                  </div>
                  <a-input
                    id="authorName"
                    v-model:value.trim="form.authorName"
                    placeholder="用于门户和认证页"
                    :maxlength="32"
                  >
                    <template #prefix><UserOutlined /></template>
                  </a-input>
                </div>
                <div id="setting-systemVersion" class="form-item form-item--half">
                  <div class="field-header">
                    <label for="systemVersion">产品版本</label>
                    <a-tooltip :title="settingHelp.systemVersion">
                      <QuestionCircleOutlined class="field-help" />
                    </a-tooltip>
                  </div>
                  <a-input
                    id="systemVersion"
                    v-model:value.trim="form.systemVersion"
                    placeholder="例如 v1.0.0"
                    :maxlength="20"
                  >
                    <template #prefix><TagOutlined /></template>
                  </a-input>
                  <span class="form-hint">手动维护的产品版本或里程碑，不随每次发布自动变化</span>
                </div>
              </div>
              <div class="form-row">
                <div v-for="field in registrationFields" :key="field.key" class="form-item form-item--half" :id="'setting-' + field.key">
                  <label :for="field.key">{{ field.label }}</label>
                  <a-input :id="field.key" v-model:value.trim="form[field.key]" :maxlength="50" placeholder="留空则隐藏" />
                </div>
              </div>
              <div class="form-row">
                <div id="setting-releaseInfo" class="form-item form-item--half">
                  <div class="field-header">
                    <label for="releaseInfo">最近成功发布</label>
                    <a-tooltip title="部署脚本全部完成并通过检查后自动更新；失败的发布不会覆盖上一次成功时间。">
                      <QuestionCircleOutlined class="field-help" />
                    </a-tooltip>
                  </div>
                  <a-input id="releaseInfo" :value="releaseInfoText" readonly />
                  <span class="form-hint">由发布脚本自动记录，不能手动修改</span>
                </div>
              </div>
            </a-form>
          </section>
        </a-tab-pane>

        <a-tab-pane v-if="authStore.isSuperAdmin" key="experience" tab="外观与展示">
          <section class="settings-section" :inert="loading || !!loadError">
            <div class="settings-section__header">
              <h3>外观与展示</h3>
              <span>站点默认主题与欢迎效果在此保存，两个图库独立保存</span>
            </div>
            <a-form layout="vertical" class="settings-form">
              <div class="form-row form-row--preferences">
                <div id="setting-defaultTheme" class="form-item form-item--half">
                  <div class="field-header">
                    <label>默认主题</label>
                    <a-tooltip :title="settingHelp.defaultTheme">
                      <QuestionCircleOutlined class="field-help" />
                    </a-tooltip>
                  </div>
                  <a-radio-group v-model:value="form.defaultTheme" class="theme-switcher">
                    <a-radio-button value="light" class="theme-opt theme-opt--light">
                      <Sun :size="16" /> 浅色
                    </a-radio-button>
                    <a-radio-button value="dark" class="theme-opt theme-opt--dark">
                      <Moon :size="16" /> 深色
                    </a-radio-button>
                  </a-radio-group>
                  <span class="form-hint">用于访客和选择“跟随站点默认”的用户</span>
                </div>
              </div>

              <div class="section-divider"></div>
              <div id="setting-siteEntranceEffect">
                <SiteEntranceEffectSettings v-model:value="form.siteEntranceEffect" />
              </div>
            </a-form>
            <template v-if="authStore.isSuperAdmin">
              <div class="section-divider"></div>
              <HomeGallerySettings id="setting-homeGallery" />
              <div class="section-divider"></div>
              <WeatherGallerySettings id="setting-weatherGallery" />
            </template>
          </section>
        </a-tab-pane>

        <a-tab-pane v-if="authStore.isSuperAdmin" key="portal" tab="门户与认证页">
          <section id="setting-portalDisplay" class="settings-section" :inert="loading || !!loadError">
            <PortalDisplaySettings v-model:value="form.portalDisplay" />
          </section>
        </a-tab-pane>

        <a-tab-pane v-if="authStore.isSuperAdmin" key="recovery" tab="互动与账号服务">
          <section class="settings-section" :inert="loading || !!loadError">
            <div class="settings-section__header">
              <h3>互动与账号服务</h3>
              <span>管理公开注册、评论审核和登录页找回渠道</span>
            </div>
            <div id="setting-registrationEnabled" class="form-item toggle-field">
              <div class="toggle-field__copy">
                <strong>允许公开注册</strong>
                <span>关闭后已有用户仍可登录，管理员仍可创建账号。</span>
              </div>
              <a-switch v-model:checked="form.registrationEnabled" aria-label="允许公开注册" />
            </div>
            <div id="setting-registrationRoleRequestEnabled" class="form-item toggle-field">
              <div class="toggle-field__copy">
                <strong>注册时允许申请管理员权限</strong>
                <span>申请仍需审批，已注册用户可在个人中心提交申请。</span>
              </div>
              <a-switch v-model:checked="form.registrationRoleRequestEnabled" :disabled="!form.registrationEnabled" aria-label="注册时允许申请管理员权限" />
            </div>
            <div id="setting-commentEnabled" class="form-item">
              <div class="field-header">
                <label>评论功能</label>
                <a-tooltip :title="settingHelp.commentEnabled">
                  <QuestionCircleOutlined class="field-help" />
                </a-tooltip>
              </div>
              <div class="toggle-field">
                <div class="toggle-field__copy">
                  <strong>允许登录用户发表评论</strong>
                  <span>关闭后保留历史评论，仅停止新增评论。</span>
                </div>
                <a-switch v-model:checked="form.commentEnabled" />
              </div>
            </div>
            <div id="setting-commentReviewMode" class="form-item">
              <label>新评论审核方式</label>
              <a-radio-group v-model:value="form.commentReviewMode" :disabled="!form.commentEnabled">
                <a-radio value="links">包含链接时先审核</a-radio>
                <a-radio value="all">全部先审核</a-radio>
              </a-radio-group>
            </div>
            <div id="setting-accountRecovery">
              <AccountRecoverySettings v-model:value="form.accountRecovery" />
            </div>
          </section>
        </a-tab-pane>

        <a-tab-pane key="calendar" tab="公共日历">
          <section class="settings-section settings-section--calendar">
            <FestivalSettings :readonly="!authStore.isSuperAdmin" />
          </section>
        </a-tab-pane>
      </a-tabs>
      <div v-if="authStore.isSuperAdmin && activeSection !== 'calendar'" class="settings-toolbar">
        <div class="settings-actions">
          <a-button :disabled="!canSave || saving" @click="draft.reset(activeSection)">
            <template #icon><UndoOutlined /></template>
            放弃本组修改
          </a-button>
          <a-button type="primary" :loading="saving" :disabled="!canSave" @click="saveSettings">
            <template #icon><SaveOutlined /></template>
            保存{{ sectionLabels[activeSection] }}
          </a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ExclamationCircleOutlined,
  FontColorsOutlined,
  UserOutlined,
  TagOutlined,
  QuestionCircleOutlined,
  UndoOutlined,
  SaveOutlined
} from '@ant-design/icons-vue'
import { Sun, Moon } from '@lucide/vue'
import { getAdminDashboardContext, getAdminSettings, updateAdminSettings } from '@/services/admin'
import { formatReleaseInfo } from '@/utils/releaseInfo'
import { message } from 'ant-design-vue'
import { useSettingsDraft } from '@/composables/useSettingsDraft'
import { defaultSiteProfile } from '@/utils/siteProfile'
import { useSiteStore } from '@/stores/site'
import { useAuthStore } from '@/stores/auth'
import SiteIconSettings from './components/SiteIconSettings.vue'
import PortalDisplaySettings from './components/PortalDisplaySettings.vue'
import HomeGallerySettings from './components/HomeGallerySettings.vue'
import WeatherGallerySettings from './components/WeatherGallerySettings.vue'
import SiteEntranceEffectSettings from './components/SiteEntranceEffectSettings.vue'
import FestivalSettings from './components/FestivalSettings.vue'
import AccountRecoverySettings from './components/AccountRecoverySettings.vue'
import {
  DEFAULT_SITE_ENTRANCE_EFFECT,
  normalizeSiteEntranceEffectConfig
} from '@/utils/entranceEffects/siteEntranceEffect'

const groups = {
  site: ['siteTitle', 'siteDescription', 'authorName', 'brandName', 'systemVersion', 'icpRegistration', 'policeRegistration', 'brandClickTarget'],
  portal: ['portalDisplay'],
  experience: ['defaultTheme', 'siteEntranceEffect'],
  recovery: ['commentEnabled', 'commentReviewMode', 'registrationEnabled', 'registrationRoleRequestEnabled', 'accountRecovery']
}
const sectionLabels = { portal: '门户与认证页', site: '站点资料', experience: '外观与展示', recovery: '互动与账号服务' }
const registrationFields = [
  { key: 'icpRegistration', label: 'ICP备案号' },
  { key: 'policeRegistration', label: '公安备案号' }
]
const defaultForm = {
  portalDisplay: defaultSiteProfile.portalDisplay,
  brandClickTarget: defaultSiteProfile.brandClickTarget,
  registrationEnabled: true,
  registrationRoleRequestEnabled: true,
  commentReviewMode: 'links',
  brandName: defaultSiteProfile.brandName,
  icpRegistration: defaultSiteProfile.icpRegistration,
  policeRegistration: defaultSiteProfile.policeRegistration,
  siteTitle: '',
  siteDescription: '',
  authorName: '',
  commentEnabled: true,
  defaultTheme: 'light',
  systemVersion: '',
  accountRecovery: {
    enabled: true,
    instructions: '请通过下方联系方式与管理员核验身份，核验通过后管理员会发送一次性密码重置链接。',
    contactHours: '',
    qq: { enabled: false, account: '', allowLaunch: true, qrCode: { mediaId: '', url: '', name: '' } },
    wechat: { enabled: false, account: '', qrCode: { mediaId: '', url: '', name: '' } },
    email: { enabled: false, address: '' }
  },
  siteEntranceEffect: { ...DEFAULT_SITE_ENTRANCE_EFFECT }
}

const settingHelp = {
  siteTitle: '用于站点页眉和浏览器标题，产品品牌可独立设置。',
  siteDescription: '简要介绍站点的内容与用途。',
  authorName: '用于站点身份展示。文章的作者仍使用创作者的账号昵称。',
  commentEnabled: '关闭后会统一禁止新增评论，前台提交入口将直接返回“评论功能已关闭”。',
  defaultTheme: '默认主题决定新访客首次进入站点时采用的浅色或暗色外观。',
  systemVersion: '系统版本用于记录人工维护的产品版本或里程碑；每次发布的实际时间会单独自动记录。'
}

function normalizeSettings(settings = {}) {
  const generalSettings = Object.fromEntries(Object.entries(settings).filter(([key]) => Object.hasOwn(defaultForm, key)))
  return {
    ...defaultForm,
    ...generalSettings,
    commentEnabled: settings.commentEnabled !== false,
    accountRecovery: {
      ...defaultForm.accountRecovery,
      ...(settings.accountRecovery || {}),
      qq: { ...defaultForm.accountRecovery.qq, ...(settings.accountRecovery?.qq || {}), qrCode: { ...defaultForm.accountRecovery.qq.qrCode, ...(settings.accountRecovery?.qq?.qrCode || {}) } },
      wechat: { ...defaultForm.accountRecovery.wechat, ...(settings.accountRecovery?.wechat || {}), qrCode: { ...defaultForm.accountRecovery.wechat.qrCode, ...(settings.accountRecovery?.wechat?.qrCode || {}) } },
      email: { ...defaultForm.accountRecovery.email, ...(settings.accountRecovery?.email || {}) }
    },
    siteEntranceEffect: normalizeSiteEntranceEffectConfig(settings.siteEntranceEffect)
  }
}

const conflictSection = ref('')
const versions = ref({})
const saving = ref(false)
const loading = ref(false)
const activeSection = ref('site')
const route = useRoute()
const loadError = ref('')
const releaseInfo = ref(null)
const releaseInfoText = computed(() => formatReleaseInfo(releaseInfo.value))
const siteStore = useSiteStore()
const authStore = useAuthStore()

const draft = useSettingsDraft(groups, normalizeSettings())
const form = draft.form
const canSave = computed(() => !loading.value && !loadError.value && Object.keys(draft.changes(activeSection.value)).length > 0)

// 历史资源链接可能仍指定旧分组，优先根据具体配置项定位。
watch(() => [route.query.section, route.query.settingKey, authStore.isSuperAdmin], async ([section, key, isSuper]) => {
  if (!isSuper) {
    activeSection.value = 'calendar'
    return
  }
  const byKey = key === 'siteIcons' ? 'site' : Object.keys(groups).find(group => groups[group].includes(key)) ||
    (['homeGallery', 'weatherGallery'].includes(key) ? 'experience' : '')
  activeSection.value = byKey || (['site', 'experience', 'portal', 'recovery', 'calendar'].includes(section) ? section : 'site')
  if (typeof key !== 'string' || !byKey) return
  await nextTick()
  document.getElementById('setting-' + key)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}, { immediate: true })

async function loadSettings() {
  if (!authStore.isSuperAdmin || loading.value) return
  loading.value = true
  loadError.value = ''
  try {
    const [settings, context] = await Promise.allSettled([getAdminSettings(), getAdminDashboardContext()])
    if (settings.status === 'rejected') throw settings.reason
    releaseInfo.value = context.status === 'fulfilled' ? context.value?.releaseInfo || null : null
    versions.value = settings.value.settingVersions || {}
    draft.load(normalizeSettings(settings.value))
  } catch (error) {
    loadError.value = error.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function reloadSection() {
  const section = activeSection.value
  if (loading.value || saving.value) return
  loading.value = true
  try {
    const saved = await getAdminSettings()
    const next = normalizeSettings(saved)
    for (const key of groups[section]) {
      versions.value[key] = saved.settingVersions[key]
      draft.syncExternal(key, next[key])
    }
    conflictSection.value = ''
  } catch (error) {
    message.error(error.message || '重新读取失败，已保留原有草稿')
  } finally {
    loading.value = false
  }
}

async function saveSettings() {
  if (!authStore.isSuperAdmin || saving.value || !canSave.value) return
  const section = activeSection.value
  const payload = draft.changes(section)
  saving.value = true
  try {
    const keys = Object.keys(payload)
    const settingVersions = Object.fromEntries(keys.map(key => [key, versions.value[key]]))
    const saved = await updateAdminSettings({ ...payload, settingVersions })
    // 更新已提交字段的版本，不把其余标签页还没看到的新值当作已确认版本。
    for (const key of keys) versions.value[key] = saved.settingVersions[key]
    draft.accept(payload, normalizeSettings(saved))
    if (conflictSection.value === section) conflictSection.value = ''
    message.success(sectionLabels[section] + '已保存')
    // 找回渠道等管理字段包含未公开信息，只允许公开接口刷新访客缓存。
    await siteStore.loadProfile(true).catch(() => message.warning('已保存，当前页面的公开资料暂未刷新'))
  } catch (error) {
    if (error.code === 'SETTING_CONFLICT') conflictSection.value = section
    message.error(error.message || '保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(loadSettings)
</script>

<style scoped>
.settings-page {
  width: 100%;
  min-width: 0;
  height: var(--console-page-available-height);
  min-height: 0;
}

.settings-workspace {
  width: 100%;
  min-width: 0;
  height: var(--console-page-available-height);
  max-height: var(--console-page-available-height);
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--console-surface);
  border: 1px solid var(--console-border);
  border-radius: 8px;
  overflow: hidden;
}

.settings-toolbar {
  display: flex;
  justify-content: flex-end;
  padding: 12px 20px;
  border-top: 1px solid var(--console-border);
  background: var(--console-surface);
}

.settings-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.settings-actions :deep(.ant-btn) {
  min-width: 92px;
  height: 36px;
  border-radius: 6px;
}

.settings-alert {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 42px;
  padding: 8px 20px;
  border-bottom: 1px solid var(--console-border);
  font-size: 13px;
  line-height: 1.6;
  color: var(--console-text-secondary);
  background: var(--console-surface-muted);
}

.settings-alert > span {
  min-width: 0;
  flex: 1;
}

.settings-alert--error {
  color: #ff7875;
  background: color-mix(in srgb, #ff4d4f 12%, var(--console-surface));
}

.settings-alert--saving {
  color: var(--console-primary-strong);
  background: var(--console-primary-soft);
}

.settings-tabs :deep(.ant-tabs-nav) {
  margin: 0;
  padding: 0 24px;
  background: var(--console-surface);
}

.settings-tabs :deep(.ant-tabs-tab) {
  min-height: 52px;
  padding: 14px 4px;
}

.settings-tabs :deep(.ant-tabs-content-holder) {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

.settings-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.settings-tabs :deep(.ant-tabs-content),
.settings-tabs :deep(.ant-tabs-tabpane) {
  min-height: 100%;
}

.settings-section {
  width: 100%;
  max-width: 980px;
  min-height: 440px;
  padding: 26px 28px 34px;
}

.settings-section__header {
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--console-border);
}

.settings-section__header h3 {
  margin: 0;
  color: var(--console-text);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}

.settings-section__header span {
  display: block;
  margin-top: 3px;
  color: var(--console-text-secondary);
  font-size: 13px;
  line-height: 20px;
}

.settings-section--calendar {
  padding-top: 4px;
}

.settings-form {
  max-width: 100%;
}

.form-item {
  margin-bottom: 24px;
}

.form-item:last-child {
  margin-bottom: 0;
}

.field-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.form-item > label {
  margin-bottom: 10px;
}

.form-item label {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: var(--console-text);
  letter-spacing: 0;
}

.field-help {
  margin-top: 1px;
  color: var(--console-text-secondary);
  font-size: 14px;
  cursor: help;
  transition: color 0.2s;
}

.field-help:hover {
  color: var(--console-primary-strong);
}

.form-item > :deep(.ant-input),
.form-item > :deep(.ant-input-affix-wrapper),
.form-item > :deep(.ant-input-textarea) {
  border-radius: 8px;
  transition: all 0.2s;
}

.form-item > :deep(.ant-input):hover,
.form-item > :deep(.ant-input-affix-wrapper:hover),
.form-item > :deep(.ant-input-textarea:hover) {
  border-color: var(--console-primary);
}

.form-item :deep(.ant-input-prefix) {
  color: var(--console-text-secondary);
  margin-right: 8px;
}

.form-hint {
  display: block;
  margin-top: 8px;
  font-size: 13px;
  color: var(--console-text-secondary);
  line-height: 1.6;
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
  margin-bottom: 24px;
}

.form-item--half {
  margin-bottom: 0;
}

.form-row--preferences {
  grid-template-columns: 1fr;
  align-items: stretch;
  margin-bottom: 24px;
}

.form-row--preferences .form-item {
  min-width: 0;
}

.section-divider {
  height: 1px;
  margin: 0 0 24px;
  background: var(--console-border);
}

.theme-switcher {
  display: flex;
  width: 100%;
  gap: 8px;
}

.theme-opt {
  flex: 1;
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 8px !important;
  font-size: 14px;
  height: 40px;
  padding: 0 20px;
  transition: all 0.2s;
}

.theme-opt svg {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.theme-switcher .ant-radio-button-wrapper {
  border: 1px solid var(--console-border) !important;
  background: var(--console-surface);
}

.theme-switcher .ant-radio-button-wrapper:not(:first-child)::before {
  display: none !important;
}

.theme-switcher .ant-radio-button-wrapper-checked {
  border-color: var(--console-primary) !important;
  background: var(--console-primary-soft);
  box-shadow: none !important;
}

.theme-opt--light {
  color: #d48806;
}

.theme-opt--dark {
  color: #597ef7;
}

.toggle-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 48px;
  padding: 14px 16px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
}

.toggle-field__copy {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.toggle-field__copy strong {
  color: var(--console-text);
  font-size: 14px;
  font-weight: 600;
}

.toggle-field__copy span {
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 640px) {
  .settings-toolbar {
    display: block;
    padding: 10px 12px;
  }

  .settings-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .settings-actions :deep(.ant-btn) {
    width: 100%;
  }

  .settings-tabs :deep(.ant-tabs-nav) {
    padding: 0 16px;
  }

  .settings-tabs :deep(.ant-tabs-nav-wrap) {
    overflow-x: auto;
  }

  .settings-section {
    min-height: 360px;
    padding: 22px 16px 28px;
  }

  .form-row {
    grid-template-columns: 1fr;
  }

  .form-row--preferences {
    gap: 24px;
  }

  .theme-opt {
    padding: 0 12px;
  }


}
</style>
