<template>
  <div class="mobile-home">
    <section class="mobile-home__intro">
      <a-tag v-if="siteStore.profile.portalDisplay.homeLabel" color="blue">{{ siteStore.profile.portalDisplay.homeLabel }}</a-tag>
      <h1>{{ siteStore.siteTitle }}</h1>
      <p v-if="siteStore.siteDescription">{{ siteStore.siteDescription }}</p>
      <div class="mobile-home__actions">
        <a-button type="primary" size="large" block @click="router.push(workspacePath)">{{ authStore.isLoggedIn ? '进入工作台' : '登录工作台' }}</a-button>
        <a-button v-if="siteStore.profile.portalDisplay.showHomeStats" size="large" block @click="filterVisible = true">内容统计</a-button>
      </div>
    </section>

    <section v-if="loading || errorMessage || home.recentArticles.length" class="mobile-home__section">
      <div class="mobile-home__section-head">
        <div>
          <span>LATEST</span>
          <h2>最近发布</h2>
        </div>
      </div>

      <div class="mobile-home__list">
        <article
          v-for="article in visibleRecentArticles"
          :key="article.id"
          class="mobile-home__card"
          @click="router.push(`/articles/${article.slug}`)"
        >
          <img v-if="article.cover" :src="article.cover" :alt="article.title">
          <div>
            <a-tag>{{ article.category?.name || '未分类' }}</a-tag>
            <h3>{{ article.title }}</h3>
            <p>{{ article.summary || '这篇文章还没有摘要。' }}</p>
            <span>{{ article.readingMinutes }} 分钟阅读</span>
          </div>
        </article>
      </div>

      <a-alert v-if="errorMessage" type="error" :message="errorMessage" show-icon>
        <template #action><a-button size="small" @click="$emit('retry')">重新加载</a-button></template>
      </a-alert>
      <a-spin v-else-if="loading" aria-label="正在加载文章" />

      <a-pagination
        v-if="home.recentArticles.length > pageSize"
        v-model:current="currentPage"
        class="mobile-home__pagination"
        simple
        :page-size="pageSize"
        :total="home.recentArticles.length"
      />
    </section>

    <section v-if="!loading && home.recommendedArticles.length > 0" class="mobile-home__section">
      <div class="mobile-home__section-head">
        <div>
          <span>RECOMMENDED</span>
          <h2>推荐文章</h2>
        </div>
      </div>

      <div class="mobile-home__list">
        <article
          v-for="article in home.recommendedArticles"
          :key="article.id"
          class="mobile-home__card mobile-home__card--compact"
          @click="router.push(`/articles/${article.slug}`)"
        >
          <img v-if="article.cover" :src="article.cover" :alt="article.title">
          <div>
            <a-tag color="gold">推荐</a-tag>
            <h3>{{ article.title }}</h3>
            <p>{{ article.summary || '这篇文章还没有摘要。' }}</p>
          </div>
        </article>
      </div>
    </section>

    <a-drawer v-model:open="filterVisible" placement="bottom" height="48vh" title="内容统计">
      <div class="mobile-home__stats">
        <div>
          <strong>{{ home.overviewStats?.articleCount ?? '—' }}</strong>
          <span>文章</span>
        </div>
        <div>
          <strong>{{ home.overviewStats?.categoryCount ?? '—' }}</strong>
          <span>分类</span>
        </div>
        <div>
          <strong>{{ home.overviewStats?.tagCount ?? '—' }}</strong>
          <span>标签</span>
        </div>
      </div>
      <p class="mobile-home__drawer-note">移动端保留快速浏览入口，完整检索与管理能力可登录后在控制台使用。</p>
    </a-drawer>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSiteStore } from '@/stores/site'
import { useAuthStore } from '@/stores/auth'
import { resolveConsoleHome } from '@/utils/consoleHome'

const props = defineProps({
  home: { type: Object, required: true },
  loading: Boolean,
  errorMessage: { type: String, default: '' }
})
defineEmits(['retry'])

