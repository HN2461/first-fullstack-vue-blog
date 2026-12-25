<template>
  <section class="media-cloud">
    <!-- 一级工具栏只保留页面识别和全局命令，避免与查询条件互相挤压。 -->
    <div class="media-cloud__topbar">
      <div class="media-cloud__identity">
        <h2 class="media-cloud__title">媒体资产</h2>
        <a-tooltip title="查看资源管理使用指南">
          <a-button type="text" size="small" aria-label="查看资源管理使用指南" @click="openMediaGuide('overview')">
            <template #icon><QuestionCircleOutlined /></template>
          </a-button>
        </a-tooltip>
        <a-tooltip :title="mediaStorageTooltip">
          <a-tag class="media-storage-indicator" :color="storageError ? 'orange' : 'default'" :bordered="false">
            {{ mediaStorageLabel }}
          </a-tag>
        </a-tooltip>
        <a-tooltip title="刷新上传目录占用">
          <a-button type="text" size="small" aria-label="刷新上传目录占用" :loading="storageLoading" @click="loadMediaStorage(true)">
            <template #icon><ReloadOutlined /></template>
          </a-button>
        </a-tooltip>
        <div v-if="vaultContext" class="media-vault-session">
          <a-tooltip :title="vaultStatus.unlocked ? '本次验证从密码输入成功时开始计时，固定 30 分钟，期间操作不会重置' : '输入密码后才能查看密码箱内容'">
            <a-tag :color="vaultStatus.unlocked ? 'green' : 'orange'" :bordered="false">
              <LockOutlined />
              {{ vaultStatus.unlocked ? `密码箱已验证 · 本次剩余 ${vaultRemainingLabel}` : '密码箱内容已隐藏' }}
            </a-tag>
          </a-tooltip>
          <a-tooltip v-if="viewMode === 'list'" :title="vaultStatus.unlocked ? (vaultDetailsVisible ? '隐藏密码箱文件信息' : '显示密码箱文件信息') : '解除密码箱隐藏'">
            <a-button type="text" size="small" aria-label="切换密码箱文件信息显示" @click="toggleVaultDetails">
              <template #icon><EyeInvisibleOutlined v-if="vaultDetailsVisible" /><EyeOutlined v-else /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip v-if="vaultStatus.unlocked" title="结束本次密码箱验证">
            <a-button type="text" size="small" aria-label="结束本次密码箱验证" @click="lockVault">
              <template #icon><LockOutlined /></template>
              <span class="media-vault-session__end-label">结束验证</span>
            </a-button>
          </a-tooltip>
        </div>
      </div>
      <div class="media-cloud__topbar-actions">
        <MediaViewSwitcher v-model="viewMode" @update:model-value="changeViewMode" />
        <MediaHeaderActions
          class="media-cloud__actions"
          :can-maintain="authStore.isSuperAdmin && authStore.canAccessPath('/console/manage/media-maintenance')"
          :can-manage-shares="canManageMediaShares"
          :can-access-trash="authStore.canAccessPath('/console/manage/media-trash')"
          :show-upload="canUploadCurrentFolder"
          @upload="openUploadModal()"
          @maintenance="router.push('/console/manage/media-maintenance')"
          @trash="router.push('/console/manage/media-trash')"
          :can-manage-categories="authStore.canAccessPath('/console/manage/media-categories')"
          @categories="router.push('/console/manage/media-categories')"
          @shares="router.push('/console/manage/media-shares')"
        />
      </div>
    </div>

    <!-- 查询、类型统计和批量操作属于同一工作层，选中前不展示无效命令。 -->
    <div v-if="viewMode === 'list'" class="media-cloud__list-toolbar">
      <div class="media-cloud__filters">
        <a-input-search
          v-model:value="keyword"
          allow-clear
          placeholder="搜索文件名或分类"
          style="width: 260px"
          size="middle"
          @search="refreshTable"
        />
        <a-select
          v-model:value="mediaScope" allow-clear show-search option-filter-prop="label" placeholder="资源范围"
          style="width: 146px" :options="scopeOptions" @change="changeScope"
        />
        <a-select
          v-model:value="filterCategory"
          allow-clear
          show-search
          placeholder="分类筛选"
          style="width: 150px"
          size="middle"
          :options="filterCategoryOptions"
          :filter-option="filterSelectOption"
          @change="handleCategoryFilterChange"
        />
        <a-select
          v-model:value="filterFileClass"
          allow-clear
          show-search
          option-filter-prop="label"
          placeholder="类型"
          style="width: 110px"
          size="middle"
          :options="visibleFileClasses"
        />
        <a-select
          v-if="!builtinList"
          v-model:value="filterUsageStatus"
          allow-clear
          show-search
          option-filter-prop="label"
          placeholder="引用状态"
          style="width: 130px"
          size="middle"
          :options="usageStatusOptions"
        />
        <a-select v-if="!builtinList" v-model:value="filterScene" show-search option-filter-prop="label" allow-clear placeholder="文件来源" style="width: 145px" :options="resourceSceneOptions" />
        <a-select v-if="!builtinList" v-model:value="filterLifecycle" show-search option-filter-prop="label" allow-clear placeholder="保留状态" style="width: 145px" :options="resourceLifecycleOptions" />
        <a-select v-if="!builtinList" v-model:value="quick" show-search option-filter-prop="label" allow-clear placeholder="个人快捷筛选" style="width: 145px" :options="options" />
        <a-select v-if="!builtinList" v-model:value="tag" show-search option-filter-prop="label" allow-clear placeholder="个人标签" style="width: 135px" :options="tags" />
        <a-button v-if="hasFilters" type="link" size="small" @click="clearFilters">重置全部</a-button>
      </div>
      <div class="media-cloud__type-filter">
        <button
          v-for="item in summaryCards"
          :key="item.key"
          class="media-type-chip"
          :class="{ 'is-active': filterFileClass === item.value }"
          @click="toggleFileClassFilter(item.value)"
        >
          {{ item.label }}
          <b>{{ item.count }}</b>
        </button>
      </div>
      <MediaBatchActions
        v-if="selectedMediaKeys.length > 0"
        :count="selectedMediaKeys.length"
        :share-disabled="selectedMediaRecords.some((item) => ['private', 'vault'].includes(item.accessScope))"
        :can-manage-shares="canManageMediaShares"
        :move-disabled="selectedMediaRecords.some((item) => getMediaActionRestrictions(item).moveReason)"
        :delete-disabled="selectedMediaRecords.some((item) => getMediaActionRestrictions(item).deleteReason)"
        @download="openBatchDownload"
        @move="openBatchCategoryMove"
        @share="shareCreateVisible = true"
        @delete="handleBatchDelete"
        @clear="clearMediaSelection"
      />
    </div>

    <!-- 表格主体 -->
    <div v-if="viewMode === 'list'" class="media-cloud__body">
      <BlogTable
        ref="tableRef"
        :api-fn="loadMedia"
        :columns="columns"
        :params="tableParams"
        :auto-load="true"
        :page-size="16"
        :page-sizes="['16', '32', '64']"
        :scroll="{ x: 920 }"
        :row-selection="mediaRowSelection"
        empty-text="暂无符合条件的媒体资源"
        height="auto"
        @selection-change="handleMediaSelectionChange"
      >
        <template #empty>
          <div class="media-list-empty" role="status">
            <InboxOutlined />
            <strong>{{ hasFilters ? '没有匹配的资源' : '媒体库暂无资源' }}</strong>
            <span>{{ hasFilters ? '请更换文件名或清除筛选。' : '上传文件或前往所属业务添加资源。' }}</span>
            <a-button v-if="hasFilters" @click="clearFilters">清除筛选</a-button>
            <a-button v-else-if="canUploadCurrentFolder" @click="openUploadModal()">上传资源</a-button>
          </div>
        </template>
        <template #bodyCell="{ column, record }">
          <!-- 文件信息：缩略图 + 文件名 -->
          <template v-if="column.key === 'asset'">
            <div class="media-file">
              <div class="media-file__thumb" :class="`is-${record.fileClass || 'other'}`">
                <template v-if="isMaskedVaultRecord(record)">
                  <LockOutlined class="media-file__vault-icon" />
                </template>
                <img
                  v-else-if="record.kind === 'image'"
                  :src="getMediaThumbnailUrl(record)"
                  :alt="record.originalName"
                  loading="lazy"
                  decoding="async"
                  fetchpriority="low"
                  @error="hideFailedThumbnail"
                >
                <span v-else class="media-file__ext">{{ getFileBadge(record) }}</span>
              </div>
              <div class="media-file__info">
                <template v-if="isMaskedVaultRecord(record)">
                  <div class="media-file__name">密码箱文件</div>
                  <span class="media-file__url">点击顶部眼睛按钮显示</span>
                </template>
                <template v-else>
                  <div class="media-file__name" :title="record.originalName">
                    <StarFilled v-if="byId.get(record.id)?.favorite" aria-label="已收藏" style="color: var(--accent-color)" />
                    {{ record.originalName }}
                  </div>
                  <div v-if="byId.get(record.id)?.tags.length" class="media-file__name" :title="byId.get(record.id).tags.join(' · ')">
                    {{ byId.get(record.id).tags.join(' · ') }}
                  </div>
                  <span v-if="record.origin === 'builtin'" class="media-file__url">{{ record.filename }}</span>
                  <a-typography-text
                    v-else
                    :content="record.url"
                    :copyable="{ text: record.url, tooltips: ['复制地址', '已复制'] }"
                    class="media-file__url"
                  >
                    {{ record.url }}
                  </a-typography-text>
                </template>
              </div>
            </div>
          </template>

          <!-- 类型标签 -->
          <template v-else-if="column.key === 'fileClass'">
            <a-tag :bordered="false" :color="getFileClassColor(record.fileClass)" class="media-type-tag">
              {{ isMaskedVaultRecord(record) ? '已隐藏' : getFileClassLabel(record.fileClass) }}
            </a-tag>
          </template>

          <!-- 文件大小 -->
          <template v-else-if="column.key === 'size'">
            <span class="media-size">{{ isMaskedVaultRecord(record) ? '—' : formatFileSize(record.size) }}</span>
          </template>

          <!-- 分类 -->
          <template v-else-if="column.key === 'category'">
            <span class="media-category-label">{{ isMaskedVaultRecord(record) ? '密码箱' : (record.categoryPath || record.category || '未分类') }}</span>
          </template>

          <!-- 引用状态 -->
          <template v-else-if="column.key === 'resourceState'">
            <a-tag v-if="record.origin === 'builtin'" color="cyan" :bordered="false">内置 · 只读</a-tag>
            <div v-else>{{ resourceSceneOptions.find((item) => item.value === record.scene)?.label || '历史资源' }}</div>
            <a-tag v-if="record.accessScope === 'private'" :bordered="false" color="gold">私有</a-tag>
            <a-tag v-if="record.origin !== 'builtin'" :bordered="false">{{ resourceLifecycleOptions.find((item) => item.value === record.lifecycleStatus)?.label || '已保留' }}</a-tag>
          </template>

          <template v-else-if="column.key === 'usage'">
            <a-button v-if="record.origin === 'builtin'" type="link" size="small" @click="handleView(record)">{{ record.status }}</a-button>
            <a-button
              v-else-if="!isMaskedVaultRecord(record)"
              type="link"
              size="small"
              class="media-usage-link"
              @click="openReferenceModal(record)"
            >
              <a-badge
                :status="record.usage?.referenceCount > 0 ? 'success' : 'warning'"
                :text="`${record.usage?.usageStatusLabel || '待扫描'} · ${record.usage?.referenceCount || 0}`"
              />
            </a-button>
          </template>

          <!-- 上传时间 -->
          <template v-else-if="column.key === 'createdAt'">
            <span class="media-time">{{ isMaskedVaultRecord(record) ? '—' : formatDate(record.createdAt) }}</span>
          </template>

          <!-- 操作按钮 -->
          <template v-else-if="column.key === 'action'">
            <a-tag v-if="isMaskedVaultRecord(record)" :bordered="false" color="orange">已隐藏</a-tag>
            <MediaRowActions v-else :record="record"
              @view="handleView(record)"
              @download="downloadSingleMedia(record)"
              @rename="handleRename(record)"
              @move="openSingleCategoryMove(record)"
              @references="openReferenceModal(record)"
              @delete="handleDelete(record)"
            />
          </template>
        </template>
      </BlogTable>
    </div>

    <div v-else class="media-cloud__body media-cloud__body--folders">
      <MediaFolderBrowser
        :categories="folderCategories"
        :active-folder-id="activeFolderId"
        :items="folderItems"
        :loading="folderLoading"
        :total="folderTotal"
        :page="folderPage"
        :page-size="folderPageSize"
        :keyword="folderKeyword"
        :builtin-type="folderBuiltinType"
        @filter-type="setFolderType"
        :selected-keys="folderSelectedKeys"
        :can-manage-shares="canManageMediaShares"
        :current-user-id="authStore.user?.id"
        @open-folder="openFolder"
        @back="backToFolderRoot"
        @upload="openUploadModal"
        @manage-categories="openCategoryManager($event)"
        @search="handleFolderSearch"
        @page-change="handleFolderPageChange"
        @selection-change="handleFolderSelectionChange"
        @view="handleView"
        @download="folderDownloads.downloadSingleMedia"
        @rename="handleRename"
        @move="openSingleCategoryMove"
        @references="openReferenceModal"
        @delete="handleDelete"
        @batch-download="folderDownloads.openBatchDownload"
        @batch-move="openFolderBatchCategoryMove"
        @batch-share="shareCreateVisible = true"
        @batch-delete="handleFolderBatchDelete"
        @clear-selection="clearFolderSelection"
      />
    </div>

    <MediaPersonalTools ref="tools" :options="tags" @changed="changed" />
    <MediaDerivative ref="derivative" @changed="handleUploadCompleted" />
    <MediaBatchRename ref="batchRename" @changed="handleUploadCompleted" />
    <MediaRenameModal
      v-model:open="renameModalVisible"
      :record="renameRecord"
      :submitting="renameSubmitting"
      @submit="submitRename"
    />

    <MediaDownloadModal
      v-model:open="downloadModalVisible"
      :records="selectedMediaRecords"
      :submitting="downloadSubmitting"
      @submit="submitBatchDownload"
    />

    <MediaDownloadModal
      v-model:open="folderDownloadModalVisible"
      :records="folderSelectedRecords"
      :submitting="folderDownloadSubmitting"
      @submit="submitFolderBatchDownload"
    />

    <MediaCategoryMoveModal
      v-model:open="categoryMoveModalVisible"
      :record="categoryMoveRecord"
      :selected-count="categoryMoveIds.length"
      :vault-ids="categoryMoveVaultIds"
      :categories="categoryMoveOptions"
      :submitting="categoryMoveSubmitting"
      @submit="submitCategoryMove"
    />

    <MediaReferenceModal
      v-model:open="referenceModalVisible"
      :record="referenceRecord"
    />

    <BuiltinMediaPreview v-if="previewVisible && previewRecord?.origin === 'builtin'" :key="previewRecord.id"
      :record="previewRecord" @close="previewVisible = false" />
    <MediaPreviewModal v-else v-model:open="previewVisible" :record="previewRecord" @download="downloadSingleMedia" />

    <MediaShareCreateModal
      v-model:open="shareCreateVisible"
      :media-ids="activeSelectedMediaKeys"
      @created="handleShareCreated"
    />

    <MediaQuickCreateModal
      v-model:open="categoryModalVisible"
      :categories="categories"
      :current-user-id="authStore.user?.id || ''"
      :submitting="categorySubmitting"
      :initial-parent-id="categoryInitialParentId"
      @create="saveCategoryFromModal($event)"
    />

    <MediaGuideModal v-model:open="mediaGuideVisible" :topic="mediaGuideTopic" />

    <a-modal
      v-model:open="vaultModalVisible"
      :title="vaultModalMode === 'setup' ? '设置密码箱密码' : '解锁密码箱'"
      ok-text="确认"
      cancel-text="取消"
      :confirm-loading="vaultSubmitting"
      :destroy-on-close="true"
      :body-style="{ maxHeight: '48vh', overflow: 'auto' }"
      @cancel="closeVaultModal"
      @ok="submitVaultAccess"
    >
      <a-form layout="vertical" @submit.prevent="submitVaultAccess">
        <a-form-item :label="vaultModalMode === 'setup' ? '设置密码' : '密码箱密码'">
          <a-input-password
            v-model:value="vaultPassword"
            autofocus
            :placeholder="vaultModalMode === 'setup' ? '请输入 8-72 位密码' : '请输入密码箱密码'"
            @press-enter="submitVaultAccess"
          />
        </a-form-item>
        <p class="media-vault-modal__hint">
          {{ vaultModalMode === 'setup' ? '密码设置后会立即解锁当前密码箱。' : '验证通过后才能查看、上传和管理密码箱内的资源。' }}
        </p>
      </a-form>
    </a-modal>
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, h, nextTick, onActivated, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  EyeInvisibleOutlined,
  EyeOutlined,
  InboxOutlined,
  LockOutlined,
  QuestionCircleOutlined,
  StarFilled,
  ReloadOutlined
} from '@ant-design/icons-vue'
import BlogTable from '@/components/BlogTable.vue'
import MediaBatchActions from './MediaBatchActions.vue'
import MediaDownloadModal from './MediaDownloadModal.vue'
import MediaHeaderActions from './MediaHeaderActions.vue'
import MediaRowActions from './MediaRowActions.vue'
import MediaPersonalTools from './MediaPersonalTools.vue'
import MediaDerivative from './MediaDerivative.vue'
import MediaBatchRename from './MediaBatchRename.vue'
import { usePersonalMedia } from './usePersonalMedia'
import MediaRenameModal from './MediaRenameModal.vue'
import MediaCategoryMoveModal from './MediaCategoryMoveModal.vue'
import MediaPreviewModal from './MediaPreviewModal.vue'
import MediaReferenceModal from './MediaReferenceModal.vue'
import { useMediaUploadStore } from '@/stores/mediaUpload'
import MediaGuideModal from './MediaGuideModal.vue'
import MediaShareCreateModal from './MediaShareCreateModal.vue'
import MediaFolderBrowser from './MediaFolderBrowser.vue'
import MediaQuickCreateModal from './MediaQuickCreateModal.vue'
import MediaViewSwitcher from './MediaViewSwitcher.vue'
import {
  DEFAULT_MEDIA_ALLOWED_EXTENSIONS,
  normalizeAllowedMediaExtensions
} from './mediaUploadConfig'
import {
  createAdminMediaCategory,
  deleteAdminMedia,
  getAdminMediaStatistics,
  getAdminMediaStorageUsage,
  getAdminMediaDeleteRisk,
  getAdminMediaUploadRules,
  listAdminMedia,
  listAdminMediaCategories,
  batchDeleteAdminMedia,
  batchMoveAdminMediaCategory,
  moveAdminMediaCategory,
  renameAdminMedia,
  getAdminMediaVaultStatus,
  lockAdminMediaVault,
  setupAdminMediaVault,
  unlockAdminMediaVault
} from '@/services/admin'
import { useAdminActions } from '@/composables/useAdminUi'
import { useAuthStore } from '@/stores/auth'
import {
  getMediaCategoryPath,
  getMovableMediaCategories,
  getUploadMediaCategories,
  getMediaActionRestrictions,
  getMediaCategoryQuery
} from './mediaCategoryOptions'
import { getMediaThumbnailUrl, hideFailedThumbnail } from './mediaThumbnailUrl'
import { useMediaDownloads } from './useMediaDownloads'
import { useMediaConfirm } from './useMediaConfirm'
import { isBuiltinId, scopeOptions, useMediaScope } from './useMediaScope'

