<template>
  <a-modal :open="true" title="个人工作台设置" :confirm-loading="saving" :body-style="{ maxHeight: '65vh', overflowY: 'auto' }"
    ok-text="保存" @cancel="emit('close')" @ok="save(false)">
    <div v-for="(key, i) in order" :key="key" class="personal-row">
      <a-checkbox :checked="!hidden.includes(key)" @change="toggle(key)">{{ labels[key] }}</a-checkbox>
      <a-space>
        <a-button size="small" :disabled="!i" @click="move(i, -1)">上移</a-button>
        <a-button size="small" :disabled="i === order.length - 1" @click="move(i, 1)">下移</a-button>
      </a-space>
    </div>
    <a-form layout="vertical">
      <a-form-item label="快捷操作（最多 12 项）">
        <a-select v-model:value="quick" mode="multiple" allow-clear show-search option-filter-prop="label"
          :options="layout.targets.map(row => ({ value: row.path, label: row.label }))" />
      </a-form-item>
    </a-form>
    <a-button :disabled="saving" @click="save(true)">恢复默认</a-button>
  </a-modal>
</template>

<script setup>
import { ref } from 'vue'
import { message } from 'ant-design-vue'
import http from '@/services/http'

const props = defineProps({ layout: Object, labels: Object })
const emit = defineEmits(['close', 'saved'])
const order = ref([...props.layout.order])
const hidden = ref([...props.layout.hidden])
const quick = ref([...props.layout.quick])
const saving = ref(false)

function move(index, offset) {
  const [item] = order.value.splice(index, 1)
  order.value.splice(index + offset, 0, item)
}

function toggle(key) {
  hidden.value = hidden.value.includes(key) ? hidden.value.filter(item => item !== key) : [...hidden.value, key]
}

async function save(reset) {
  if (saving.value) return
  if (!reset && quick.value.length > 12) return message.warning('最多选择 12 个快捷操作')
  saving.value = true
  try {
    await http.put('/api/personal/workbench', reset ? { reset } : {
      order: order.value, hidden: hidden.value, quick: quick.value
    })
    emit('saved')
  } catch (error) {
    message.error(error.message || '偏好未保存')
  } finally {
    saving.value = false
  }
}
</script>
