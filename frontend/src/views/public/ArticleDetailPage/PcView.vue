<template>
  <section
    :class="[
      'doc-reader',
      {
        'doc-reader--console': inConsole,
        'doc-reader--document': article.contentMode === 'document',
        'doc-reader--immersive': isImmersiveReading,
        'doc-reader--footer-hidden': !actionBarVisible
      }
    ]"
  >
    <div v-if="loading" class="doc-reader__scroll doc-reader__scroll--skeleton" aria-busy="true">
      <div class="doc-reader__layout">
        <article class="doc-reader__article doc-reader__skeleton">
          <header class="doc-reader__header doc-reader__skeleton-header">
            <div class="skeleton-line skeleton-line--kicker"></div>
            <div class="skeleton-line skeleton-line--title"></div>
            <div class="skeleton-line skeleton-line--title-short"></div>
            <div class="skeleton-meta">
              <span v-for="item in 4" :key="item" class="skeleton-pill"></span>
            </div>
            <div class="skeleton-tags">
              <span class="skeleton-tag"></span>
              <span class="skeleton-tag skeleton-tag--wide"></span>
              <span class="skeleton-tag"></span>
            </div>
          </header>

          <div class="doc-reader__skeleton-body">
            <div class="skeleton-paragraph">
              <span class="skeleton-line"></span>
              <span class="skeleton-line"></span>
              <span class="skeleton-line skeleton-line--body-short"></span>
            </div>
            <div class="skeleton-heading"></div>
            <div class="skeleton-paragraph">
              <span class="skeleton-line"></span>
              <span class="skeleton-line skeleton-line--body-mid"></span>
              <span class="skeleton-line"></span>
              <span class="skeleton-line skeleton-line--body-short"></span>
            </div>
            <div class="skeleton-code">
              <span></span>
              <span></span>
              <span></span>
              <span></span>
            </div>
            <div class="skeleton-paragraph">
              <span class="skeleton-line"></span>
              <span class="skeleton-line skeleton-line--body-mid"></span>
              <span class="skeleton-line skeleton-line--body-short"></span>
            </div>
          </div>
        </article>
      </div>
    </div>
    <div v-else-if="errorMessage" class="doc-reader__state doc-reader__state--error">
      <RequestErrorState :message="errorMessage" :loading="loading" @retry="loadArticle" />
    </div>

    <template v-else>
      <div
        ref="readerScrollRef"
        class="doc-reader__scroll"
        data-reading-scroll-container="true"
      >
        <div class="doc-reader__layout">
          <article class="doc-reader__article">
            <header class="doc-reader__header">
              <div class="doc-reader__kicker">
                <router-link v-if="article.category?.slug" class="doc-reader__category" :to="categoryPath">
                  {{ article.category.name }}
                </router-link>
                <span>{{ formatDate(article.publishedAt || article.createdAt) }} 发布</span>
              </div>

              <h1>{{ article.title }}</h1>

              <div class="doc-reader__meta">
                <span>{{ formatMetric(article.viewCount) }} 阅读</span>
                <span>{{ formatMetric(likeCount) }} 点赞</span>
                <span>{{ formatMetric(favoriteCount) }} 收藏</span>
                <span>作者：{{ article.author?.username || '知识库作者' }}</span>
              </div>

              <div v-if="article.tags?.length" class="doc-reader__info-row">
                <span class="doc-reader__label">标签</span>
                <div class="doc-reader__tags">
                  <router-link
                    v-for="tag in article.tags"
                    :key="tag.id || tag.slug || tag"
                    class="doc-reader__tag"
                    :to="tagPath(tag.slug)"
                  >
                    #{{ tag.name }}
                  </router-link>
                </div>
              </div>

              <div v-if="article.resources?.length" class="doc-reader__info-row">
                <span class="doc-reader__label">关联资源</span>
                <div class="doc-reader__resources">
                  <a
                    v-for="resource in article.resources"
                    :key="`${resource.url}-${resource.name}`"
                    class="doc-reader__resource"
                    :href="resource.url"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {{ resource.name }}
                  </a>
                </div>
              </div>
            </header>

            <div class="doc-reader__content" :style="{ fontSize: `${fontSize}px` }">
              <ArticleContentRenderer
                :article="article"
                :asset-base="legacyAssetBase"
                :code-wrap="isImmersiveReading"
                :expand-code-blocks="isImmersiveReading"
              />
            </div>
          </article>
        </div>
      </div>

      <aside
        v-if="toc.length"
        class="doc-reader__toc-widget"
        :class="{ 'is-open': isTocOpen }"
      >
        <button
          class="doc-reader__toc-trigger"
          type="button"
          :title="isTocOpen ? '收起目录' : '展开目录'"
          :aria-label="isTocOpen ? '收起文章目录' : '展开文章目录'"
          :aria-expanded="String(isTocOpen)"
          @click="isTocOpen = !isTocOpen"
        >
          <ListTree v-if="!isTocOpen" :size="18" />
          <X v-else :size="18" />
        </button>

        <Transition name="toc-panel">
          <div v-if="isTocOpen" class="doc-reader__toc-panel">
            <TableOfContents :toc="toc" @navigate="isTocOpen = false" />
          </div>
        </Transition>
      </aside>

      <footer v-if="actionBarVisible" class="doc-reader__footer">
        <div v-if="authorCardVisible" class="doc-reader__author">
          <div class="doc-reader__author-avatar">
            <img :src="getUserAvatar(article.author)" :alt="article.author?.username || '作者头像'">
          </div>
          <div class="doc-reader__author-meta">
            <strong>{{ article.author?.username || '知识库作者' }}</strong>
            <span>创作者</span>
          </div>
        </div>

        <div class="doc-reader__actions">
          <a-button
            type="text"
            :class="['doc-reader__action', { 'is-active is-like': likedByCurrentUser }]"
            :disabled="!authStore.isLoggedIn"
            @click="toggleLike"
          >
            <template #icon><LikeOutlined /></template>
            <span>{{ formatMetric(likeCount) }}</span>
          </a-button>

          <a-button
            type="text"
            class="doc-reader__action"
            :disabled="!article.document?.originalUrl && !article.resources?.length"
            @click="downloadPrimaryResource"
          >
            <template #icon><DownloadOutlined /></template>
            <span>下载</span>
          </a-button>

          <a-button
            type="text"
            :class="['doc-reader__action', { 'is-active is-favorite': favoritedByCurrentUser }]"
            :disabled="!authStore.isLoggedIn"
            @click="toggleFavorite"
          >
            <template #icon><StarOutlined /></template>
            <span>{{ formatMetric(favoriteCount) }}</span>
          </a-button>

          <a-button type="text" class="doc-reader__action" @click="openCommentDrawer">
            <template #icon><MessageOutlined /></template>
            <span>{{ formatMetric(article.commentCount) }}</span>
          </a-button>

          <a-button type="text" class="doc-reader__action" @click="shareArticle">
            <template #icon><ShareAltOutlined /></template>
            <span>分享</span>
          </a-button>

          <a-dropdown trigger="click">
            <a-button type="text" class="doc-reader__action doc-reader__action--more">
              <template #icon><EllipsisOutlined /></template>
            </a-button>
            <template #overlay>
              <a-menu @click="handleFooterMoreAction">
                <a-menu-item key="hide-session">本次登录隐藏底栏</a-menu-item>
                <a-menu-divider v-if="authStore.canAccessPath('/console/feedback')" />
                <a-menu-item v-if="authStore.canAccessPath('/console/feedback')" key="report">文章纠错与举报</a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
        </div>
      </footer>

      <FeedbackCreateModal
        v-model:open="correctionOpen"
        :article="article"
        :toc="toc"
        :initial-anchor="correctionAnchor"
        :source-path="route.path"
      />
      <ArticleShareCreateModal v-model:open="shareModalVisible" :article="article" />

      <ReadingToolbar
        v-if="pageActive && !loading && !errorMessage && article.id && article.contentMode !== 'document'"
        :immersive-mode="isImmersiveReading"
        :footer-actions-visible="actionBarVisible"
        :footer-restore-visible="!isImmersiveReading && !isAdminPreview"
        :default-bottom="actionBarVisible ? 88 : 24"
        :neighbors="article.readingNeighbors"
        @font-size-change="handleFontSizeChange"
        @show-footer-actions="showFooterActionBar"
        @toggle-immersive="toggleImmersiveReading"
        @navigate-article="navigateToNeighbor"
      />

      <a-drawer
        v-model:open="commentDrawerVisible"
        placement="right"
        width="420"
        class="doc-reader__drawer"
        title="评论"
      >
        <div class="doc-reader__comment-panel">
          <div class="doc-reader__comment-head">
            <strong>{{ article.title }}</strong>
            <span>{{ comments.length }} 条评论</span>
          </div>

          <form v-if="authStore.isLoggedIn && commentsEnabled" class="doc-reader__comment-form" @submit.prevent="submitComment">
            <a-textarea
              v-model:value.trim="commentContent"
              :rows="5"
              :maxlength="1000"
              show-count
              placeholder="写下你的评论，包含链接的评论会进入审核。"
            />
            <a-button type="primary" html-type="submit" :loading="submittingComment">
              发表评论
            </a-button>
          </form>
          <div v-else-if="!commentsEnabled" class="doc-reader__comment-tip">评论功能已关闭，历史评论仍可查看。</div>
          <div v-else class="doc-reader__comment-tip">登录后可以发表评论。</div>

          <div v-if="commentMessage" class="doc-reader__comment-message">{{ commentMessage }}</div>

          <div class="doc-reader__comment-list">
            <article v-for="comment in comments" :key="comment.id" class="doc-reader__comment-item">
              <div class="doc-reader__comment-item-head">
                <div class="doc-reader__comment-user">
                  <a-avatar :size="36" :src="getUserAvatar(comment.user)">
                    {{ (comment.user?.username || '读者').slice(0, 1).toUpperCase() }}
                  </a-avatar>
                  <div>
                    <strong>{{ comment.user?.username || '读者' }}</strong>
                    <span>{{ formatDate(comment.createdAt) }}</span>
                  </div>
                </div>
                <a-button type="link" size="small" @click="reportCurrentComment(comment.id)">举报</a-button>
              </div>
              <p>{{ comment.content }}</p>
            </article>

            <div v-if="comments.length === 0" class="doc-reader__comment-empty">还没有评论。</div>
          </div>
        </div>
      </a-drawer>
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  DownloadOutlined,
  EllipsisOutlined,
  LikeOutlined,
  MessageOutlined,
  ShareAltOutlined,
  StarOutlined
} from '@ant-design/icons-vue'
import { ListTree, X } from '@lucide/vue'
import ArticleContentRenderer from '@/components/ArticleContentRenderer.vue'
import RequestErrorState from '@/components/RequestErrorState.vue'
import ArticleShareCreateModal from '@/components/article-share/ArticleShareCreateModal.vue'
import FeedbackCreateModal from '@/views/console/FeedbackPage/FeedbackCreateModal.vue'
import { revealArticlePassage } from '@/utils/articlePassage'
import ReadingToolbar from '@/components/ReadingToolbar.vue'
import TableOfContents from '@/components/TableOfContents.vue'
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
import { buildReadingSnapshot, captureReadingMetrics, restoreReadingPosition } from '@/utils/readingProgress'
import { shouldShowArticleFooter } from '@/utils/articleFooterVisibility'
import { useArticleReadingProgress } from '@/composables/useArticleReadingProgress'
import { useConsoleTabTitle } from '@/composables/useConsoleTabTitle'
import { getUserAvatar } from '@/utils/avatar'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const siteStore = useSiteStore()
const { updateConsoleTabTitle } = useConsoleTabTitle()
const readerScrollRef = ref(null)
const readingProgress = useArticleReadingProgress({
  authStore,
  getScrollTarget: () => readerScrollRef.value
})
const FOOTER_ACTIONS_SESSION_KEY = 'article-footer-actions-hidden'
const IMMERSIVE_QUERY_KEY = 'immersive'