const BuiltinMediaPreview = defineAsyncComponent(() => import('./BuiltinMediaPreview.vue'))

const tableRef = ref(null)
const router = useRouter()
const route = useRoute()
const uploadStore = useMediaUploadStore()
const errorMessage = ref('')
const categories = ref([])
const folderCategories = ref([])
const keyword = ref('')
const filterCategory = ref(route.query.view === 'list' && isBuiltinId(route.query.categoryId) ? route.query.categoryId : undefined)
const filterFileClass = ref(undefined)
const filterUsageStatus = ref(undefined)
const filterScene = ref(undefined)
const filterLifecycle = ref(undefined)
const resourceSceneOptions = [
  ['admin-library', '媒体素材'], ['article-cover', '文章封面'], ['article-content', '文章正文图片'],
  ['user-avatar', '用户头像'], ['resume-photo', '简历照片'], ['discussion-attachment', '讨论附件'],
  ['feedback-image', '意见反馈'], ['work-journal-evidence', '工作日志'], ['article-resource', '文章附件'],
  ['home-gallery-image', '首页展览图片'], ['weather-gallery-image', '天气背景图片'], ['site-icon', '网站图标']
].map(([value, label]) => ({ value, label }))
const resourceLifecycleOptions = [
  ['pending', '待保存 / 待清理'], ['attached', '业务正在使用'], ['retained', '主动保留素材']
].map(([value, label]) => ({ value, label }))
const categoryModalVisible = ref(false)
const categorySubmitting = ref(false)
const categoryInitialParentId = ref('')
const actionLoadingKey = ref('')
const renameModalVisible = ref(false)
const renameSubmitting = ref(false)
const renameRecord = ref(null)
const categoryMoveModalVisible = ref(false)
const categoryMoveSubmitting = ref(false)
const categoryMoveRecord = ref(null)
const categoryMoveIds = ref([])
const referenceModalVisible = ref(false)
const referenceRecord = ref(null)
const mediaGuideVisible = ref(false)
const mediaGuideTopic = ref('overview')
const shareCreateVisible = ref(false)
const uploadRules = ref({
  maxFiles: 5,
  maxFileSizeMB: 20,
  allowedExtensions: [...DEFAULT_MEDIA_ALLOWED_EXTENSIONS]
})
const selectedMediaKeys = ref([])
const selectedMediaRecords = ref([])
const viewMode = ref(route.query.view === 'list' ? 'list' : 'folders')
const activeFolderId = ref(String(route.query.categoryId || route.query.category || ''))
const folderKeyword = ref(String(route.query.keyword || ''))
const folderBuiltinType = ref('')
const folderPage = ref(1)
const folderPageSize = ref(20)
const folderItems = ref([])
const folderTotal = ref(0)
const folderLoading = ref(false)
const folderSelectedKeys = ref([])
const folderSelectedRecords = ref([])
let creatingUploadInbox = false
const vaultModalVisible = ref(false)
const vaultModalMode = ref('unlock')
const vaultPassword = ref('')
const vaultSubmitting = ref(false)
const vaultTargetFolder = ref(null)
const vaultStatus = ref({ configured: false, unlocked: false, remainingSeconds: 0, expiresAt: null })
const vaultDetailsVisible = ref(false)
const vaultRecordsPresent = ref(false)
const vaultNow = ref(Date.now())
const vaultRemainingSeconds = ref(0)
let vaultTimer = null
let disposed = false
let vaultRequest = 0
let folderRequest = 0
let folderResultKey = ''
let listRequest = 0
let latestListTask
let categoryRequest = 0
let folderCategoryRequest = 0
let deleteRiskRequest = 0
const { runAction } = useAdminActions()
const { confirmAction, cancelConfirmations } = useMediaConfirm()
const authStore = useAuthStore()
const { tools, quick, tag, tags, options, byId, used, changed, reload: reloadMarks } = usePersonalMedia(authStore, handleUploadCompleted)
const canManageMediaShares = computed(() => authStore.canAccessPath('/console/manage/media-shares'))
const activeFolder = computed(() => folderCategories.value.find((item) => String(item.id) === String(activeFolderId.value) || item.name === activeFolderId.value) || null)
const uploadLocation = computed(() => viewMode.value === 'folders' ? activeFolderId.value : filterCategory.value)
const uploadCategories = computed(() => viewMode.value === 'folders' ? folderCategories.value : categories.value)
const currentUploadCategory = computed(() => viewMode.value === 'folders'
  ? activeFolder.value
  : categories.value.find((item) => String(item.id || item.name) === String(filterCategory.value)))
