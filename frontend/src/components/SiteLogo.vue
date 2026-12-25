<template>
  <img :key="url" :src="url" alt="" aria-hidden="true" @error="fallback">
</template>

<script setup>
import { computed, inject } from 'vue'
import { builtinIcons, siteIconUrl, siteLogoKey } from '@/utils/siteIcons'

// 品牌标识同时用于独立作品预览与认证页，允许未挂载完整控制台时展示内置图片。
const logo = inject(siteLogoKey, null)
const url = computed(() => siteIconUrl(logo?.value))

function fallback(event) {
  const image = event.currentTarget
  if (image.getAttribute('src') !== builtinIcons.pages) image.src = builtinIcons.pages
}
</script>

<style scoped>
img { object-fit: contain; }
</style>
