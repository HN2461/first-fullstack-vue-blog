<template>
  <section class="portal-hero">
    <div class="portal-hero-content">
      <a-tag v-if="siteStore.profile.portalDisplay.homeLabel" color="blue">{{ siteStore.profile.portalDisplay.homeLabel }}</a-tag>
      <h1>{{ siteStore.siteTitle }}</h1>
      <p v-if="siteStore.siteDescription">
        {{ siteStore.siteDescription }}
      </p>
      <a-space>
        <a-button type="primary" size="large" @click="$router.push(workspacePath)">{{ authStore.isLoggedIn ? '进入工作台' : '登录工作台' }}</a-button>
      </a-space>
    </div>
    <div v-if="siteStore.profile.portalDisplay.showHomeStats" class="portal-overview-card">
      <span>内容统计</span>
      <strong>{{ home.overviewStats?.articleCount ?? '—' }}</strong>
      <small>已沉淀文章</small>
      <div class="portal-metrics">
        <div>
          <b>{{ home.overviewStats?.categoryCount ?? '—' }}</b>
          <em>分类</em>
        </div>
        <div>
          <b>{{ home.overviewStats?.tagCount ?? '—' }}</b>
          <em>标签</em>
        </div>
      </div>
    </div>
  </section>

  <section v-if="loading || errorMessage || home.recentArticles.length" class="portal-section">
    <div class="portal-section-head">
      <div>
        <span>LATEST</span>
        <h2>最近发布</h2>
      </div>
      <a-button v-if="home.stats.articleCount" @click="$router.push('/articles')">全部文章</a-button>
    </div>
    <a-row :gutter="[16, 16]">
      <a-col v-for="article in home.recentArticles" :key="article.id" :xs="24" :lg="8">
        <a-card
          :bordered="false"
          class="portal-article-card"
          hoverable
          @click="$router.push(`/articles/${article.slug}`)"
        >
          <div v-if="article.cover" class="portal-article-cover">
            <img :src="article.cover" :alt="article.title">
          </div>
          <a-tag>{{ article.category?.name || '未分类' }}</a-tag>
          <h3>{{ article.title }}</h3>
          <p>{{ article.summary || '这篇文章还没有摘要。' }}</p>
          <span>{{ article.readingMinutes }} 分钟阅读</span>
        </a-card>
      </a-col>
    </a-row>
    <a-alert v-if="errorMessage" type="error" :message="errorMessage" show-icon>
      <template #action><a-button size="small" @click="$emit('retry')">重新加载</a-button></template>
    </a-alert>
    <a-spin v-else-if="loading" aria-label="正在加载文章" />
  </section>

  <section v-if="!loading && home.recommendedArticles.length > 0" class="portal-section">
    <div class="portal-section-head">
      <div>
        <span>RECOMMENDED</span>
        <h2>推荐文章</h2>
      </div>
    </div>
    <a-row :gutter="[16, 16]">
      <a-col v-for="article in home.recommendedArticles" :key="article.id" :xs="24" :lg="6">
        <a-card
          :bordered="false"
          class="portal-article-card portal-article-card--recommended"
          hoverable
          @click="$router.push(`/articles/${article.slug}`)"
        >
          <div v-if="article.cover" class="portal-article-cover portal-article-cover--recommended">
            <img :src="article.cover" :alt="article.title">
          </div>
          <a-tag color="gold">推荐</a-tag>
          <h3>{{ article.title }}</h3>
          <p>{{ article.summary || '这篇文章还没有摘要。' }}</p>
        </a-card>
      </a-col>
    </a-row>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useSiteStore } from '@/stores/site'
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'
import { resolveConsoleHome } from '@/utils/consoleHome'

defineProps({
  home: { type: Object, required: true },
  loading: Boolean,
  errorMessage: { type: String, default: '' }
})
defineEmits(['retry'])

const siteStore = useSiteStore()
const authStore = useAuthStore()
const router = useRouter()
const workspacePath = computed(() => authStore.isLoggedIn ? resolveConsoleHome(authStore, router) : '/login?redirect=/console')

</script>

<style scoped>
.portal-article-cover {
  margin-bottom: 12px;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 8px;
  background: #f5f5f5;
}

.portal-article-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.portal-article-cover--recommended {
  aspect-ratio: 4 / 3;
}
</style>
