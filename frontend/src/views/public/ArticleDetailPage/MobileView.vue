<template>
  <section
    class="mobile-reader"
    :class="{
      'mobile-reader--console': inConsole,
      'mobile-reader--immersive': isImmersiveReading,
      'mobile-reader--footer-hidden': !actionBarVisible
    }"
  >
    <div v-if="loading" class="mobile-reader__state" aria-busy="true">正在加载文章...</div>
    <div v-else-if="errorMessage" class="mobile-reader__state mobile-reader__state--error">
      <RequestErrorState :message="errorMessage" :loading="loading" @retry="loadArticle" />
    </div>

    <template v-else>
      <header class="mobile-reader__topbar">
        <a-button class="mobile-reader__icon-btn" type="text" :aria-label="backLabel" @click="goBack">
          <template #icon><ArrowLeftOutlined /></template>
        </a-button>
        <strong>阅读</strong>
        <a-button
          class="mobile-reader__icon-btn"
          type="text"
          :class="{ 'is-active': favoritedByCurrentUser }"
          :disabled="isAdminPreview || !authStore.isLoggedIn"
          aria-label="收藏文章"
          @click="toggleFavorite"
        >
          <template #icon><StarOutlined /></template>
        </a-button>
      </header>

      <article class="mobile-reader__article">
        <div class="mobile-reader__kicker">
          <router-link v-if="article.category?.slug" :to="categoryPath">{{ article.category.name }}</router-link>
          <span>{{ formatDate(article.publishedAt || article.createdAt) }} 发布</span>
        </div>

        <h1>{{ article.title }}</h1>

        <div class="mobile-reader__meta">
          <span>{{ formatMetric(article.viewCount) }} 阅读</span>
          <span>{{ formatMetric(likeCount) }} 点赞</span>
          <span>{{ formatMetric(favoriteCount) }} 收藏</span>
          <span>{{ article.author?.username || '知识库作者' }}</span>
        </div>

        <div v-if="article.tags?.length" class="mobile-reader__chips">
          <router-link
            v-for="tag in article.tags"
            :key="tag.id || tag.slug || tag.name"
            :to="tagPath(tag.slug)"
          >
            #{{ tag.name }}
          </router-link>
        </div>

        <div v-if="article.resources?.length" class="mobile-reader__resources">
          <strong>关联资源</strong>
          <a
            v-for="resource in article.resources"
            :key="`${resource.url}-${resource.name}`"
            :href="resource.url"
            target="_blank"
            rel="noreferrer"
          >
            {{ resource.name }}
          </a>
        </div>

        <div class="mobile-reader__content" :style="{ fontSize: `${fontSize}px` }">
          <ArticleContentRenderer
            :article="article"
            :asset-base="legacyAssetBase"
            :code-wrap="isImmersiveReading"
            :expand-code-blocks="isImmersiveReading"
          />
        </div>
      </article>

      <ReadingToolbar
        v-if="pageActive && !loading && !errorMessage && article.id"
        ref="readingToolbarRef"
        :immersive-mode="isImmersiveReading"
        :footer-actions-visible="actionBarVisible"
        :footer-restore-visible="!isImmersiveReading && !isAdminPreview"
        footer-restore-label="显示操作栏"
        :default-bottom="actionBarVisible ? 88 : 24"
        :neighbors="article.readingNeighbors"
        :show-immersive="true"
        :show-navigation="true"
        :show-toc="toc.length > 0"
        :toc="toc"
        @font-size-change="handleFontSizeChange"
        @navigate-article="navigateToNeighbor"
        @show-footer-actions="showFooterActionBar"
        @toggle-immersive="toggleImmersiveReading"
      />

      <a-drawer
        v-if="!isAdminPreview"
        v-model:open="commentDrawerVisible"
        placement="bottom"
        height="72vh"
        title="评论"
        class="mobile-reader__drawer"
      >
        <div class="mobile-reader__comment-panel">
          <form
            v-if="authStore.isLoggedIn && commentsEnabled"
            class="mobile-reader__comment-form"
            @submit.prevent="submitComment"
          >
            <a-textarea
              v-model:value.trim="commentContent"
              :rows="4"
              :maxlength="1000"
              show-count
              placeholder="写下你的评论，包含链接的评论会进入审核。"
            />
            <a-button type="primary" html-type="submit" block :loading="submittingComment">
              发表评论
            </a-button>
          </form>
          <div v-else-if="!commentsEnabled" class="mobile-reader__tip">评论功能已关闭，历史评论仍可查看。</div>
          <div v-else class="mobile-reader__tip">登录后可以发表评论。</div>

          <div v-if="commentMessage" class="mobile-reader__tip">{{ commentMessage }}</div>

          <article v-for="comment in comments" :key="comment.id" class="mobile-reader__comment">
            <div>
              <strong>{{ comment.user?.username || '读者' }}</strong>
              <span>{{ formatDate(comment.createdAt) }}</span>
            </div>
            <p>{{ comment.content }}</p>
            <a-button type="link" size="small" @click="reportCurrentComment(comment.id)">举报</a-button>
          </article>

          <a-empty v-if="comments.length === 0" description="还没有评论" />
        </div>
      </a-drawer>

      <footer
        v-if="actionBarVisible"
        class="mobile-reader__actions"
        :class="{ 'mobile-reader__actions--document': article.contentMode === 'document' }"
        aria-label="文章操作"
      >
        <button type="button" aria-label="点赞文章" :aria-pressed="likedByCurrentUser" :class="{ 'is-active is-like': likedByCurrentUser }" @click="toggleLike">
          <LikeOutlined />
          <span>{{ formatMetric(likeCount) }}</span>
        </button>
        <button type="button" aria-label="查看评论" @click="openCommentDrawer">
          <MessageOutlined />
          <span>{{ formatMetric(article.commentCount) }}</span>
        </button>
        <button type="button" :disabled="!article.document?.originalUrl && !article.resources?.length" @click="downloadPrimaryResource">
          <DownloadOutlined />
          <span>下载</span>
        </button>
        <button v-if="article.contentMode !== 'document'" type="button" @click="openTocPanel">
          <UnorderedListOutlined />
          <span>目录</span>
        </button>
        <button type="button" @click="shareArticle">
          <ShareAltOutlined />
          <span>分享</span>
        </button>
        <a-dropdown trigger="click">
          <button type="button" aria-label="更多文章操作">
            <EllipsisOutlined />
            <span>更多</span>
          </button>
          <template #overlay>
            <a-menu @click="handleFooterMoreAction">
              <a-menu-item key="hide-session">本次登录隐藏操作栏</a-menu-item>
              <a-menu-divider v-if="authStore.canAccessPath('/console/feedback')" />
              <a-menu-item v-if="authStore.canAccessPath('/console/feedback')" key="report">文章纠错与举报</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </footer>
      <FeedbackCreateModal
        v-model:open="correctionOpen"
        :article="article"
        :toc="toc"
        :initial-anchor="correctionAnchor"
        :source-path="route.path"
      />
      <ArticleShareCreateModal v-model:open="shareModalVisible" :article="article" />
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  ArrowLeftOutlined,
  DownloadOutlined,
  EllipsisOutlined,
  LikeOutlined,
  MessageOutlined,
  ShareAltOutlined,
  StarOutlined,
  UnorderedListOutlined
} from '@ant-design/icons-vue'
import ArticleContentRenderer from '@/components/ArticleContentRenderer.vue'
import RequestErrorState from '@/components/RequestErrorState.vue'
import ArticleShareCreateModal from '@/components/article-share/ArticleShareCreateModal.vue'
import FeedbackCreateModal from '@/views/console/FeedbackPage/FeedbackCreateModal.vue'
import { revealArticlePassage } from '@/utils/articlePassage'
import ReadingToolbar from '@/components/ReadingToolbar.vue'
import { getAdminArticle } from '@/services/admin'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import {
  createComment,
  favoriteArticle,
  likeArticle,
  listComments,
  reportComment,
  unfavoriteArticle,
  unlikeArticle
} from '@/services/interaction'
import { getPublicArticle } from '@/services/public'
import { extractTOC } from '@/utils/markdown'
import { useArticleReadingProgress } from '@/composables/useArticleReadingProgress'
import { useConsoleTabTitle } from '@/composables/useConsoleTabTitle'
import {
  buildReadingSnapshot,
  captureReadingMetrics,
  resolveReadingScrollTarget,
  restoreReadingPosition
} from '@/utils/readingProgress'
import { shouldShowArticleFooter } from '@/utils/articleFooterVisibility'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const siteStore = useSiteStore()
const { updateConsoleTabTitle } = useConsoleTabTitle()
const readingProgress = useArticleReadingProgress({
  authStore,
  getScrollTarget: () => resolveReadingScrollTarget(
    document.querySelector('.mobile-reader')
  )
})
const FOOTER_ACTIONS_SESSION_KEY = 'article-footer-actions-hidden'
const IMMERSIVE_QUERY_KEY = 'immersive'

