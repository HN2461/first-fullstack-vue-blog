<template>
  <div v-if="notice?.status === 'loading'" class="route-progress" role="status" :aria-label="'正在加载' + notice.title" />
  <div v-else-if="notice" class="route-notice" role="alert">
    <strong>{{ notice.title }} · {{ labels[notice.status] }}</strong>
    <span v-if="notice.status === 'offline'">请检查网络连接，恢复后再试。</span>
    <span v-else-if="hasPage">可在新标签页继续，当前页面和未保存的内容会保留。</span>
    <span v-else>请检查网络连接后重新加载。</span>
    <div class="route-notice__actions">
      <button v-if="hasPage" type="button" @click="notice.dismiss">{{ notice.status === 'slow' ? '收起提示' : '留在当前页' }}</button>
      <!-- 重新读取入口，避免旧窗口缓存的失败模块或样式影响重试，也不打断传输和编辑。 -->
      <a v-if="hasPage" :href="notice.path" target="_blank" rel="noopener">在新标签页打开</a>
      <button v-else class="route-notice__retry" type="button" @click="retryInitial">重新加载</button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { navigationNotice as notice } from '@/router/navigationFeedback'

const route = useRoute()
const hasPage = computed(() => route.matched.length > 0)
function retryInitial() {
  // 带锚点的同一网址可能只触发滚动。首次进入失败时明确重载，重定向目标则替换原网址。
  const target = notice.value.path
  if (target === window.location.pathname + window.location.search + window.location.hash) window.location.reload()
  else window.location.replace(target)
}
const labels = {
  slow: '加载时间较长',
  offline: '网络已断开',
  failed: '页面资源加载失败',
  updated: '系统已更新',
  exception: '页面打开失败'
}
</script>

<style scoped>
.route-progress,
.route-notice {
  position: fixed;
  /* 工作区最大化时层级为 1200，加载失败的恢复操作也应可见。 */
  z-index: 1300;
}
.route-progress {
  inset: 0 0 auto;
  height: 3px;
  overflow: hidden;
  pointer-events: none;
}
.route-progress::before {
  content: '';
  display: block;
  width: 40%;
  height: 100%;
  background: var(--primary-color);
  animation: route-progress 1.2s ease-in-out infinite alternate;
}
@keyframes route-progress {
  to { transform: translateX(150%); }
}
@media (prefers-reduced-motion: reduce) {
  .route-progress::before { animation: none; width: 100%; }
}
.route-notice {
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: grid;
  gap: 8px;
  width: min(380px, calc(100% - 32px));
  max-height: calc(100dvh - 32px);
  overflow: auto;
  padding: 16px;
  background: var(--bg-elevated);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  box-shadow: var(--shadow);
  font-size: 14px;
}
.route-notice span { color: var(--text-secondary); }
.route-notice__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 16px;
  align-items: center;
}
.route-notice__actions button {
  padding: 4px 0;
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
}
.route-notice__actions a,
.route-notice__actions .route-notice__retry { color: var(--primary-color); }
</style>
