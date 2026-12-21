<template>
  <section class="trash-page">
    <MediaTrashModal v-if="active" :key="String(unlocked)" open :vault-unlocked="unlocked" />
  </section>
</template>

<script setup>
import { onActivated, onDeactivated, onMounted, onBeforeUnmount, ref } from 'vue'
import { getAdminMediaVaultStatus } from '@/services/admin'
import MediaTrashModal from './MediaTrashModal.vue'

const active = ref(false)
const unlocked = ref(false)
let version = 0
let timer

// 离开、锁定或到期时销毁旧表格和确认框，状态请求失败一律退回普通范围。
async function refreshAccess() {
  const current = ++version
  clearTimeout(timer)
  unlocked.value = false
  if (!active.value || document.hidden) return
  try {
    const status = await getAdminMediaVaultStatus()
    if (current !== version || !active.value) return
    const remaining = Math.min(Date.parse(status.expiresAt) - Date.now(), (status.remainingSeconds || 0) * 1000)
    if (!status.unlocked || !(remaining > 0)) return
    unlocked.value = true
    timer = setTimeout(() => { unlocked.value = false }, remaining)
  } catch {
    if (current === version) unlocked.value = false
  }
}

function activate() {
  if (active.value) return
  active.value = true
  document.addEventListener('visibilitychange', refreshAccess)
  window.addEventListener('focus', refreshAccess)
  refreshAccess()
}

function stop() {
  active.value = false
  version++
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', refreshAccess)
  window.removeEventListener('focus', refreshAccess)
}
onMounted(activate)
onActivated(activate)
onDeactivated(stop)
onBeforeUnmount(stop)
</script>

<style scoped>
.trash-page {
  height: var(--console-page-available-height);
  min-height: 0;
  overflow: hidden;
}
</style>