const loading = ref(false)
const errorMessage = ref('')
const pageActive = ref(true)
let cachedReadingPosition = null
let loadSequence = 0
const readingToolbarRef = ref(null)
const commentDrawerVisible = ref(false)
const comments = ref([])
const commentContent = ref('')
const commentMessage = ref('')
const submittingComment = ref(false)
const likeCount = ref(0)
const favoriteCount = ref(0)
const fontSize = ref(18)
const likedByCurrentUser = ref(false)
const favoritedByCurrentUser = ref(false)
const footerSessionVisible = ref(sessionStorage.getItem(FOOTER_ACTIONS_SESSION_KEY) !== 'true')
const footerVisibilityOverride = ref(false)
const shareModalVisible = ref(false)
const correctionOpen = ref(false)
const correctionAnchor = ref('')
const isImmersiveReading = ref(route.query[IMMERSIVE_QUERY_KEY] === '1')
const article = ref({
  id: '',
  title: '',
  contentMode: 'markdown',
  contentMarkdown: '',
  document: null,
  resources: [],
  tags: [],
  category: null,
  author: null,
  likeCount: 0,
  favoriteCount: 0,
  commentCount: 0,
  viewCount: 0,
  publishedAt: '',
  createdAt: '',
  source: '',
  sourcePath: '',
  likedByCurrentUser: false,
  favoritedByCurrentUser: false,
  readingNeighbors: { previous: [], next: [], related: [], position: 0, total: 0, displayedCount: 0 }
})