const loading = ref(false)
const errorMessage = ref('')
const commentDrawerVisible = ref(false)
const comments = ref([])
const commentContent = ref('')
const commentMessage = ref('')
const submittingComment = ref(false)
const likeCount = ref(0)
const favoriteCount = ref(0)
const likedByCurrentUser = ref(false)
const favoritedByCurrentUser = ref(false)
const fontSize = ref(17)
const isImmersiveReading = ref(false)
const preserveImmersiveOnNextLoad = ref(false)
const isTocOpen = ref(false)
const footerSessionVisible = ref(sessionStorage.getItem(FOOTER_ACTIONS_SESSION_KEY) !== 'true')
const footerVisibilityOverride = ref(false)
const shareModalVisible = ref(false)
const correctionOpen = ref(false)
const correctionAnchor = ref('')
const pageActive = ref(true)
let cachedReadingPosition = null
let loadSequence = 0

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
const commentsEnabled = computed(() => siteStore.profile.commentEnabled !== false)
const authorCardVisible = computed(() => authStore.user?.articleAuthorCardEnabled === true)
const canCreateArticleShare = computed(() => inConsole.value && authStore.isAdmin && (authStore.canAccessPath('/console/manage/article-shares') || authStore.canAccessPath('/console/manage/articles')))
const toc = computed(() => extractTOC(article.value.contentMarkdown).filter((item) => item.level >= 1 && item.level <= 4))
const actionBarVisible = computed(() => shouldShowArticleFooter({
  isAdminPreview: isAdminPreview.value,
  isImmersiveReading: isImmersiveReading.value,
  isSessionHidden: !footerSessionVisible.value,
  forceVisible: footerVisibilityOverride.value,
  isLoggedIn: authStore.isLoggedIn,
  preferenceEnabled: authorCardVisible.value
}))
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
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}w`
  }
  return `${count}`
}

function syncImmersiveBodyClass() {
  document.body.classList.toggle('reader-immersive-active', isImmersiveReading.value)
}

function cacheCurrentReadingPosition() {
  cachedReadingPosition = readerScrollRef.value
    ? buildReadingSnapshot(captureReadingMetrics(readerScrollRef.value))
    : null
}

function handleFontSizeChange(nextSize) {
  fontSize.value = nextSize
}

function toggleImmersiveReading() {
  const readingPosition = readerScrollRef.value
    ? buildReadingSnapshot(captureReadingMetrics(readerScrollRef.value))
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
    if (!readerScrollRef.value || !readingPosition) return
    restoreReadingPosition(readerScrollRef.value, {
      ...readingPosition,
      articleUpdatedAt: article.value.updatedAt,
      currentArticleUpdatedAt: article.value.updatedAt
    })
  })
}

function hideFooterActionBarForSession() {
  footerSessionVisible.value = false
  footerVisibilityOverride.value = false
  sessionStorage.setItem(FOOTER_ACTIONS_SESSION_KEY, 'true')
}

function showFooterActionBar() {
  footerSessionVisible.value = true
  footerVisibilityOverride.value = true
  sessionStorage.removeItem(FOOTER_ACTIONS_SESSION_KEY)
}

function navigateToNeighbor(slug) {
  if (!slug) return
  preserveImmersiveOnNextLoad.value = isImmersiveReading.value
  const query = { ...route.query }
  delete query.line
  if (isImmersiveReading.value) query[IMMERSIVE_QUERY_KEY] = '1'
  if (inDirectoryConsole.value) {
    router.push({ path: `/console/article-directory/articles/${slug}`, query })
    return
  }
  router.push({
    path: inConsole.value ? `/console/articles/${slug}` : `/articles/${slug}`,
    query
  })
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
  const preserveImmersive = preserveImmersiveOnNextLoad.value || route.query[IMMERSIVE_QUERY_KEY] === '1'
  preserveImmersiveOnNextLoad.value = false
  isImmersiveReading.value = preserveImmersive
  isTocOpen.value = false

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
  readerScrollRef.value?.scrollTo({ top: 0, behavior: 'auto' })
  if (!isAdminPreview.value && commentDrawerVisible.value) {
    await loadComments()
  }
  if (!isAdminPreview.value && pageActive.value && sequence === loadSequence) {
    const atPassage = revealArticlePassage(readerScrollRef.value, route)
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
    commentMessage.value = comment.status === 'pending'
      ? '评论已提交审核'
      : '评论已发布'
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

function reportArticle() {
  const target = readerScrollRef.value
  correctionAnchor.value = target ? buildReadingSnapshot(captureReadingMetrics(target)).anchorSlug : ''
  correctionOpen.value = true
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
  loadArticle()
})

onUnmounted(() => {
  document.body.classList.remove('reader-immersive-active')
})

// 标签页缓存停用前先落盘，避免组件被 keep-alive 淘汰或浏览器进入后台时丢失最后位置。
onDeactivated(() => {
  pageActive.value = false
  void readingProgress.persist(true)
  document.body.classList.remove('reader-immersive-active')
})

onActivated(() => {
  pageActive.value = true
  syncImmersiveBodyClass()
  nextTick(() => {
    if (article.value.slug === route.params.slug && revealArticlePassage(readerScrollRef.value, route)) return
    if (!readerScrollRef.value || !cachedReadingPosition) return
    restoreReadingPosition(readerScrollRef.value, {
      ...cachedReadingPosition,
      articleUpdatedAt: article.value.updatedAt,
      currentArticleUpdatedAt: article.value.updatedAt
    })
  })
})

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
watch(isImmersiveReading, syncImmersiveBodyClass)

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
.doc-reader {
  min-height: 100vh;
  background: var(--bg-primary);
}

.doc-reader--console {
  min-height: 100%;
}

.doc-reader__state {
  max-width: 920px;
  margin: 0 auto;
  padding: 28px 20px;
  color: var(--text-secondary);
}

.doc-reader__state--error {
  color: var(--danger-color);
}

.doc-reader__scroll {
  height: calc(100vh - 72px);
  overflow-y: auto;
  overflow-x: hidden;
  padding: 24px 20px 92px;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--primary-color) 38%, var(--border-color)) transparent;
}

.doc-reader__scroll--skeleton {
  animation: skeleton-fade-in 0.18s ease both;
}

.doc-reader--console .doc-reader__scroll {
  height: var(--console-content-viewport-height);
}

.doc-reader__scroll::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

.doc-reader__scroll::-webkit-scrollbar-track {
  background: transparent;
}

.doc-reader__scroll::-webkit-scrollbar-thumb {
  border: 3px solid transparent;
  border-radius: 999px;
  background-clip: content-box;
  background-color: color-mix(in srgb, var(--primary-color) 40%, var(--border-color));
}

.doc-reader__scroll::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--primary-color) 62%, var(--border-color));
}

.doc-reader--footer-hidden .doc-reader__scroll {
  padding-bottom: 48px;
}

.doc-reader__layout {
  display: block;
  width: min(100%, 1120px);
  margin: 0 auto;
  padding: 0 16px;
}

.doc-reader__article {
  width: 100%;
  max-width: min(100%, 92ch);
  min-width: 0;
  margin: 0 auto;
}

.doc-reader--document .doc-reader__article {
  max-width: min(100%, 1100px);
}

.doc-reader__header {
  margin-bottom: 28px;
  padding-bottom: 22px;
  border-bottom: 1px solid color-mix(in srgb, var(--primary-color) 14%, transparent);
}

.doc-reader__kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
}

.doc-reader__category {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 9%, transparent);
}

.doc-reader__header h1 {
  margin: 0 0 16px;
  color: var(--text-primary);
  font-size: 34px;
  line-height: 1.18;
  font-weight: 750;
  letter-spacing: 0;
  overflow-wrap: anywhere;
}

.doc-reader__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  margin-bottom: 16px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.doc-reader__info-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 8px;
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.7;
}

.doc-reader__label {
  color: var(--text-primary);
  font-weight: 700;
  white-space: nowrap;
}

.doc-reader__tags,
.doc-reader__resources {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  min-width: 0;
}

.doc-reader__tag,
.doc-reader__resource {
  color: var(--primary-color);
  line-height: 1.7;
}

.doc-reader__content {
  padding-bottom: 40px;
  transition: font-size 0.2s ease;
}

.doc-reader__content :deep(.markdown-body) {
  color: var(--text-primary);
}

.doc-reader__skeleton {
  pointer-events: none;
}

.doc-reader__skeleton-header {
  display: grid;
  gap: 14px;
}

.doc-reader__skeleton-body {
  display: grid;
  gap: 26px;
  padding-bottom: 40px;
}

.skeleton-paragraph {
  display: grid;
  gap: 12px;
}

.skeleton-line,
.skeleton-pill,
.skeleton-tag,
.skeleton-heading,
.skeleton-code span {
  display: block;
  overflow: hidden;
  border-radius: 6px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--text-muted) 12%, var(--bg-elevated)) 0%,
    color-mix(in srgb, var(--primary-color) 10%, var(--bg-elevated)) 44%,
    color-mix(in srgb, var(--text-muted) 12%, var(--bg-elevated)) 88%
  );
  background-size: 220% 100%;
  animation: skeleton-shimmer 1.35s ease-in-out infinite;
}

.skeleton-line {
  width: 100%;
  height: 15px;
}

.skeleton-line--kicker {
  width: 220px;
  height: 14px;
  border-radius: 999px;
}

.skeleton-line--title {
  width: min(100%, 760px);
  height: 40px;
  margin-top: 6px;
}

.skeleton-line--title-short {
  width: min(68%, 520px);
  height: 40px;
}

.skeleton-line--body-mid {
  width: 84%;
}

.skeleton-line--body-short {
  width: 62%;
}

.skeleton-meta,
.skeleton-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
}

.skeleton-pill {
  width: 96px;
  height: 18px;
  border-radius: 999px;
}

.skeleton-tag {
  width: 72px;
  height: 24px;
  border-radius: 999px;
}

.skeleton-tag--wide {
  width: 116px;
}

.skeleton-heading {
  width: min(42%, 280px);
  height: 28px;
}

.skeleton-code {
  display: grid;
  gap: 10px;
  padding: 18px;
  border: 1px solid color-mix(in srgb, var(--primary-color) 10%, var(--border-color));
  border-radius: 8px;
  background: color-mix(in srgb, var(--bg-elevated) 78%, var(--bg-secondary));
}

.skeleton-code span {
  width: 100%;
  height: 13px;
}

.skeleton-code span:nth-child(2) {
  width: 76%;
}

.skeleton-code span:nth-child(3) {
  width: 88%;
}

.skeleton-code span:nth-child(4) {
  width: 54%;
}

@keyframes skeleton-shimmer {
  0% {
    background-position: 120% 0;
  }
  100% {
    background-position: -120% 0;
  }
}

@keyframes skeleton-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.doc-reader__footer {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 40;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  min-height: 62px;
  padding: 0 20px;
  border-top: 1px solid var(--border-color);
  background: color-mix(in srgb, var(--bg-elevated) 96%, transparent);
  box-shadow: 0 -8px 28px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(12px);
}

.doc-reader--console .doc-reader__footer {
  left: var(--console-sider-width, 280px);
}

:global(.enterprise-console-body:has(.enterprise-sider.ant-layout-sider-collapsed) .doc-reader--console .doc-reader__footer) {
  left: var(--console-sider-collapsed-width, 72px);
}

.doc-reader__author {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.doc-reader__author-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  height: 34px;
  width: 34px;
  overflow: hidden;
  border-radius: 50%;
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 10%, var(--bg-elevated));
  font-weight: 700;
}

.doc-reader__author-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.doc-reader__author-meta {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.doc-reader__author-meta strong {
  color: var(--text-primary);
  font-size: 14px;
  line-height: 1.2;
}

.doc-reader__author-meta span {
  color: var(--text-muted);
  font-size: 12px;
}

.doc-reader__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
}

.doc-reader__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 64px;
  height: 34px;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--text-secondary);
}

.doc-reader__action:hover {
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 7%, transparent);
}

.doc-reader__action.is-active.is-like {
  color: #f5222d;
}

.doc-reader__action.is-active.is-favorite {
  color: #b7791f;
}

.doc-reader__action--more {
  min-width: 40px;
  padding: 0 8px;
}

.doc-reader__drawer :deep(.ant-drawer-body) {
  padding: 20px;
}

.doc-reader__comment-panel {
  display: grid;
  gap: 18px;
}

.doc-reader__comment-head {
  display: grid;
  gap: 6px;
}

.doc-reader__comment-head strong {
  color: var(--text-primary);
}

.doc-reader__comment-head span,
.doc-reader__comment-tip,
.doc-reader__comment-message {
  color: var(--text-secondary);
  font-size: 13px;
}

.doc-reader__comment-form {
  display: grid;
  gap: 12px;
}

.doc-reader__comment-list {
  display: grid;
  gap: 12px;
}

.doc-reader__comment-item {
  display: grid;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-secondary);
}

.doc-reader__comment-item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.doc-reader__comment-user {
  display: flex;
  align-items: center;
  gap: 10px;
}

.doc-reader__comment-user strong {
  display: block;
  color: var(--text-primary);
}

.doc-reader__comment-user span {
  color: var(--text-muted);
  font-size: 12px;
}

.doc-reader__comment-item p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.8;
}

.doc-reader__comment-empty {
  padding: 18px 0;
  color: var(--text-muted);
  text-align: center;
}

.doc-reader--immersive .doc-reader__scroll {
  height: 100vh;
  padding-bottom: 48px;
}

.doc-reader--immersive .doc-reader__layout {
  max-width: 1040px;
}

.doc-reader__toc-widget {
  position: fixed;
  top: 112px;
  right: 24px;
  z-index: 38;
  display: flex;
  flex-direction: row-reverse;
  align-items: flex-start;
  gap: 8px;
  pointer-events: none;
}

.doc-reader--console .doc-reader__toc-widget {
  top: calc(var(--console-workspace-top-offset) + 24px);
}

.doc-reader--immersive .doc-reader__toc-widget {
  top: 24px;
}

.doc-reader__toc-trigger {
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  padding: 0;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  color: var(--text-primary);
  background: color-mix(in srgb, var(--bg-elevated) 96%, transparent);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
  backdrop-filter: blur(10px);
  cursor: pointer;
  pointer-events: auto;
  transition: color 0.18s ease, border-color 0.18s ease, background 0.18s ease, transform 0.18s ease;
}

.doc-reader__toc-trigger:hover {
  color: var(--primary-color);
  border-color: color-mix(in srgb, var(--primary-color) 40%, var(--border-color));
  background: color-mix(in srgb, var(--primary-color) 7%, var(--bg-elevated));
  transform: translateY(-1px);
}

.doc-reader__toc-panel {
  width: min(252px, calc(100vw - 84px));
  max-height: min(68vh, 560px);
  pointer-events: auto;
}

.toc-panel-enter-active,
.toc-panel-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.toc-panel-enter-from,
.toc-panel-leave-to {
  opacity: 0;
  transform: translateX(8px) scale(0.98);
}

:global(.public-main:has(.doc-reader)) {
  padding: 0 !important;
}

:global(.enterprise-content:has(.doc-reader)) {
  padding: 0 !important;
}

:global(.enterprise-content-inner:has(.doc-reader)) {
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
  height: 100vh !important;
  min-height: 100vh !important;
}

:global(body.reader-immersive-active .enterprise-content) {
  padding: 0 !important;
}

:global(body.reader-immersive-active .enterprise-content-inner) {
  min-height: 100vh !important;
}

@media (max-width: 1080px) {
  .doc-reader__layout {
    max-width: 920px;
  }
}

@media (max-width: 768px) {
  .doc-reader__scroll {
    height: auto;
    min-height: calc(100vh - 72px);
    overflow: visible;
    padding: 18px 14px 96px;
  }

  .doc-reader--console .doc-reader__scroll {
    height: auto;
    min-height: var(--console-content-viewport-height);
  }

  .doc-reader__layout {
    padding: 0;
  }

  .doc-reader__toc-widget,
  .doc-reader--console .doc-reader__toc-widget {
    top: 84px;
    right: 14px;
  }

  .doc-reader__toc-trigger {
    width: 40px;
    height: 40px;
  }

  .doc-reader__header {
    margin-bottom: 24px;
    padding-bottom: 18px;
  }

  .doc-reader__header h1 {
    font-size: 28px;
  }

  .doc-reader__info-row {
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
  }

  .doc-reader__footer {
    left: 0;
    grid-template-columns: 1fr;
    min-height: 76px;
    padding: 8px 14px;
  }

  .doc-reader__actions {
    justify-content: space-between;
    flex-wrap: nowrap;
    overflow-x: auto;
  }
}
</style>
