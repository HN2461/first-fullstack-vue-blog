<template>
  <MobileView v-if="appStore.isMobile" />
  <PcView v-else />
</template>

<script setup>
import { useAppStore } from '@/stores/app'
import MobileView from './MobileView.vue'
import PcView from './PcView.vue'

const appStore = useAppStore()
</script>

<style>
/* 访客从展览进入时立即使用设备中文字体，登录输入不需要等待两份站点字体。 */
.login-page, .mobile-auth { font-family: 'Microsoft YaHei UI', 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', sans-serif; }
:is(.login-page, .mobile-auth) :is(.ant-form, .ant-form-item, .ant-checkbox-wrapper, .ant-btn, .ant-input, .ant-input-affix-wrapper) {
  font-family: inherit;
}
</style>
