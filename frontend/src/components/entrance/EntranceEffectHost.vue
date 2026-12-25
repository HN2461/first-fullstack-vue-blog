<template>
  <EntranceEffectPlayer
    v-if="currentEffect"
    :key="currentEffect.playId"
    :effect-key="currentEffect.effectKey"
    :duration="currentEffect.duration"
    :leaving="leaving"
  />
  <SiteEntranceWelcome
    v-if="currentSiteWelcome"
    :key="currentSiteWelcome.playId"
    :effect-key="currentSiteWelcome.effectKey"
    :title="currentSiteWelcome.title"
    :subtitle="currentSiteWelcome.subtitle"
    :duration="currentSiteWelcome.duration"
    :leaving="siteLeaving"
  />
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resolveConsoleHome } from '@/utils/consoleHome'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'
import EntranceEffectPlayer from './EntranceEffectPlayer.vue'
import SiteEntranceWelcome from './SiteEntranceWelcome.vue'
import { normalizeEntranceEffectConfig } from '@/utils/entranceEffects/effectCatalog'
import {
  normalizeSiteEntranceEffectConfig,
  renderSiteEntranceTitle
} from '@/utils/entranceEffects/siteEntranceEffect'
import {
  buildEntranceAutoPlayKey,
  buildEntranceConfigPlayKey,
  hasEntranceAutoPlayed,
  markEntranceAutoPlayed,
} from '@/utils/entranceEffects/entranceAutoPlaySession'
import { EFFECT_PRIORITIES, enqueueEffect } from '@/utils/effects/effectQueue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const siteStore = useSiteStore()
const currentEffect = ref(null)
const currentSiteWelcome = ref(null)
const leaving = ref(false)
const siteLeaving = ref(false)
let disposeTimer = null
let leavingTimer = null
let siteDisposeTimer = null
let siteLeavingTimer = null
let effectFinish = null
let siteFinish = null
let disposed = false

const userConfig = computed(() => {
  const config = authStore.user?.entranceEffect
  return config ? normalizeEntranceEffectConfig(config) : null
})
const siteConfig = computed(() => normalizeSiteEntranceEffectConfig(siteStore.profile?.siteEntranceEffect))
const siteConfigSignature = computed(() => JSON.stringify(siteConfig.value || {}))
const displayName = computed(() => (
  authStore.user?.remarkName ||
  authStore.user?.username ||
  authStore.user?.email?.split('@')[0] ||
  '朋友'
))

function getTriggerPage(path) {
  if (path === '/login') return 'login'
  if (path === '/register') return 'register'
  if (path === '/') return 'home'
  if (authStore.isLoggedIn && path === resolveConsoleHome(authStore, router)) return 'consoleHome'
  return ''
}

function getSessionUserId() {
  return authStore.user?.id || 'guest'
}

function stopEffectTimers({ finish = true } = {}) {
  window.clearTimeout(disposeTimer)
  window.clearTimeout(leavingTimer)
  disposeTimer = null
  leavingTimer = null
  if (finish) effectFinish?.()
  effectFinish = null
}

function stopSiteTimers({ finish = true } = {}) {
  window.clearTimeout(siteDisposeTimer)
  window.clearTimeout(siteLeavingTimer)
  siteDisposeTimer = null
  siteLeavingTimer = null
  if (finish) siteFinish?.()
  siteFinish = null
}

function playEffect(config, source = 'auto', onFinish = null) {
  if (disposed) { onFinish?.(); return }
  const normalized = normalizeEntranceEffectConfig(config)
  stopEffectTimers()
  let cancelled = false
  effectFinish = onFinish
  leaving.value = false
  currentEffect.value = null

  nextTick(() => {
    if (cancelled) return
    currentEffect.value = {
      playId: `${Date.now()}-${source}`,
      effectKey: normalized.effectKey,
      duration: normalized.duration
    }
    leavingTimer = window.setTimeout(() => {
      leaving.value = true
    }, Math.max(1000, normalized.duration * 1000 - 520))
    disposeTimer = window.setTimeout(() => {
      currentEffect.value = null
      leaving.value = false
      effectFinish?.()
      effectFinish = null
    }, normalized.duration * 1000 + 120)
  })

  return () => {
    cancelled = true
    stopEffectTimers({ finish: false })
    currentEffect.value = null
    leaving.value = false
  }
}