const inConsole = computed(() => route.path.startsWith('/console'))
const inDirectoryConsole = computed(() => route.path.startsWith('/console/article-directory'))
const isAdminPreview = computed(() => route.meta.adminArticlePreview === true)
const backLabel = computed(() => (isAdminPreview.value ? '返回文章管理' : (inConsole.value ? '返回知识库文章列表' : '返回首页')))
const commentsEnabled = computed(() => siteStore.profile.commentEnabled !== false)
const canCreateArticleShare = computed(() => inConsole.value && authStore.isAdmin && (authStore.canAccessPath('/console/manage/article-shares') || authStore.canAccessPath('/console/manage/articles')))
const actionBarVisible = computed(() => shouldShowArticleFooter({
  isAdminPreview: isAdminPreview.value,
  isImmersiveReading: isImmersiveReading.value,
  isSessionHidden: !footerSessionVisible.value,
  forceVisible: footerVisibilityOverride.value,
  isLoggedIn: authStore.isLoggedIn,
  preferenceEnabled: authStore.user?.articleAuthorCardEnabled === true
}))
const toc = computed(() => extractTOC(article.value.contentMarkdown).filter((item) => item.level >= 1 && item.level <= 4))
const categoryPath = computed(() => {
  const slug = article.value.category?.slug
  if (!slug) return inDirectoryConsole.value ? '/console/article-directory' : (inConsole.value ? '/console/articles' : '/articles')
  if (inDirectoryConsole.value) return `/console/article-directory/categories/${slug}`
  return inConsole.value ? `/console/categories/${slug}` : `/categories/${slug}`
})
const legacyAssetBase = computed(() => {
  if (article.value.source !== 'legacy-notes' || !article.value.sourcePath) return ''
  const directory = article.value.sourcePath.split('/').slice(0, -1).map(encodeURIComponent).join('/')
  return directory ? `/legacy-notes/${directory}` : '/legacy-notes'
})

