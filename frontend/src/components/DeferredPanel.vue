<template>
  <component :is="component" v-if="component" v-bind="$attrs" />
  <div v-else-if="failed" class="deferred-panel" role="alert">
    {{ label }}加载失败
    <a-button type="link" size="small" @click="load">重新加载</a-button>
  </div>
  <div v-else class="deferred-panel" role="status">正在加载{{ label }}…</div>
</template>

<script setup>
import { ref, shallowRef } from 'vue'

// 仅用于固定模块的按需面板。业务属性和事件只传递给面板，避免绑定在占位元素上。
defineOptions({ inheritAttrs: false })
const props = defineProps({
  loader: { type: Function, required: true },
  label: { type: String, required: true }
})
const component = shallowRef()
const failed = ref(false)

async function load() {
  failed.value = false
  try {
    const module = await props.loader()
    component.value = module.default
  } catch {
    // 动态导入失败只影响这块内容，列表和其他功能仍可使用。
    failed.value = true
  }
}

load()
</script>

<style scoped>
.deferred-panel {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  min-height: 80px;
  color: var(--text-secondary);
}
</style>
