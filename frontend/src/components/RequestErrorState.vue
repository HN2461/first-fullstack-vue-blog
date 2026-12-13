<template>
  <a-alert
    class="request-error-state"
    type="error"
    show-icon
    role="alert"
    :message="title"
    :description="message"
  >
    <template #action>
      <a-button size="small" :loading="loading" @click="$emit('retry')">重试</a-button>
    </template>
  </a-alert>
</template>

<script setup>
defineProps({
  title: { type: String, default: '数据加载失败' },
  message: { type: String, default: '请求失败，请稍后重试' },
  loading: { type: Boolean, default: false }
})

defineEmits(['retry'])
</script>

<style scoped>
.request-error-state {
  width: 100%;
}
</style>
