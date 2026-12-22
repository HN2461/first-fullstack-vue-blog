<template>
  <section class="maintenance">
    <nav class="maintenance-nav" aria-label="资源维护">
      <button v-for="item in tabs" :key="item.id" type="button" :aria-current="tab === item.id ? 'page' : undefined" @click="change(item.id)">
        {{ item.name }}
      </button>
      <a-tooltip :title="current.help" trigger="click">
        <a-button type="text" aria-label="当前维护功能说明"><template #icon><QuestionCircleOutlined /></template></a-button>
      </a-tooltip>
    </nav>
    <div :key="tab" class="maintenance-body">
      <StorageReport v-if="tab === 'storage'" @switch="change" />
      <MediaInventoryModal v-else-if="tab === 'inventory'" open />
      <MediaThumbnailCacheModal v-else-if="tab === 'cache'" open />
      <PolicyPanel v-else-if="tab === 'settings' || tab === 'quota'" :quota="tab === 'quota'" />
      <EventLog v-else-if="tab === 'events'" />
      <BuiltinReport v-else-if="tab === 'builtins'" />
      <InspectionReport v-else :mode="tab" />
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import MediaInventoryModal from '../MediaInventoryModal.vue'
import MediaThumbnailCacheModal from '../MediaThumbnailCacheModal.vue'
import StorageReport from './StorageReport.vue'
import BuiltinReport from './BuiltinReport.vue'
import PolicyPanel from './PolicyPanel.vue'
import InspectionReport from './InspectionReport.vue'
import EventLog from './EventLog.vue'
import './maintenance.css'

const tabs = [
  ['storage', '存储概览', '物理目录包含缓存及私有区域。业务统计按未删除原件计算，排除密码箱。不同维度不能相加。'],
  ['builtins', '内置资源检查', '核对当前前后端发布文件。原件体积包含内联图标，不能与运行目录占用相加。'],
  ['inventory', '未登记资源', '核对历史文件。补登记前确认归属，受保护文件请回所属业务处理。'],
  ['files', '原件检查', '核对非密码箱资源的原件、大小及空文件，检查本身不会修改数据。'],
  ['references', '引用检查', '合并业务扫描与引用表。待核对和回收站引用仍保护文件，疑似未引用的素材也可长期保留。'],
  ['duplicates', '重复文件', '仅比较同一上传人、同一访问范围的原件。相似度仅供人工判断，旧链接和引用不自动迁移。'],
  ['cache', '缩略图缓存', '重建和清理只作用于派生小图，不改变原件。'],
  ['settings', '上传设置', '应用上限仍受网关和各业务自身限制，保存后对新上传生效。'],
  ['quota', '空间配额', '总量包含回收站和密码箱，列表隐藏密码箱用量。单日额度按当天上传登记量计算，删除不返还。'],
  ['events', '操作记录', '从本次上线开始记录管理操作结果。私人文件名和请求正文不写入日志。']
].map(([id, name, help]) => ({ id, name, help }))
const tab = ref('storage')
const current = computed(() => tabs.find((item) => item.id === tab.value))
function change(id) {
  tab.value = id
}
</script>