const router = useRouter()
const siteStore = useSiteStore()
const authStore = useAuthStore()
const filterVisible = ref(false)
const currentPage = ref(1)
const pageSize = 5

const visibleRecentArticles = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return props.home.recentArticles.slice(start, start + pageSize)
})
const workspacePath = computed(() => authStore.isLoggedIn ? resolveConsoleHome(authStore, router) : '/login?redirect=/console')

</script>

<style scoped>
.mobile-home {
  width: 100%;
  max-width: 100%;
  min-height: 100vh;
  overflow-x: hidden;
  padding: 18px 0 34px;
  color: var(--public-text);
  background: var(--public-page-bg);
}

.mobile-home,
.mobile-home * {
  min-width: 0;
  max-width: 100%;
}

.mobile-home__intro,
.mobile-home__section {
  margin: 0 12px 16px;
  border: 1px solid var(--public-border);
  border-radius: 8px;
  padding: 16px;
  background: var(--public-surface);
}

.mobile-home__intro h1 {
  margin: 14px 0 10px;
  color: var(--public-text);
  font-size: 30px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.mobile-home__intro p {
  margin: 0;
  color: var(--public-text-secondary);
  font-size: 16px;
  line-height: 1.75;
}

.mobile-home__actions {
  display: grid;
  gap: 10px;
  margin-top: 18px;
}

.mobile-home__actions :deep(.ant-btn) {
  min-height: 44px;
}

.mobile-home__section-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.mobile-home__section-head span {
  color: var(--public-primary);
  font-size: 12px;
  font-weight: 800;
}

.mobile-home__section-head h2 {
  margin: 4px 0 0;
  color: var(--public-text);
  font-size: 22px;
}

.mobile-home__list {
  display: grid;
  gap: 12px;
}

.mobile-home__card {
  display: grid;
  gap: 12px;
  min-width: 0;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--public-border-soft);
  cursor: pointer;
}

.mobile-home__card:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.mobile-home__card img {
  width: 100%;
  aspect-ratio: 16 / 9;
  display: block;
  border-radius: 8px;
  object-fit: cover;
  background: var(--public-surface-muted);
}

.mobile-home__card--compact {
  grid-template-columns: minmax(88px, 112px) minmax(0, 1fr);
  align-items: start;
}

.mobile-home__card--compact img {
  aspect-ratio: 1 / 1;
}

.mobile-home__card h3 {
  margin: 10px 0 6px;
  color: var(--public-text);
  font-size: 19px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.mobile-home__card p {
  margin: 0 0 8px;
  color: var(--public-text-secondary);
  font-size: 15px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.mobile-home__card span {
  color: var(--public-text-secondary);
  font-size: 13px;
}

.mobile-home__pagination {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}

.mobile-home__pagination :deep(.ant-pagination-simple-pager input),
.mobile-home__pagination :deep(.ant-pagination-prev),
.mobile-home__pagination :deep(.ant-pagination-next) {
  min-width: 44px;
  min-height: 44px;
}

.mobile-home__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.mobile-home__stats div {
  display: grid;
  gap: 4px;
  min-height: 86px;
  align-content: center;
  border: 1px solid var(--public-border-accent);
  border-radius: 8px;
  padding: 12px;
  text-align: center;
  background: var(--public-surface-accent);
}

.mobile-home__stats strong {
  color: var(--public-primary-strong);
  font-size: 26px;
  line-height: 1;
}

.mobile-home__stats span,
.mobile-home__drawer-note {
  color: var(--public-text-secondary);
}

.mobile-home__drawer-note {
  margin: 16px 0 0;
  line-height: 1.7;
}

:global(.public-main:has(.mobile-home)) {
  padding: 0 !important;
}

@media (orientation: landscape) and (max-height: 520px) {
  .mobile-home__intro {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 180px;
    gap: 12px;
  }

  .mobile-home__actions {
    align-self: end;
  }
}
</style>
