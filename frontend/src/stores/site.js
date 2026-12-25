import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getPublicSiteProfile } from '@/services/public'
import { defaultSiteProfile, getCachedSiteProfile, setCachedSiteProfile } from '@/utils/siteProfile'

export const useSiteStore = defineStore('site', () => {
  const profile = ref(getCachedSiteProfile())
  const ready = ref(false)

  const siteTitle = computed(() => profile.value.siteTitle || defaultSiteProfile.siteTitle)
  const siteDescription = computed(() => profile.value.siteDescription ?? defaultSiteProfile.siteDescription)
  let loaded = false
  let sequence = 0
  let pending = null

  // 首页用 ready 结束首屏等待。失败仍可显示缓存，但后续页面必须允许重试。
  async function loadProfile(force = false) {
    if (!force && pending) return pending
    if (!force && loaded) return profile.value
    const current = ++sequence
    pending = getPublicSiteProfile().then(nextProfile => {
      if (current === sequence) setProfile(nextProfile)
      return profile.value
    }).finally(() => {
      if (current === sequence) {
        pending = null
        ready.value = true
      }
    })
    return pending
  }

  function setProfile(nextProfile) {
    sequence++
    pending = null
    loaded = true
    profile.value = { ...defaultSiteProfile, ...nextProfile }
    setCachedSiteProfile(profile.value)
    ready.value = true
  }

  return {
    profile,
    ready,
    siteTitle,
    siteDescription,
    loadProfile,
    setProfile
  }
})