function tagPath(slug) {
  if (inDirectoryConsole.value) return `/console/article-directory/tags/${slug}`
  return inConsole.value ? `/console/tags/${slug}` : `/tags/${slug}`
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('zh-CN') : ''
}

function formatMetric(value = 0) {
  const count = Number(value) || 0
  if (count >= 10000) return `${(count / 10000).toFixed(1)}w`
  return `${count}`
}

function syncImmersiveBodyClass() {
  document.body.classList.toggle('reader-immersive-active', isImmersiveReading.value)
}

function toggleImmersiveReading() {
  const scrollTarget = resolveReadingScrollTarget(document.querySelector('.mobile-reader'))
  const readingPosition = scrollTarget
    ? buildReadingSnapshot(captureReadingMetrics(scrollTarget))
    : null
  isImmersiveReading.value = !isImmersiveReading.value
  const nextQuery = { ...route.query }
  if (isImmersiveReading.value) {
    nextQuery[IMMERSIVE_QUERY_KEY] = '1'
  } else {
    delete nextQuery[IMMERSIVE_QUERY_KEY]
  }
  router.replace({ query: nextQuery })
  nextTick(() => {
    if (!readingPosition) return
    const target = resolveReadingScrollTarget(document.querySelector('.mobile-reader'))
    if (!target) return
    restoreReadingPosition(target, {
      ...readingPosition,
      articleUpdatedAt: article.value.updatedAt,
      currentArticleUpdatedAt: article.value.updatedAt
    })
  })
}

function handleFontSizeChange(nextSize) {
  fontSize.value = nextSize
}

function showFooterActionBar() {
  footerSessionVisible.value = true
  footerVisibilityOverride.value = true
  sessionStorage.removeItem(FOOTER_ACTIONS_SESSION_KEY)
}

function hideFooterActionBarForSession() {
  footerSessionVisible.value = false
  footerVisibilityOverride.value = false
  sessionStorage.setItem(FOOTER_ACTIONS_SESSION_KEY, 'true')
}

function handleFooterMoreAction({ key }) {
  if (key === 'hide-session') {
    hideFooterActionBarForSession()
    return
  }

  if (key === 'report') {
    reportArticle()
  }
}

function reportArticle() {
  const target = resolveReadingScrollTarget(document.querySelector('.mobile-reader'))
  correctionAnchor.value = target ? buildReadingSnapshot(captureReadingMetrics(target)).anchorSlug : ''
  correctionOpen.value = true
}

function navigateToNeighbor(slug) {
  if (!slug) return
  const query = { ...route.query }
  delete query.line
  if (isImmersiveReading.value) query[IMMERSIVE_QUERY_KEY] = '1'
  if (inDirectoryConsole.value) {
    router.push({ path: `/console/article-directory/articles/${slug}`, query })
    return
  }
  router.push({ path: inConsole.value ? `/console/articles/${slug}` : `/articles/${slug}`, query })
}

function openTocPanel() {
  readingToolbarRef.value?.openPanel('toc')
}

function cacheCurrentReadingPosition() {
  const scrollTarget = resolveReadingScrollTarget(document.querySelector('.mobile-reader'))
  cachedReadingPosition = scrollTarget
    ? buildReadingSnapshot(captureReadingMetrics(scrollTarget))
    : null
}

function goBack() {
  const fallback = isAdminPreview.value
    ? '/console/manage/articles'
    : (inDirectoryConsole.value ? '/console/article-directory' : (inConsole.value ? '/console/articles' : '/'))
  if (window.history.length > 1) {
    router.back()
    return
  }
  router.push(fallback)
}

async function loadComments() {
  if (isAdminPreview.value || !article.value.id) return
  comments.value = await listComments(article.value.id)
  article.value.commentCount = comments.value.length
}