const canUploadCurrentFolder = computed(() => {
  if (viewMode.value === 'list' && (builtinList.value || mediaScope.value === 'business')) return false
  const category = currentUploadCategory.value
  return !uploadLocation.value || Boolean(category && !category.system && !category.virtual && String(category.owner) === String(authStore.user?.id))
})
const vaultContext = computed(() => (
  (viewMode.value === 'folders' && isVaultCategory(activeFolder.value)) ||
  (viewMode.value === 'list' && !builtinList.value && (
    vaultStatus.value.configured ||
    categories.value.find((item) => String(item.id) === String(filterCategory.value))?.accessMode === 'vault' ||
    vaultRecordsPresent.value
  ))
))
function calculateVaultRemainingSeconds(status = vaultStatus.value, now = Date.now()) {
  if (!status.unlocked || !status.expiresAt) return 0
  return Math.max(0, Math.ceil((new Date(status.expiresAt).getTime() - now) / 1000))
}
const vaultRemainingLabel = computed(() => {
  const seconds = vaultRemainingSeconds.value
  if (seconds <= 0) return '已到期'
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return minutes > 0 ? `${minutes} 分 ${String(remainder).padStart(2, '0')} 秒` : `${remainder} 秒`
})
const {
  downloadModalVisible,
  downloadSubmitting,
  downloadSingleMedia,
  openBatchDownload,
  submitBatchDownload
} = useMediaDownloads({ selectedMediaRecords, clearSelection: clearMediaSelection })
const folderDownloads = useMediaDownloads({
  selectedMediaRecords: folderSelectedRecords,
  clearSelection: clearFolderSelection
})
const derivative = ref(null)
const batchRename = ref(null)
provide('mediaDerivative', (record) => derivative.value?.open(record))
provide('renameGroup', () => batchRename.value?.open(viewMode.value === 'list' ? selectedMediaRecords.value : folderSelectedRecords.value))
const {
  downloadModalVisible: folderDownloadModalVisible,
  downloadSubmitting: folderDownloadSubmitting,
  submitBatchDownload: submitFolderBatchDownload
} = folderDownloads

const fileClassOptions = [
  { label: '图片', value: 'image' },
  { label: '内置视频', value: 'video' },
  { label: '内置字体', value: 'font' },
  { label: '代码', value: 'code' },
  { label: '文档', value: 'document' },
  { label: '压缩包/安装包', value: 'archive' },
  { label: '其他', value: 'other' }
]

const usageStatusOptions = [
  { label: '已引用', value: 'referenced' },
  { label: '疑似未引用', value: 'unreferenced' }
]

const { scope: mediaScope, builtin: builtinList, categoryOptions: filterCategoryOptions, query: scopeQuery } = useMediaScope({
  categories, account: authStore, filter: filterCategory, keyword, initial: filterCategory.value
})

function changeScope() {
  filterCategory.value = undefined
  filterFileClass.value = undefined
  for (const field of [filterUsageStatus, filterScene, filterLifecycle, quick, tag]) field.value = undefined
  updateFolderRoute()
}