function playSiteWelcome(config, source = 'auto', onFinish = null) {
  if (disposed) { onFinish?.(); return }
  const normalized = normalizeSiteEntranceEffectConfig(config)
  stopSiteTimers()
  let cancelled = false
  siteFinish = onFinish
  siteLeaving.value = false
  currentSiteWelcome.value = null

  nextTick(() => {
    if (cancelled) return
    currentSiteWelcome.value = {
      playId: `${Date.now()}-${source}`,
      effectKey: normalized.effectKey,
      title: renderSiteEntranceTitle(normalized.titleTemplate, {
        username: displayName.value,
        siteTitle: siteStore.siteTitle
      }),
      subtitle: normalized.subtitle,
      duration: normalized.duration
    }
    siteLeavingTimer = window.setTimeout(() => {
      siteLeaving.value = true
    }, Math.max(1000, normalized.duration * 1000 - 520))
    siteDisposeTimer = window.setTimeout(() => {
      currentSiteWelcome.value = null
      siteLeaving.value = false
      siteFinish?.()
      siteFinish = null
    }, normalized.duration * 1000 + 120)
  })

  return () => {
    cancelled = true
    stopSiteTimers({ finish: false })
    currentSiteWelcome.value = null
    siteLeaving.value = false
  }
}

function tryAutoPlay() {
  if (disposed || !authStore.ready || !siteStore.ready) return

  const triggerPage = getTriggerPage(route.path)
  if (!triggerPage) return

  const personalConfig = userConfig.value
  if (personalConfig?.enabled && personalConfig.triggerPages.includes(triggerPage)) {
    const playKey = buildEntranceAutoPlayKey('personal', triggerPage, getSessionUserId())
    if (hasEntranceAutoPlayed(playKey)) return

    markEntranceAutoPlayed(playKey)
    enqueueEffect({
      id: `personal-entrance:${triggerPage}`,
      priority: EFFECT_PRIORITIES.personalEntrance,
      start: (finish) => playEffect(personalConfig, 'auto', finish)
    })
    return
  }

  const config = siteConfig.value
  if (authStore.user?.closeSiteEntranceEffect || !config?.enabled || !config.triggerPages.includes(triggerPage)) return

  const playKey = buildEntranceConfigPlayKey('site', triggerPage, getSessionUserId(), siteConfigSignature.value)
  if (hasEntranceAutoPlayed(playKey)) return

  markEntranceAutoPlayed(playKey)
  enqueueEffect({
    id: `site-welcome:${triggerPage}`,
    priority: EFFECT_PRIORITIES.siteWelcome,
    start: (finish) => playSiteWelcome(config, 'auto', finish)
  })
}

function handlePreview(event) {
  const config = normalizeEntranceEffectConfig({
    ...userConfig.value,
    ...event.detail,
    enabled: true
  })
  enqueueEffect({
    id: 'personal-entrance:preview',
    priority: EFFECT_PRIORITIES.manual,
    start: (finish) => playEffect(config, 'preview', finish)
  })
}

function handleSitePreview(event) {
  const config = normalizeSiteEntranceEffectConfig({
    ...siteConfig.value,
    ...event.detail,
    enabled: true
  })
  enqueueEffect({
    id: 'site-welcome:preview',
    priority: EFFECT_PRIORITIES.manual,
    start: (finish) => playSiteWelcome(config, 'preview', finish)
  })
}

onMounted(() => {
  window.addEventListener('entrance-effect-preview', handlePreview)
  window.addEventListener('site-entrance-preview', handleSitePreview)
  // 页面外壳可以早于站点配置挂载。请求暂时失败时仍按已有配置判断是否展示。
  Promise.allSettled([
    authStore.ready ? Promise.resolve() : authStore.restoreSession(),
    siteStore.loadProfile()
  ]).then(() => {
    tryAutoPlay()
  })
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('entrance-effect-preview', handlePreview)
  window.removeEventListener('site-entrance-preview', handleSitePreview)
  stopEffectTimers()
  stopSiteTimers()
})

watch(() => [
  route.fullPath,
  authStore.ready,
  authStore.user?.entranceEffect,
  authStore.user?.closeSiteEntranceEffect,
  siteStore.ready,
  siteStore.profile?.siteEntranceEffect,
  siteConfigSignature.value
], () => {
  tryAutoPlay()
}, { deep: true })
</script>