async function loadArticle() {
  const sequence = ++loadSequence
  readingProgress.stop()
  loading.value = true
  errorMessage.value = ''
  readingToolbarRef.value?.closePanel()
  isImmersiveReading.value = route.query[IMMERSIVE_QUERY_KEY] === '1'

  let result = null
  try {
    result = isAdminPreview.value
      ? await getAdminArticle(route.params.id)
      : await getPublicArticle(route.params.slug)
    if (sequence !== loadSequence || !pageActive.value) return
    article.value = result
    updateConsoleTabTitle(result.title)
    likeCount.value = Number(result.likeCount) || 0
    favoriteCount.value = Number(result.favoriteCount) || 0
    likedByCurrentUser.value = !!result.likedByCurrentUser
    favoritedByCurrentUser.value = !!result.favoritedByCurrentUser
  } catch (error) {
    if (sequence === loadSequence) errorMessage.value = error.message || '文章加载失败'
  } finally {
    if (sequence === loadSequence) loading.value = false
  }

  if (!result || sequence !== loadSequence) return
  await nextTick()
  const scrollTarget = resolveReadingScrollTarget(document.querySelector('.mobile-reader'))
  if (scrollTarget === window) {
    window.scrollTo({ top: 0, behavior: 'auto' })
  } else {
    scrollTarget?.scrollTo({ top: 0, behavior: 'auto' })
  }
  if (!isAdminPreview.value && commentDrawerVisible.value) {
    await loadComments()
  }
  if (!isAdminPreview.value && pageActive.value && sequence === loadSequence) {
    const atPassage = revealArticlePassage(document.querySelector('.mobile-reader'), route)
    await readingProgress.start(result, { autoResume: route.query.resume === '1', skipResume: atPassage })
  }
}

async function toggleLike() {
  if (!authStore.isLoggedIn) {
    message.info('请先登录后再点赞')
    return
  }

  const result = likedByCurrentUser.value
    ? await unlikeArticle(article.value.id)
    : await likeArticle(article.value.id)

  likeCount.value = Number(result.likeCount) || 0
  favoriteCount.value = Number(result.favoriteCount) || favoriteCount.value
  likedByCurrentUser.value = !!result.likedByCurrentUser
  favoritedByCurrentUser.value = !!result.favoritedByCurrentUser
}

async function toggleFavorite() {
  if (!authStore.isLoggedIn) {
    message.info('请先登录后再收藏')
    return
  }

  const result = favoritedByCurrentUser.value
    ? await unfavoriteArticle(article.value.id)
    : await favoriteArticle(article.value.id)

  likeCount.value = Number(result.likeCount) || likeCount.value
  favoriteCount.value = Number(result.favoriteCount) || 0
  likedByCurrentUser.value = !!result.likedByCurrentUser
  favoritedByCurrentUser.value = !!result.favoritedByCurrentUser
}

