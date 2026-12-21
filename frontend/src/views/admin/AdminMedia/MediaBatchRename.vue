<template>
  <a-modal :open="Boolean(records.length)" title="批量重命名" ok-text="确认重命名" :confirm-loading="busy"
    :ok-button-props="{ disabled: !valid }" :body-style="{ maxHeight: '64vh', overflowY: 'auto' }" @ok="submit" @cancel="close">
    <a-form layout="vertical">
      <a-form-item label="文件名前缀">
        <a-input v-model:value="prefix" allow-clear maxlength="80" placeholder="例如 项目截图" />
      </a-form-item>
      <a-form-item label="起始编号">
        <a-input-number v-model:value="start" :min="1" :max="99999" :precision="0" />
      </a-form-item>
    </a-form>
    <p>按当前选择顺序编号，保留扩展名和已有链接。</p>
    <div v-for="(file, i) in records" :key="file.id" class="rename-row">
      <span>{{ file.originalName }}</span>
      <span>{{ prefix.trim() }}-{{ String(start + i).padStart(3, '0') }}{{ extension(file.originalName) }}</span>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, ref, onDeactivated } from 'vue'
import { message } from 'ant-design-vue'
import http from '@/services/http'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const emit = defineEmits(['changed'])
const records = ref([])
const busy = ref(false)
const prefix = ref('')
const start = ref(1)
const valid = computed(() => prefix.value.trim() && start.value >= 1 && !/[\\/:*?"<>|]/.test(prefix.value))

function extension(name) {
  return name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.')) : ''
}

/**
 * 预览当前已选择文件的新名称。
 * @param {Array} files 选中记录。
 * @returns {void} 不符合归属和来源要求时提示并保留原选择。
 * @throws {Error} 不发起请求，不改变源文件。
 */
function open(files) {
  if (!files.length || files.some((item) => item.systemManaged || item.scene !== 'admin-library' ||
    item.accessScope !== 'public' || (item.uploader?.id || item.uploader) !== auth.user.id)) {
    return message.warning('仅支持本人自建目录中的公开素材')
  }
  prefix.value = ''
  start.value = 1
  records.value = [...files]
}

function close() {
  records.value = []
}

async function submit() {
  if (!valid.value || busy.value) return
  busy.value = true
  try {
    const { count } = await http.post('/api/admin/media-library/batch-rename', {
      ids: records.value.map((file) => file.id), prefix: prefix.value.trim(), start: start.value
    })
    message.success('已重命名 ' + count + ' 个文件')
    close()
  } catch (error) {
    message.error(error.message)
  } finally {
    busy.value = false
    emit('changed')
  }
}

onDeactivated(close)
defineExpose({ open })
</script>

<style scoped>
.rename-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--console-border); overflow-wrap: anywhere; }
</style>
