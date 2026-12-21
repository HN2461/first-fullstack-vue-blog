<template>
  <component :is="appStore.isMobile ? MobileView : PcView">
    <template #welcome="{ loading }">
      <!-- 两端共用工作入口，天气关闭或无权查看时不挂载请求组件。 -->
      <component :is="weatherEnabled ? WeatherTrigger : WeatherBanner" :key="authStore.user?.id" :username="authStore.user?.username">
        <a-button v-if="authStore.canAccessPath('/console/manage/articles/new')" type="primary" :loading="loading" @click="$router.push('/console/manage/articles/new')">
          <template #icon><PlusOutlined /></template>
          新建文章
        </a-button>
        <a-button @click="$router.push('/console/articles')">
          <template #icon><BookOutlined /></template>
          知识库
        </a-button>
        <ContinueReadingButton />
      </component>
    </template>
  </component>
</template>

<script setup>
import { computed } from 'vue'
import { PlusOutlined, BookOutlined } from '@ant-design/icons-vue'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import WeatherTrigger from '@/components/weather/WeatherTrigger.vue'
import WeatherBanner from '@/components/weather/WeatherBanner.vue'
import ContinueReadingButton from '@/components/reading-history/ContinueReadingButton.vue'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
const authStore = useAuthStore()
// 在挂载前检查菜单授权与个人开关，隐藏入口时不触发天气请求。
const weatherEnabled = computed(() => authStore.user?.id &&
  authStore.canAccessPath('/console/weather-map') && authStore.user.weather?.mode !== 'off')
</script>