function downloadPrimaryResource() {
  const url = article.value.document?.originalUrl || article.value.resources?.[0]?.url
  if (!url) {
    message.info('当前文章没有可下载资源')
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

async function openCommentDrawer() {
  commentDrawerVisible.value = true
  await loadComments()
}

async function submitComment() {
  if (!commentContent.value) return
  if (!commentsEnabled.value) {
    commentMessage.value = '评论功能已关闭'
    return
  }

  submittingComment.value = true
  commentMessage.value = ''

  try {
    const comment = await createComment({
      articleId: article.value.id,
      content: commentContent.value
    })
    commentContent.value = ''
    commentMessage.value = comment.status === 'pending' ? '评论已提交审核' : '评论已发布'
    await loadComments()
  } catch (error) {
    commentMessage.value = error.message || '评论提交失败'
  } finally {
    submittingComment.value = false
  }
}

async function reportCurrentComment(id) {
  await reportComment(id)
  commentMessage.value = '举报已提交，评论将进入审核'
  await loadComments()
}

async function shareArticle() {
  if (canCreateArticleShare.value && !isAdminPreview.value) {
    shareModalVisible.value = true
    return
  }
  const payload = {
    title: article.value.title,
    text: article.value.title,
    url: inConsole.value ? new URL(`/articles/${article.value.slug}`, window.location.origin).toString() : window.location.href
  }

  try {
    if (navigator.share) {
      await navigator.share(payload)
      return
    }
    await navigator.clipboard.writeText(payload.url)
    message.success('文章链接已复制')
  } catch {
    message.info('已取消分享')
  }
}

onMounted(() => {
  siteStore.loadProfile().catch(() => {})
  syncImmersiveBodyClass()
  loadArticle()
})

onUnmounted(() => {
  document.body.classList.remove('reader-immersive-active')
})

// 移动端文章页同样可能被控制台 keep-alive 暂停，停用时强制保存当前阅读进度。
onDeactivated(() => {
  pageActive.value = false
  void readingProgress.persist(true)
  document.body.classList.remove('reader-immersive-active')
})

onActivated(() => {
  pageActive.value = true
  syncImmersiveBodyClass()
  nextTick(() => {
    const scrollTarget = resolveReadingScrollTarget(document.querySelector('.mobile-reader'))
    if (article.value.slug === route.params.slug && revealArticlePassage(document.querySelector('.mobile-reader'), route)) return
    if (!scrollTarget || !cachedReadingPosition) return
    restoreReadingPosition(scrollTarget, {
      ...cachedReadingPosition,
      articleUpdatedAt: article.value.updatedAt,
      currentArticleUpdatedAt: article.value.updatedAt
    })
  })
})

watch(isImmersiveReading, syncImmersiveBodyClass)

watch(
  [
    () => route.params.slug,
    () => route.params.id,
    () => route.query.resume,
    () => route.query.restart,
    () => route.query.line,
    () => route.hash
  ],
  () => {
    if (pageActive.value) loadArticle()
  }
)

// keep-alive 实例离开当前路由后仍会收到全局 route 变化，冻结旧实例避免其误加载新文章。
onBeforeRouteLeave(() => {
  cacheCurrentReadingPosition()
  pageActive.value = false
})

onBeforeRouteUpdate((to, from) => {
  const switchingCachedArticle = inConsole.value && authStore.user?.consoleTabsEnabled && (
    to.params.slug !== from.params.slug || to.params.id !== from.params.id
  )
  if (switchingCachedArticle) {
    cacheCurrentReadingPosition()
    pageActive.value = false
  }
})
</script>

<style scoped>
.mobile-reader {
  min-height: 100vh;
  /* hidden 会把阅读器变为没有纵向滚动的容器，导致顶部返回和收藏按钮随正文滚走。 */
  overflow-x: clip;
  color: var(--text-primary);
  background: var(--bg-primary);
}

.mobile-reader--immersive {
  min-height: 100vh;
}

.mobile-reader__state {
  padding: 28px 16px;
  color: var(--text-secondary);
}

.mobile-reader__state--error {
  color: var(--danger-color);
}

.mobile-reader__topbar {
  position: sticky;
  top: 0;
  z-index: 35;
  height: 56px;
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border-bottom: 1px solid var(--border-color);
  background: color-mix(in srgb, var(--bg-elevated) 96%, transparent);
  backdrop-filter: blur(12px);
}

.mobile-reader__topbar strong {
  overflow: hidden;
  color: var(--text-primary);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-reader__icon-btn {
  width: 44px;
  height: 44px;
  border-radius: 8px;
}

.mobile-reader__icon-btn.is-active {
  color: #b7791f;
}

.mobile-reader__article {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 18px max(16px, env(safe-area-inset-left)) calc(92px + env(safe-area-inset-bottom));
}

.mobile-reader--footer-hidden .mobile-reader__article {
  padding-bottom: calc(32px + env(safe-area-inset-bottom));
}

.mobile-reader__kicker {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-bottom: 14px;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.55;
}

.mobile-reader__kicker a {
  min-height: 28px;
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  border-radius: 999px;
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 9%, transparent);
}

.mobile-reader__article h1 {
  margin: 0 0 14px;
  color: var(--text-primary);
  font-size: 30px;
  line-height: 1.22;
  letter-spacing: 0;
  overflow-wrap: anywhere;
}

.mobile-reader__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.mobile-reader__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.mobile-reader__chips a {
  min-height: 32px;
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--primary-color) 18%, var(--border-color));
  border-radius: 999px;
  color: var(--primary-color);
  background: var(--bg-elevated);
}

.mobile-reader__resources {
  display: grid;
  gap: 8px;
  margin-top: 18px;
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-elevated);
}

.mobile-reader__resources strong {
  font-size: 13px;
}

.mobile-reader__resources a {
  min-height: 32px;
  color: var(--primary-color);
  overflow-wrap: anywhere;
}

