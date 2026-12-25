<template>
  <a-form-item>
    <template #label>
      登录首页
      <a-tooltip title="从当前账号的可见菜单中选择。登录后优先返回原页面，未指定返回地址时进入这里。菜单失效时自动使用系统默认首页。">
        <QuestionCircleOutlined tabindex="0" aria-label="查看登录首页规则" class="home-help" />
      </a-tooltip>
    </template>
    <a-select
      aria-label="登录首页"
      show-search
      option-filter-prop="label"
      :value="modelValue"
      :options="options"
      @update:value="$emit('update:modelValue', $event)"
    />
  </a-form-item>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import { useAuthStore } from '@/stores/auth'
import { consoleHomeOptions } from '@/utils/consoleHome'

const props = defineProps({ modelValue: { type: String, default: '' } })
defineEmits(['update:modelValue'])
const auth = useAuthStore()
const router = useRouter()
const options = computed(() => {
  const menus = consoleHomeOptions(auth, router)
  // 失效菜单不透露名称或编号，用户可以恢复默认，或等待原菜单重新启用。
  if (props.modelValue && !menus.some(menu => menu.value === props.modelValue)) {
    menus.unshift({ value: props.modelValue, label: '原菜单暂不可用，当前跟随系统默认', disabled: true })
  }
  return [{ value: '', label: '跟随系统默认' }, ...menus]
})
</script>

<style scoped>
.home-help {
  margin-left: 6px;
  color: var(--console-text-secondary);
  cursor: help;
}
</style>
