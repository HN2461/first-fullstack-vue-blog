<template>
  <div class="site-entrance-preference">
    <div>
      <strong>接收站点欢迎</strong>
      <span>同一页面优先播放个人动效，其他页面按站点欢迎规则展示。</span>
    </div>
    <a-switch
      :checked="!value"
      checked-children="开启"
      un-checked-children="关闭"
      @change="$emit('update:value', !$event)"
    />
  </div>
</template>

<script setup>
defineProps({
  value: {
    type: Boolean,
    default: false
  }
})

defineEmits(['update:value'])
</script>

<style scoped>
.site-entrance-preference {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  margin: 16px 0 20px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
}

.site-entrance-preference > div {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.site-entrance-preference strong {
  color: var(--console-text);
  font-size: 14px;
}

.site-entrance-preference span {
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 640px) {
  .site-entrance-preference {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