.mobile-reader__content {
  margin-top: 24px;
  font-size: 18px;
  line-height: 1.9;
}

.mobile-reader__content :deep(.markdown-body) {
  overflow-wrap: anywhere;
  word-break: break-word;
}

.mobile-reader__content :deep(.markdown-body p) {
  margin-bottom: 20px;
}

.mobile-reader__content :deep(.markdown-body h1) {
  font-size: 1.7em;
}

.mobile-reader__content :deep(.markdown-body h2) {
  font-size: 1.38em;
}

.mobile-reader__content :deep(.markdown-body h3) {
  font-size: 1.18em;
}

.mobile-reader__content :deep(.markdown-body img),
.mobile-reader__content :deep(.markdown-body video),
.mobile-reader__content :deep(.markdown-body iframe) {
  max-width: 100%;
  height: auto;
}

.mobile-reader__content :deep(.markdown-body iframe) {
  width: 100%;
  aspect-ratio: 16 / 9;
}

.mobile-reader__content :deep(.code-block) {
  margin-right: -2px;
  margin-left: -2px;
}

.mobile-reader__content :deep(.code-block__content) {
  font-size: 0.82em;
}

.mobile-reader__content :deep(.code-block__viewport) {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.mobile-reader__content :deep(table) {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.mobile-reader__actions {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 40;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 2px;
  padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--border-color);
  background: color-mix(in srgb, var(--bg-elevated) 96%, transparent);
  box-shadow: 0 -8px 24px rgba(15, 23, 42, 0.1);
  backdrop-filter: blur(12px);
}

.mobile-reader__actions--document {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.mobile-reader__actions button {
  min-width: 0;
  min-height: 50px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 0;
  border-radius: 8px;
  color: var(--text-secondary);
  background: transparent;
  font-size: 12px;
}

.mobile-reader__actions > .ant-dropdown {
  min-width: 0;
}

.mobile-reader__actions > .ant-dropdown > button {
  width: 100%;
}

.mobile-reader__actions button:disabled {
  opacity: 0.42;
}

.mobile-reader__actions button.is-active,
.mobile-reader__actions button:hover {
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 8%, transparent);
}

.mobile-reader__actions button.is-like {
  color: #f5222d;
}

.mobile-reader__drawer :deep(.ant-drawer-content) {
  border-radius: 12px 12px 0 0;
  background: var(--bg-elevated);
}

.mobile-reader__drawer :deep(.ant-drawer-body) {
  overflow-x: hidden;
  padding: 14px;
}

.mobile-reader__comment-panel {
  display: grid;
  gap: 14px;
}

.mobile-reader__comment-form {
  display: grid;
  gap: 10px;
}

.mobile-reader__tip {
  color: var(--text-secondary);
  line-height: 1.7;
}

.mobile-reader__comment {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-secondary);
}

.mobile-reader__comment div {
  display: grid;
  gap: 2px;
}

.mobile-reader__comment strong {
  color: var(--text-primary);
}

.mobile-reader__comment span {
  color: var(--text-muted);
  font-size: 12px;
}

.mobile-reader__comment p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.8;
  overflow-wrap: anywhere;
}

:global(.public-main:has(.mobile-reader)),
:global(.enterprise-content:has(.mobile-reader)) {
  padding: 0 !important;
}

:global(.enterprise-content-inner:has(.mobile-reader)) {
  min-height: auto !important;
}

:global(body.reader-immersive-active .public-header),
:global(body.reader-immersive-active .enterprise-topnav),
:global(body.reader-immersive-active .enterprise-sider),
:global(body.reader-immersive-active .console-tabs-bar) {
  display: none !important;
}

:global(body.reader-immersive-active .enterprise-console-body),
:global(body.reader-immersive-active .enterprise-main-layout),
:global(body.reader-immersive-active .enterprise-content) {
  min-height: 100vh !important;
  height: 100vh !important;
}

:global(body.reader-immersive-active .enterprise-content) {
  padding: 0 !important;
}

@media (orientation: landscape) and (max-height: 520px) {
  .mobile-reader__actions button {
    min-height: 44px;
    flex-direction: row;
  }
}
</style>