const categoryMoveRecords = computed(() => categoryMoveRecord.value ? [categoryMoveRecord.value]
  : viewMode.value === 'folders' ? folderSelectedRecords.value : selectedMediaRecords.value)
const categoryMoveVaultIds = computed(() => categoryMoveRecords.value.filter((item) => item.accessScope === 'vault').map((item) => item.id))
const categoryMoveOptions = computed(() => getMovableMediaCategories(categories.value, categoryMoveRecords.value, authStore.user?.id))

const tableParams = computed(() => ({
  ...scopeQuery.value,
  keyword: keyword.value || undefined,
  fileClass: filterFileClass.value || undefined,
  ...(!builtinList.value && {
    quick: quick.value, tag: tag.value,
    usageStatus: filterUsageStatus.value || undefined,
    scene: filterScene.value || undefined,
    lifecycleStatus: filterLifecycle.value || undefined
  })
}))

const hasFilters = computed(() => Object.values(tableParams.value).some(Boolean))

function clearFilters(syncRoute = true) {
  keyword.value = ''
  for (const field of [mediaScope, filterCategory, filterFileClass, filterUsageStatus, filterScene, filterLifecycle, quick, tag]) {
    field.value = undefined
  }
  if (syncRoute && viewMode.value === 'list' && isBuiltinId(route.query.categoryId)) updateFolderRoute()
  clearMediaSelection()
}

const columns = [
  {
    title: '文件信息',
    key: 'asset',
    width: 320,
    fixed: 'left'
  },
  { title: '类型', key: 'fileClass', width: 90, align: 'center' },
  { title: '大小', key: 'size', width: 95, align: 'right' },
  { title: '分类', key: 'category', width: 120, align: 'center' },
  { title: '来源 / 保留状态', key: 'resourceState', width: 175 },
  { title: '使用状态', key: 'usage', width: 140, align: 'center' },
  { title: '上传时间', key: 'createdAt', width: 170, align: 'center' },
  { title: '操作', key: 'action', width: 150, align: 'center', fixed: 'right' }
]

const mediaRowSelection = computed(() => ({
  fixed: true,
  selectedRowKeys: selectedMediaKeys.value,
  getCheckboxProps: (record) => ({ disabled: record.origin === 'builtin' || isMaskedVaultRecord(record) }),
  onChange: (keys, rows) => {
    selectedMediaRecords.value = rows.filter((item) => item.origin !== 'builtin' && !isMaskedVaultRecord(item))
    selectedMediaKeys.value = selectedMediaRecords.value.map((item) => item.id)
  }
}))

const visibleFileClasses = computed(() => fileClassOptions.filter(item => {
  const presetType = ['image', 'video', 'font'].includes(item.value)
  if (builtinList.value) return presetType
  return !['video', 'font'].includes(item.value) || scopeQuery.value.builtinMode === 'combined'
}))

watch(visibleFileClasses, options => {
  if (filterFileClass.value && !options.some(item => item.value === filterFileClass.value)) filterFileClass.value = undefined
})

const summaryCards = computed(() => {
  return visibleFileClasses.value.map((item) => ({
    key: item.value,
    label: item.label,
    value: item.value,
    count: mediaStats.value[item.value] || 0
  }))
})

const mediaStats = ref({
  image: 0,
  code: 0,
  document: 0,
  archive: 0,
  other: 0
})
const mediaStorageUsage = ref(null)
const storageError = ref(false)
const storageLoading = ref(false)
const mediaStorageLabel = computed(() => {
  if (storageError.value) return '上传占用不可用'
  if (!mediaStorageUsage.value) return '统计上传占用中'
  return `资源存储 ${formatStorageSize(mediaStorageUsage.value.totalBytes)}`
})
const mediaStorageTooltip = computed(() => {
  if (storageError.value) return '上传目录占用统计暂时不可用，页面刷新后会重试'
  const usage = mediaStorageUsage.value
  if (!usage) return '正在统计上传资源目录占用'
  const detail = (usage.areas || []).map((area) => `${area.label} ${formatStorageSize(area.bytes)}`).join(' · ')
  const status = usage.status === 'partial' ? '部分目录无法读取，当前值不完整。' : ''
  return `服务器磁盘文件占用（非运行内存，包含原图和图片预览小图）· ${detail} · ${usage.fileCount} 个文件 · ${status}小图明细与清理入口：资源维护 > 缩略图缓存。统计时间 ${new Date(usage.scannedAt).toLocaleString('zh-CN')}`
})

const activeSelectedMediaKeys = computed(() => (
  viewMode.value === 'folders' ? folderSelectedKeys.value : selectedMediaKeys.value
))

function filterSelectOption(input, option) {
  const keyword = String(input || '').trim().toLowerCase()
  if (!keyword) return true
  const label = String(option?.label || '').toLowerCase()
  return label.includes(keyword)
}

function refreshTable() {
  tableRef.value?.refresh()
}


function handleMediaSelectionChange(keys) {
  selectedMediaKeys.value = keys.filter(key => !isBuiltinId(key))
}

function clearMediaSelection() {
  selectedMediaKeys.value = []
  selectedMediaRecords.value = []
  tableRef.value?.clearSelection()
}

function handleShareCreated() {
  clearMediaSelection()
  clearFolderSelection()
}

function toggleFileClassFilter(value) {
  filterFileClass.value = filterFileClass.value === value ? undefined : value
}

function formatFileSize(size = 0) {
  if (size >= 1024 * 1024) {
    return `${(size / 1024 / 1024).toFixed(1)} MB`
  }
  return `${Math.ceil(size / 1024)} KB`
}

