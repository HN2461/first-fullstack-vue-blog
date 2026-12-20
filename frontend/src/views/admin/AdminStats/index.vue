<template>
  <component :is="appStore.isMobile ? MobileView : PcView">
    <template #weather>
      <WeatherTrigger
        v-if="weatherEnabled"
        :key="authStore.user.id"
        :mobile="appStore.isMobile"
        :term="solarTerm"
      />
    </template>
  </component>
</template>

<script setup>
import { computed, inject } from 'vue'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import WeatherTrigger from '@/components/weather/WeatherTrigger.vue'
import { solarTermKey } from '@/components/weather/weather'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
const authStore = useAuthStore()
const solarTerm = inject(solarTermKey, '')
// 在挂载前检查菜单授权与个人开关，隐藏入口时不触发天气请求。
const weatherEnabled = computed(() => authStore.user?.id &&
  authStore.canAccessPath('/console/weather-map') && authStore.user.weather?.mode !== 'off')
</script>
