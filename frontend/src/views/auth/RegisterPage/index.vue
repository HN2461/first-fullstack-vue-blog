<template>
  <template v-if="site.profile.registrationEnabled !== false">
    <MobileView v-if="appStore.isMobile" />
    <PcView v-else />
  </template>
</template>

<script setup>
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '@/stores/app'
import { useSiteStore } from '@/stores/site'
import { registrationClosedTarget } from '@/utils/authRedirect'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
const site = useSiteStore()
const route = useRoute()
const router = useRouter()

// 已打开的注册页也跟随站点配置更新，重新开放后可从登录页再次进入。
watch(() => site.profile.registrationEnabled, enabled => {
  if (enabled === false && route.name === 'Register') router.replace(registrationClosedTarget(route.query.redirect))
}, { immediate: true })
</script>