function formatStorageSize(size = 0) {
  const bytes = Math.max(0, Number(size) || 0)
  if (bytes >= 1024 ** 4) return `${(bytes / 1024 ** 4).toFixed(1)} TB`
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${Math.round(bytes)} B`
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-'
}

function getFileBadge(record) {
  return record.originalName?.split('.').at(-1)?.toUpperCase() || 'FILE'
}

function isMaskedVaultRecord(record) {
  return viewMode.value === 'list' && record?.accessScope === 'vault' && (
    !vaultStatus.value.unlocked || !vaultDetailsVisible.value
  )
}

function getFileClassLabel(fileClass) {
  return fileClassOptions.find((item) => item.value === fileClass)?.label || '其他'
}

function getFileClassColor(fileClass) {
  const map = {
    image: 'blue',
    code: 'geekblue',
    document: 'green',
    archive: 'orange',
    other: 'default'
  }
  return map[fileClass] || 'default'
}

function loadMedia(params) {
  // 列表翻页、筛选和刷新都从同一个入口清除选择，避免批量操作命中已离开视图的文件。
  clearMediaSelection()
  const current = ++listRequest
  const statsParams = { ...params }
  delete statsParams.fileClass
  // 引用筛选已在列表中一并统计各类型，避免同时执行两轮全库引用核对。
  const statsTask = params.usageStatus ? null : getAdminMediaStatistics(statsParams)
  const task = Promise.all([listAdminMedia(params), statsTask]).then(async ([result, stats]) => {
    if (disposed || viewMode.value !== 'list') return { items: [], total: 0 }
    if (current !== listRequest) return latestListTask !== task ? latestListTask : { items: [], total: 0 }
    const statistics = result.statistics || stats || await getAdminMediaStatistics(statsParams)
    if (disposed || viewMode.value !== 'list' || current !== listRequest) return latestListTask !== task ? latestListTask : { items: [], total: 0 }
    vaultRecordsPresent.value = statistics.vaultRecordsPresent
    mediaStats.value = statistics.byFileClass
    return result
  }).catch((error) => {
    if (disposed || viewMode.value !== 'list') return { items: [], total: 0 }
    if (current !== listRequest && latestListTask !== task) return latestListTask
    throw error
  })
  latestListTask = task
  return task
}

async function loadMediaStorage(refresh = false) {
  storageLoading.value = true
  try {
    mediaStorageUsage.value = await getAdminMediaStorageUsage({ refresh })
    storageError.value = false
  } catch {
    storageError.value = true
  } finally {
    storageLoading.value = false
  }
}

async function loadCategories() {
  const current = ++categoryRequest
  const result = await listAdminMediaCategories({ scope: authStore.isSuperAdmin ? 'all' : undefined })
  if (!disposed && current === categoryRequest) categories.value = result
}

async function loadFolderCategories() {
  const current = ++folderCategoryRequest
  const result = await listAdminMediaCategories({
    scope: authStore.isSuperAdmin ? 'all' : undefined
  })
  if (!disposed && current === folderCategoryRequest) folderCategories.value = result
}

function updateFolderRoute() {
  const query = { ...route.query }
  delete query.tab
  delete query.category
  delete query.itemsView
  router.replace({
    query: {
      ...query,
      view: viewMode.value,
      categoryId: viewMode.value === 'folders' ? activeFolderId.value || undefined
        : builtinList.value ? filterCategory.value || 'builtin' : undefined,
      keyword: viewMode.value === 'folders' && folderKeyword.value ? folderKeyword.value : undefined
    }
  })
}

function changeViewMode(value) {
  deleteRiskRequest += 1
  cancelConfirmations()
  closeVaultModal()
  folderRequest += 1
  listRequest += 1
  clearMediaSelection()
  clearFolderSelection()
  previewVisible.value = false
  referenceModalVisible.value = false
  const currentBuiltin = value === 'list' ? activeFolderId.value : filterCategory.value || (builtinList.value && 'builtin')
  viewMode.value = value
  if (value === 'list' && (isBuiltinId(currentBuiltin) || builtinList.value)) {
    clearFilters(false)
    if (isBuiltinId(currentBuiltin)) {
      mediaScope.value = 'builtin'
      filterCategory.value = currentBuiltin
      filterFileClass.value = folderBuiltinType.value || undefined
      keyword.value = folderKeyword.value
    }
  }
  if (value === 'folders') {
    activeFolderId.value = isBuiltinId(currentBuiltin) ? currentBuiltin : ''
    folderKeyword.value = activeFolderId.value ? keyword.value : ''
    folderBuiltinType.value = activeFolderId.value ? filterFileClass.value || '' : ''
    folderPage.value = 1
    folderSelectedKeys.value = []
    loadFolderCategoriesAndItems()
  }
  updateFolderRoute()
}

function applyVaultStatus(status = {}) {
  const wasUnlocked = vaultStatus.value.unlocked
  vaultStatus.value = {
    configured: status.configured === true,
    unlocked: status.unlocked === true && new Date(status.expiresAt).getTime() > Date.now(),
    enabled: status.enabled !== false,
    categoryId: status.categoryId || null,
    expiresAt: status.expiresAt || null,
    remainingSeconds: Number(status.remainingSeconds) || 0
  }
  vaultNow.value = Date.now()
  vaultRemainingSeconds.value = calculateVaultRemainingSeconds(vaultStatus.value, vaultNow.value)
  if (!vaultStatus.value.unlocked) {
    deleteRiskRequest += 1
    cancelConfirmations()
    // 使锁定前发出的列表请求失效，回收站组件卸载后也不保留已解锁的名称和选择。
    listRequest += 1
    latestListTask = Promise.resolve({ items: [], total: 0 })
    if (isVaultCategory(activeFolder.value)) folderRequest += 1
    if (wasUnlocked) closeVaultModal()
    vaultDetailsVisible.value = false
    vaultRecordsPresent.value = false
    previewVisible.value = false
    previewRecord.value = null
    referenceModalVisible.value = false
    referenceRecord.value = null
    renameModalVisible.value = false
    renameRecord.value = null
    categoryMoveModalVisible.value = false
    categoryMoveRecord.value = null
    categoryMoveIds.value = []
    downloadModalVisible.value = false
    folderDownloadModalVisible.value = false
    shareCreateVisible.value = false
    clearMediaSelection()
    clearFolderSelection()
    if (activeFolder.value?.accessMode === 'vault') {
      folderLoading.value = false
      folderItems.value = []
      folderTotal.value = 0
      clearFolderSelection()
    }
    if (viewMode.value === 'list') tableRef.value?.refresh()
  }
}

async function syncVaultStatus() {
  const current = ++vaultRequest
  try {
    const status = await getAdminMediaVaultStatus()
    if (disposed || current !== vaultRequest) return
    applyVaultStatus(status)
  } catch {
    if (disposed || current !== vaultRequest) return
    // 状态同步失败时保留锁定视图，后续进入密码箱时仍会重新校验。
    applyVaultStatus()
  }
}

function startVaultClock() {
  if (vaultTimer) clearInterval(vaultTimer)
  vaultTimer = window.setInterval(() => {
    vaultNow.value = Date.now()
    vaultRemainingSeconds.value = calculateVaultRemainingSeconds(vaultStatus.value, vaultNow.value)
    if (vaultStatus.value.unlocked && vaultRemainingSeconds.value <= 0) {
      applyVaultStatus()
      void syncVaultStatus()
    }
  }, 1000)
}

function toggleVaultDetails() {
  if (!vaultStatus.value.unlocked) {
    openVaultRevealModal()
    return
  }
  vaultDetailsVisible.value = !vaultDetailsVisible.value
}

async function openVaultRevealModal() {
  const current = ++vaultRequest
  vaultTargetFolder.value = null
  try {
    const status = await getAdminMediaVaultStatus()
    if (disposed || current !== vaultRequest) return
    applyVaultStatus(status)
    vaultModalMode.value = status?.configured ? (vaultStatus.value.unlocked ? 'open' : 'unlock') : 'setup'
    if (vaultModalMode.value === 'open') {
      vaultDetailsVisible.value = true
      refreshTable()
      return
    }
    vaultPassword.value = ''
    vaultModalVisible.value = true
  } catch (error) {
    message.error(error.message || '密码箱状态获取失败')
  }
}

async function lockVault() {
  // 本地先隐藏，网络故障也不能让用户点击“结束验证”后仍继续显示密码箱内容。
  applyVaultStatus({ ...vaultStatus.value, unlocked: false })
  const current = ++vaultRequest
  try {
    const status = await lockAdminMediaVault()
    if (disposed || current !== vaultRequest) return
    applyVaultStatus(status)
    tableRef.value?.refresh()
    if (activeFolder.value?.accessMode === 'vault') await loadFolderItems()
    message.success('已结束本次密码箱验证')
  } catch (error) {
    message.error(error.message || '结束密码箱验证失败')
  }
}

async function handleCategoryFilterChange(value) {
  if (isBuiltinId(value)) {
    if (!['image', 'video', 'font'].includes(filterFileClass.value)) filterFileClass.value = undefined
    for (const field of [filterUsageStatus, filterScene, filterLifecycle, quick, tag]) field.value = undefined
  } else if (['video', 'font'].includes(filterFileClass.value)) filterFileClass.value = undefined
  updateFolderRoute()
  const category = categories.value.find((item) => String(item.id || item.name) === String(value || ''))
  if (category?.accessMode !== 'vault' && category?.builtinKey !== 'vault') return
  vaultTargetFolder.value = category
  await openFolder(category)
}

async function openFolder(folder) {
  const current = ++vaultRequest
  if (folder?.accessMode === 'vault' || folder?.builtinKey === 'vault') {
    const currentUserId = String(authStore.user?.id || authStore.user?._id || '')
    if (folder.owner && currentUserId && String(folder.owner) !== currentUserId) {
      message.error('密码箱只能由所属用户使用自己的密码解锁')
      return
    }
    vaultTargetFolder.value = folder
    try {
      const status = await getAdminMediaVaultStatus()
      if (disposed || current !== vaultRequest) return
      applyVaultStatus(status)
      vaultTargetFolder.value = folder
      vaultModalMode.value = status?.configured ? (vaultStatus.value.unlocked ? 'open' : 'unlock') : 'setup'
      if (vaultModalMode.value === 'open') {
        enterVaultFolder(folder)
        return
      }
      vaultPassword.value = ''
      vaultModalVisible.value = true
    } catch (error) {
      errorMessage.value = error.message || '密码箱状态获取失败'
      if (!disposed && current === vaultRequest) message.error(errorMessage.value)
    }
    return
  }

  enterVaultFolder(folder)
}

function enterVaultFolder(folder) {
  vaultRequest += 1
  activeFolderId.value = folder?.id || folder?.name || ''
  folderBuiltinType.value = ''
  folderPage.value = 1
  folderKeyword.value = ''
  // 文件夹视图在密码验证通过后直接展示内容；眼睛按钮只服务于列表视图。
  vaultDetailsVisible.value = true
  previewVisible.value = false
  referenceModalVisible.value = false
  clearFolderSelection()
  updateFolderRoute()
  loadFolderItems()
}

function closeVaultModal() {
  vaultRequest += 1
  vaultModalVisible.value = false
  vaultPassword.value = ''
  vaultTargetFolder.value = null
}

async function submitVaultAccess() {
  const password = String(vaultPassword.value || '')
  if (!password) {
    message.error('请输入密码箱密码')
    return
  }
  if (vaultModalMode.value === 'setup' && (password.length < 8 || password.length > 72)) {
    message.error('密码箱密码长度应为 8-72 位')
    return
  }

  const current = ++vaultRequest
  vaultSubmitting.value = true
  try {
    const status = vaultModalMode.value === 'setup'
      ? await setupAdminMediaVault(password)
      : await unlockAdminMediaVault(password)
    if (disposed || current !== vaultRequest) return
    applyVaultStatus(status)
    const target = vaultTargetFolder.value
    vaultTargetFolder.value = null
    vaultModalVisible.value = false
    vaultPassword.value = ''
    await loadFolderCategories()
    if (disposed || current !== vaultRequest) return
    if (target && vaultStatus.value.unlocked) {
      enterVaultFolder(target)
    } else if (vaultStatus.value.unlocked) {
      vaultDetailsVisible.value = true
      refreshTable()
    }
  } catch (error) {
    if (!disposed && current === vaultRequest) message.error(error.message || '密码箱验证失败')
  } finally {
    vaultSubmitting.value = false
  }
}

function backToFolderRoot() {
  vaultRequest += 1
  folderRequest += 1
  folderLoading.value = false
  folderItems.value = []
  folderTotal.value = 0
  activeFolderId.value = ''
  folderBuiltinType.value = ''
  folderPage.value = 1
  folderKeyword.value = ''
  clearFolderSelection()
  updateFolderRoute()
}

function setFolderType(value) {
  folderBuiltinType.value = value || ''
  folderPage.value = 1
  loadFolderItems()
}

function handleFolderSearch(value) {
  folderKeyword.value = value || ''
  folderPage.value = 1
  clearFolderSelection()
  updateFolderRoute()
  loadFolderItems()
}

function handleFolderPageChange({ page, pageSize }) {
  clearFolderSelection()
  folderPage.value = page
  folderPageSize.value = pageSize
  loadFolderItems()
}

function handleFolderSelectionChange(keys, rows) {
  folderSelectedKeys.value = keys
  folderSelectedRecords.value = rows
}

function clearFolderSelection() {
  folderSelectedKeys.value = []
  folderSelectedRecords.value = []
}

/**
 * 从当前文件夹或列表筛选位置打开上传，只有根目录允许默认投递到本人的顶层“未分类”。
 * @param {object|string} category 文件夹工具栏传入的分类或编号，顶部入口沿用当前视图的位置。
 * @returns {Promise<void>} 打开上传清单，或在需要验证时转入密码箱验证流程。
 * @throws {Error} 分类不可用时提示刷新并停止，避免将文件静默保存到其他目录。
 */
async function openUploadModal(category = '') {
  if (creatingUploadInbox) return
  const ownerId = authStore.user?.id
  const preferred = category
    ? (typeof category === 'object' ? category : uploadCategories.value.find((item) => String(item.id) === category))
    : currentUploadCategory.value
  if ((category || uploadLocation.value) && !preferred) return message.info('上传目录已失效，请刷新分类后重试')
  if (preferred?.system || preferred?.virtual) return message.info('系统分类由所属业务维护，请到对应业务上传')
  const vault = isVaultCategory(preferred)
  if (vault && !vaultStatus.value.unlocked) return openFolder(preferred)
  if (uploadStore.started && uploadStore.state !== 'success') {
    // 续传需要沿用任务创建时的目标，不能把尚未结束的文件转投到刚打开的目录。
    message.info(`「${uploadStore.categoryLabel}」还有未完成的上传，请先继续或结束本批次`)
    uploadStore.open()
    return
  }
  try {
    let available = getUploadMediaCategories(uploadCategories.value, ownerId, vault)
    const isInbox = (item) => !item.parentId && item.name === '未分类'
    if (!preferred && !available.some(isInbox)) {
      creatingUploadInbox = true
      await createAdminMediaCategory({ name: '未分类', parentId: null, description: '尚未整理到其他自建分类的素材' })
      await Promise.all([loadCategories(), loadFolderCategories()])
      if (disposed || uploadLocation.value || ownerId !== authStore.user?.id) return
      available = getUploadMediaCategories(uploadCategories.value, ownerId)
    }
    const target = preferred ? available.find((item) => item.id === preferred.id) : available.find(isInbox)
    if (!target) return message.info('上传目录不可用，请刷新分类后重试')
    uploadStore.open({
      ownerId,
      rules: uploadRules.value,
      categoryOptions: available.map((item) => ({
        value: item.id,
        name: item.name,
        label: getMediaCategoryPath(item, uploadCategories.value)
      })),
      categoryId: target.id
    })
  } catch (error) {
    message.error(error.message || '无法打开上传，请刷新分类后重试')
  } finally {
    creatingUploadInbox = false
  }
}

function openFolderBatchCategoryMove() {
  if (folderSelectedRecords.value.some((item) => getMediaActionRestrictions(item).moveReason)) return message.info('选择中包含业务维护文件，请到对应业务修改')
  categoryMoveRecord.value = null
  categoryMoveIds.value = [...folderSelectedKeys.value]
  categoryMoveModalVisible.value = true
}

function handleFolderBatchDelete() {
  const ids = [...folderSelectedKeys.value]
  if (!ids.length) return

  confirmMediaDelete(ids, {
    title: '批量移入回收站',
    getContent: () => (`确认将选中的 ${ids.length} 个媒体资源移入回收站？数据库记录和服务器文件会保留，可在回收站恢复或彻底删除。`),
    okText: '批量移入回收站',
    okType: 'danger',
    async onOk(approvedIds = ids) {
      await runAction(() => batchDeleteAdminMedia(approvedIds), {
        successMessage: `已移入回收站 ${approvedIds.length} 个媒体文件`,
        errorMessage: '批量删除失败',
        onSuccess: async () => {
          clearFolderSelection()
          await loadFolderCategoriesAndItems()
          await loadCategories()
        }
      })
    }
  }).catch(() => {})
}

async function loadFolderCategoriesAndItems() {
  await loadFolderCategories()
  if (activeFolderId.value && !activeFolder.value) {
    activeFolderId.value = ''
    folderKeyword.value = ''
    updateFolderRoute()
  }
  await loadFolderItems()
}

async function loadFolderItems() {
  clearFolderSelection()
  const current = ++folderRequest
  const category = activeFolder.value
  const vault = isVaultCategory(category)
  if ((!activeFolderId.value && !folderKeyword.value.trim()) || (activeFolderId.value && !category) || (vault && !vaultStatus.value.unlocked)) {
    folderItems.value = []
    folderTotal.value = 0
    folderLoading.value = false
    return
  }
  const key = JSON.stringify([activeFolderId.value, folderKeyword.value, folderBuiltinType.value, folderPage.value, folderPageSize.value])
  if (key !== folderResultKey) {
    folderItems.value = []
    folderTotal.value = 0
  }
  const stillCurrent = () => !disposed && current === folderRequest && viewMode.value === 'folders' &&
    key === JSON.stringify([activeFolderId.value, folderKeyword.value, folderBuiltinType.value, folderPage.value, folderPageSize.value]) &&
    (!vault || vaultStatus.value.unlocked)
  folderLoading.value = true
  errorMessage.value = ''
  try {
    const result = await listAdminMedia({
      ...getMediaCategoryQuery(activeFolderId.value, folderCategories.value),
      ...(category?.origin === 'builtin' && folderBuiltinType.value ? { fileClass: folderBuiltinType.value } : {}),
      // 根目录搜索不展示密码箱文件，只有完成独立验证的密码箱目录可请求。
      workspace: vault ? 'vault' : 'folders',
      ...(!category && folderKeyword.value.trim() ? { builtinMode: 'combined' } : {}),
      keyword: folderKeyword.value.trim() || undefined,
      page: folderPage.value,
      pageSize: folderPageSize.value
    })
    if (!stillCurrent()) return
    const lastPage = Math.max(1, Math.ceil(result.total / folderPageSize.value))
    if (folderPage.value > lastPage) {
      folderPage.value = lastPage
      return loadFolderItems()
    }
    folderResultKey = key
    folderItems.value = result.items
    folderTotal.value = result.total
    vaultRecordsPresent.value = vault && result.items.some((item) => item.accessScope === 'vault')
  } catch (error) {
    if (stillCurrent()) {
      folderItems.value = []
      folderTotal.value = 0
      errorMessage.value = error.message || '文件夹资源加载失败'
      message.error(errorMessage.value)
    }
  } finally {
    if (!disposed && current === folderRequest) folderLoading.value = false
  }
}

async function loadUploadRules() {
  const rules = await getAdminMediaUploadRules()
  uploadRules.value = {
    maxFiles: Number(rules.maxFiles) || 5,
    ...(rules.retries == null ? {} : { retries: rules.retries }),
    maxFileSizeMB: Number(rules.maxFileSizeMB) || 20,
    allowedExtensions: normalizeAllowedMediaExtensions(rules.allowedExtensions)
  }
}

async function handleUploadCompleted() {
  if (disposed) return
  await Promise.all([loadCategories(), loadMediaStorage(true)])
  await loadFolderCategoriesAndItems()
  tableRef.value?.refresh()
}

watch(() => uploadStore.completedVersion, () => {
  if (uploadStore.ownerId === authStore.user?.id) handleUploadCompleted()
})

const previewVisible = ref(false)
const previewRecord = ref(null)

function handleView(record) {
  if (record.origin !== 'builtin') used(record)
  previewRecord.value = record
  previewVisible.value = true
}

function handleDelete(record) {
  let reason = ''
  confirmMediaDelete([record.id], {
    title: '移入回收站',
    getContent: () => h('div', [
      h('p', '「' + record.originalName + '」将移入资源回收站，仍占用存储空间。'),
      h('input', {
        maxlength: 120, placeholder: '删除原因（可选）', 'aria-label': '删除原因',
        style: { width: '100%', padding: '6px', border: '1px solid var(--console-border-strong)', borderRadius: '6px', color: 'inherit', background: 'transparent' },
        onInput: (event) => { reason = event.target.value }
      })
    ]),
    okText: '移入回收站',
    okType: 'danger',
    async onOk() {
      actionLoadingKey.value = `delete:${record.id}`
      try {
        await runAction(() => deleteAdminMedia(record.id, reason), {
          successMessage: '文件已移入回收站',
          errorMessage: '删除失败',
          onSuccess: async () => {
            await loadCategories()
            await loadFolderCategoriesAndItems()
            tableRef.value?.refresh()
          }
        })
      } finally {
        actionLoadingKey.value = ''
      }
    }
  }).catch(() => {})
}

function handleRename(record) {
  renameRecord.value = record
  renameModalVisible.value = true
}

function openSingleCategoryMove(record) {
  const reason = getMediaActionRestrictions(record).moveReason
  if (reason) return message.info(reason)
  categoryMoveRecord.value = record
  categoryMoveIds.value = []
  categoryMoveModalVisible.value = true
}

function openBatchCategoryMove() {
  if (selectedMediaRecords.value.some((item) => getMediaActionRestrictions(item).moveReason)) return message.info('选择中包含业务维护文件，请到对应业务修改')
  categoryMoveRecord.value = null
  categoryMoveIds.value = [...selectedMediaKeys.value]
  categoryMoveModalVisible.value = true
}

async function submitCategoryMove(target) {
  if (!target?.id || !target?.name) {
    return
  }

  const record = categoryMoveRecord.value
  const ids = [...categoryMoveIds.value]
  if (!record && ids.length === 0) {
    return
  }

  categoryMoveSubmitting.value = true
  try {
    await runAction(
      () => record
        ? moveAdminMediaCategory(record.id, target)
        : batchMoveAdminMediaCategory(ids, target),
      {
        successMessage: record
          ? `已将资源迁移至「${target.name}」`
          : `已将 ${ids.length} 个资源迁移至「${target.name}」`,
        errorMessage: '资源分类迁移失败',
        onSuccess: async () => {
          categoryMoveModalVisible.value = false
          categoryMoveRecord.value = null
          categoryMoveIds.value = []
          clearMediaSelection()
          clearFolderSelection()
          await loadCategories()
          await loadFolderCategoriesAndItems()
          tableRef.value?.refresh()
        }
      }
    )
  } finally {
    categoryMoveSubmitting.value = false
  }
}

async function submitRename(nextName) {
  if (!renameRecord.value) return

  const value = String(nextName || '').trim()
  if (!value) {
    errorMessage.value = '请输入资源名称'
    return
  }

  renameSubmitting.value = true
  try {
    await runAction(() => renameAdminMedia(renameRecord.value.id, { originalName: value }), {
      successMessage: '资源名称已更新',
      errorMessage: '资源重命名失败',
      onSuccess: async () => {
        renameModalVisible.value = false
        renameRecord.value = null
        await loadCategories()
        await loadFolderCategoriesAndItems()
        tableRef.value?.refresh()
      }
    })
  } finally {
    renameSubmitting.value = false
  }
}

function handleBatchDelete() {
  const ids = [...selectedMediaKeys.value]
  if (!ids.length) return

  confirmMediaDelete(ids, {
    title: '批量移入回收站',
    getContent: () => (`确认将选中的 ${ids.length} 个媒体资源移入回收站？数据库记录和服务器文件会保留，可在回收站恢复或彻底删除。`),
    okText: '批量移入回收站',
    okType: 'danger',
    async onOk(approvedIds = ids) {
      await runAction(() => batchDeleteAdminMedia(approvedIds), {
        successMessage: `已移入回收站 ${approvedIds.length} 个媒体文件`,
        errorMessage: '批量删除失败',
        onSuccess: async () => {
          clearMediaSelection()
          await loadCategories()
          await loadFolderCategoriesAndItems()
          tableRef.value?.refresh()
        }
      })
    }
  }).catch(() => {})
}

async function confirmMediaDelete(ids, options) {
  const current = ++deleteRiskRequest
  try {
    const risk = await getAdminMediaDeleteRisk(ids)
    if (disposed || current !== deleteRiskRequest) return
    if (risk.items.length !== ids.length) return message.warning('部分文件不可用，请刷新后重试')
    if (risk.referencedCount > 0) {
      const blocked = risk.items.filter((item) => item.referenceCount > 0)
      const allowed = risk.items.filter((item) => item.referenceCount === 0).map((item) => item.media.id)
      if (!allowed.length) {
        message.warning(`${blocked.length} 个文件仍有使用位置，请查看引用详情`)
        if (blocked.length === 1) openReferenceModal(blocked[0].media)
        return
      }
      const names = blocked.slice(0, 5).map((item) => {
        const sources = [...new Set(item.references.map((ref) => ref.typeLabel))]
        return `${item.media.originalName}（${sources.join('、')}）`
      })
      return confirmAction({
        title: `仅将 ${allowed.length} 个无引用文件移入回收站？`,
        content: `已选 ${ids.length} 个，以下 ${blocked.length} 个将保留。${names.join('、')}${blocked.length > 5 ? '等' : ''}`,
        okText: '仅移入无引用文件',
        okType: 'danger',
        onOk: () => options.onOk(allowed)
      })
    }
    return confirmAction({ title: options.title, content: options.getContent?.(risk) || options.content,
      okText: options.okText, okType: options.okType, onOk: options.onOk })
  } catch (error) {
    message.error(error.message || '无法核对文件使用情况，请重试')
  }
}


function openReferenceModal(record) {
  referenceRecord.value = record
  referenceModalVisible.value = true
}


function openMediaGuide(topic) {
  mediaGuideTopic.value = topic
  mediaGuideVisible.value = true
}


function openCategoryManager(parentId = null) {
  categoryInitialParentId.value = String(parentId || '')
  categoryModalVisible.value = true
}

function isVaultCategory(item) {
  return item?.accessMode === 'vault' || item?.builtinKey === 'vault'
}

async function saveCategoryFromModal(input) {
  if (categorySubmitting.value) return
  if (!String(input?.name || '').trim()) {
    errorMessage.value = '请输入资源分类名称'
    message.warning(errorMessage.value)
    return
  }

  categorySubmitting.value = true
  errorMessage.value = ''
  try {
    await createAdminMediaCategory(input)
    categoryModalVisible.value = false
    message.success('文件夹已创建')
    await Promise.all([loadCategories(), loadFolderCategoriesAndItems()])
  } catch (error) {
    errorMessage.value = error.message || '分类保存失败'
    message.error(errorMessage.value)
  } finally {
    categorySubmitting.value = false
  }
}

watch(() => route.fullPath, () => {
  const nextView = route.query.view === 'list' ? 'list' : 'folders'
  const nextId = String(route.query.categoryId || route.query.category || '')
  const nextKeyword = String(route.query.keyword || '')
  if (nextView === 'list' && viewMode.value === 'list' && isBuiltinId(nextId)) {
    if (nextId !== (filterCategory.value || (builtinList.value && 'builtin'))) {
      mediaScope.value = 'builtin'
      filterCategory.value = nextId
    }
  }
  if (nextView === viewMode.value && (nextView !== 'folders' ||
    (nextId === activeFolderId.value && nextKeyword === folderKeyword.value))) return
  closeVaultModal()
  deleteRiskRequest += 1
  cancelConfirmations()
  folderRequest += 1
  listRequest += 1
  clearFolderSelection()
  clearMediaSelection()
  previewVisible.value = false
  referenceModalVisible.value = false
  viewMode.value = nextView
  if (nextView === 'list' && isBuiltinId(nextId)) {
    mediaScope.value = 'builtin'
    filterCategory.value = nextId
  }
  activeFolderId.value = nextId
  folderBuiltinType.value = ''
  folderKeyword.value = nextKeyword
  folderPage.value = 1
  if (nextView === 'folders') loadFolderItems()
})

// 从独立分类页切回缓存的资源页时，刷新目录和当前列表。
let initialized = false
onActivated(() => {
  if (initialized) Promise.all([handleUploadCompleted(), reloadMarks(), loadUploadRules()]).catch((error) => message.error(error.message || '资源刷新失败'))
})

onMounted(async () => {
  // 从组件挂载时就开始刷新，避免初始化请求较慢时倒计时迟迟不动。
  startVaultClock()
  try {
    await Promise.all([
      loadCategories(),
      loadUploadRules(),
      loadMediaStorage(),
      syncVaultStatus(),
      loadFolderCategories()
    ])
    if (viewMode.value === 'folders') {
      updateFolderRoute()
      await loadFolderItems()
    }
    if (viewMode.value === 'list' && typeof route.query.category === 'string') {
      const category = categories.value.find((item) => item.name === route.query.category)
      filterCategory.value = category?.id || route.query.category
      await nextTick()
      await tableRef.value?.refresh()
    }
  } catch (error) {
    errorMessage.value = error.message || '媒体页初始化失败'
    message.error(errorMessage.value)
  } finally {
    initialized = true
  }
})

onUnmounted(() => {
  disposed = true
  vaultRequest += 1
  folderRequest += 1
  listRequest += 1
  categoryRequest += 1
  folderCategoryRequest += 1
  if (vaultTimer) clearInterval(vaultTimer)
})
</script>

<style scoped>
.media-vault-modal__hint {
  margin: 0;
  color: var(--console-text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

/* ===== 页面容器：表格是绝对主角 ===== */
.media-cloud {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: var(--console-page-available-height);
}

/* ===== 顶层命令：页面身份在左，全局命令在右 ===== */
.media-cloud__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 0 2px 8px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--console-border);
}

.media-cloud__identity {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.media-storage-indicator {
  max-width: 190px;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-cloud__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--console-text);
  white-space: nowrap;
  line-height: 36px;
}

.media-cloud__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.media-list-empty {
  display: grid;
  gap: 8px;
  justify-items: center;
  padding: 24px 0;
  color: var(--console-text-secondary);
}

.media-cloud__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.media-cloud__topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

/* ===== 查询状态带：读取顺序为搜索 -> 条件 -> 类型 -> 选中操作 ===== */
.media-cloud__list-toolbar {
  display: flex;
  max-height: 40%;
  overflow-y: auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 8px 2px;
  flex-shrink: 0;
  border-bottom: 1px solid #e5e7eb;
}

.media-cloud__type-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-left: 10px;
  border-left: 1px solid var(--console-border);
  overflow-x: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.media-cloud__type-filter::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.media-type-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 3px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  font-size: 13px;
  color: #64748b;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
  user-select: none;
}

.media-type-chip:hover {
  border-color: var(--console-border-strong);
  color: var(--console-text);
  background: var(--console-surface-hover);
}

.media-type-chip.is-active {
  border-color: color-mix(in srgb, var(--console-primary) 32%, var(--console-border));
  background: var(--console-primary-soft);
  color: var(--console-primary-strong);
  font-weight: 500;
}

.media-type-chip b {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.media-batch-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  padding-left: 12px;
  border-left: 1px solid var(--console-border);
  flex-shrink: 0;
}

.media-batch-actions__count {
  color: #64748b;
  font-size: 13px;
  text-align: right;
  white-space: nowrap;
}

/* ===== 表格主体：占据剩余全部空间 ===== */
.media-cloud__body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0; /* 关键：允许 flex 子元素收缩 */
  overflow: hidden; /* 强制裁剪，防止内容撑开 */
}

.media-cloud__body--folders {
  overflow: hidden;
}

/* ===== 表格行：文件信息 ===== */
.media-file {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.media-file__thumb {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 6px;
  background: var(--console-surface-muted);
  border: 1px solid var(--console-border);
  position: relative;
}

.media-file__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  border-radius: 5px;
}

.media-file__ext {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #64748b;
}

/* 文件类型缩略图色彩 */
.media-file__thumb.is-image {
  background: color-mix(in srgb, var(--console-primary) 10%, var(--console-surface-muted));
  border-color: color-mix(in srgb, var(--console-primary) 28%, var(--console-border));
}
.media-file__thumb.is-image .media-file__ext { color: var(--console-primary-strong); }

.media-file__thumb.is-code {
  background: color-mix(in srgb, #52c41a 10%, var(--console-surface-muted));
  border-color: color-mix(in srgb, #52c41a 30%, var(--console-border));
}
.media-file__thumb.is-code .media-file__ext { color: #389e0d; }

.media-file__thumb.is-document {
  background: color-mix(in srgb, #faad14 12%, var(--console-surface-muted));
  border-color: color-mix(in srgb, #faad14 30%, var(--console-border));
}
.media-file__thumb.is-document .media-file__ext { color: #d48806; }

.media-file__thumb.is-archive {
  background: color-mix(in srgb, #ff4d4f 10%, var(--console-surface-muted));
  border-color: color-mix(in srgb, #ff4d4f 28%, var(--console-border));
}
.media-file__thumb.is-archive .media-file__ext { color: #cf1322; }

.media-file__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.media-file__name {
  font-size: 14px;
  font-weight: 500;
  color: #1e293b;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: default;
}

.media-file__url {
  font-size: 12px !important;
  color: #94a3b8 !important;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: inline-block;
}

/* ===== 类型标签 ===== */
.media-type-tag {
  font-size: 12px !important;
  line-height: 1 !important;
  padding-inline: 8px !important;
  border-radius: 6px !important;
  font-weight: 500 !important;
}

/* ===== 文件大小 ===== */
.media-size {
  font-size: 13px;
  color: #64748b;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ===== 分类标签 ===== */
.media-category-label {
  font-size: 13px;
  color: #475569;
  background: #f1f5f9;
  padding: 2px 10px;
  border-radius: 6px;
  white-space: nowrap;
  display: inline-block;
}

.media-usage-link {
  height: auto !important;
  padding: 0 !important;
  white-space: nowrap;
}

.media-usage-link :deep(.ant-badge-status-text) {
  color: #475569;
  font-size: 12px;
}

/* ===== 时间 ===== */
.media-time {
  font-size: 13px;
  color: #64748b;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* ===== 表格区域深度样式覆盖 ===== */


.dark-theme .media-cloud__toolbar,
.dark-theme .media-cloud__filters,
.dark-theme .media-cloud__actions {
  color: var(--console-text-secondary);
}

.dark-theme .media-cloud__list-toolbar {
  border-color: var(--console-border);
}

.dark-theme .media-cloud__topbar,
.dark-theme .media-cloud__type-filter,
.dark-theme .media-batch-actions {
  border-color: var(--console-border);
}

.dark-theme .media-batch-actions__count {
  color: var(--console-text-secondary);
}

.dark-theme .media-type-chip {
  color: var(--console-menu-text);
  border-color: transparent;
  background: transparent;
}

.dark-theme .media-type-chip:hover {
  color: var(--console-primary-strong);
  border-color: var(--console-primary-strong);
  background: var(--console-surface-hover);
}

.dark-theme .media-type-chip.is-active {
  color: var(--console-primary-strong);
  border-color: var(--console-primary-strong);
  background: var(--console-primary-soft);
}

.dark-theme .media-file__thumb,
.dark-theme .media-category-label,
.dark-theme .media-cloud__file-chip {
  color: var(--console-menu-text);
  border-color: var(--console-border);
  background: var(--console-surface-muted);
}

.dark-theme .media-file__name,
.dark-theme .media-cloud__title {
  color: var(--console-text);
}

.dark-theme .media-file__url,
.dark-theme .media-size,
.dark-theme .media-time,
.dark-theme .media-usage-link :deep(.ant-badge-status-text) {
  color: var(--console-text-secondary) !important;
}

.dark-theme .media-file__thumb.is-image,
.dark-theme .media-file__thumb.is-code,
.dark-theme .media-file__thumb.is-document,
.dark-theme .media-file__thumb.is-archive {
  border-color: var(--console-border);
  background: color-mix(in srgb, var(--console-primary) 10%, var(--console-surface-muted));
}

/* ===== 响应式 ===== */
@media (max-width: 1280px) {
  .media-cloud__list-toolbar {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .media-cloud__filters {
    flex-wrap: wrap;
  }

  .media-cloud__type-filter {
    flex-basis: 100%;
    order: 3;
    padding-left: 0;
    border-left: 0;
  }
}

@media (max-width: 720px) {
  .media-cloud__topbar {
    align-items: flex-start;
  }

  .media-cloud__topbar-actions {
    gap: 6px;
  }

  .media-cloud__title {
    font-size: 16px;
  }
}

@media (max-width: 900px) {
  .media-cloud {
    height: auto;
    min-height: 0;
  }

  .media-cloud__body {
    overflow: visible;
  }
}

@media (max-width: 768px) {
  .media-cloud__topbar {
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 10px;
  }

  .media-cloud__title {
    font-size: 16px;
  }

  .media-cloud__identity {
    flex-wrap: wrap;
  }

  .media-cloud__filters {
    display: grid;
    flex: 0 0 auto;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .media-cloud__actions {
    margin-left: auto;
  }

  .media-cloud__filters :deep(.ant-input-search),
  .media-cloud__filters :deep(.ant-select) {
    width: 100% !important;
  }

  .media-cloud__filters :deep(.ant-input-search) {
    grid-column: 1 / -1;
  }

  .media-cloud__list-toolbar {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
  }

  .media-cloud__type-filter {
    flex-basis: auto;
    width: 100%;
    padding-top: 8px;
    border-top: 1px solid var(--console-border);
  }

  .media-batch-actions {
    width: 100%;
    margin-left: 0;
    padding-top: 8px;
    padding-left: 0;
    border-top: 1px solid var(--console-border);
    border-left: 0;
  }

  .media-type-chip {
    padding: 3px 10px;
    font-size: 12px;
  }

  .media-file {
    gap: 10px;
  }

  .media-file__thumb {
    width: 44px;
    height: 44px;
    border-radius: 8px;
  }

  .media-file__name {
    font-size: 13px;
  }

  .media-file__url {
    max-width: 140px;
    font-size: 11px !important;
  }

}

@media (max-width: 480px) {
  .media-cloud__title {
    font-size: 15px;
  }

  .media-cloud__actions {
    gap: 6px;
  }

  .media-cloud__actions :deep(.ant-btn-primary) {
    padding-inline: 10px;
  }

  .media-type-chip {
    padding: 2px 8px;
    font-size: 11px;
  }

  .media-file {
    gap: 8px;
  }

  .media-file__thumb {
    width: 38px;
    height: 38px;
    border-radius: 6px;
  }

  .media-file__ext {
    font-size: 9px;
  }

  .media-file__name {
    font-size: 12px;
  }

  .media-file__url {
    max-width: 100px;
    font-size: 10px !important;
  }

}
</style>
