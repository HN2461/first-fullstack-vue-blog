<template>
  <a-space :size="4">
    <a-tooltip title="预览">
      <a-button type="text" size="small" class="media-row-action media-row-action--view" aria-label="预览媒体" @click="emit('view')">
        <template #icon><EyeOutlined /></template>
      </a-button>
    </a-tooltip>
    <a-tag v-if="record.origin === 'builtin'" color="cyan" :bordered="false">内置 · 只读</a-tag>
    <a-dropdown v-else :trigger="['click']" placement="bottomRight">
      <a-tooltip title="更多操作">
        <a-button type="text" size="small" class="media-row-action" aria-label="打开媒体操作菜单">
          <template #icon><MoreOutlined /></template>
        </a-button>
      </a-tooltip>
      <template #overlay>
        <a-menu class="media-action-menu" @click="handleMenuClick">
          <a-menu-item-group title="文件操作">
            <a-menu-item key="download">
              <DownloadOutlined />
              <span>下载</span>
            </a-menu-item>
            <a-menu-item key="rename">
              <EditOutlined />
              <span>重命名</span>
            </a-menu-item>
            <a-menu-item v-if="canProcess" key="copy">
              <PictureOutlined />
              <span>{{ record.kind === 'image' ? '处理图片副本' : '提取视频封面' }}</span>
            </a-menu-item>
          </a-menu-item-group>
          <a-menu-item-group title="组织管理">
            <a-menu-item v-if="personal?.canMark(record)" key="personal">
              <StarOutlined />
              <span>{{ record.scene === 'admin-library' && !record.systemManaged ? '收藏、标签和版本' : '收藏和标签' }}</span>
            </a-menu-item>
            <a-menu-item key="move" :disabled="Boolean(restrictions.moveReason)" :title="restrictions.moveReason">
              <SwapOutlined />
              <span>调整分类</span>
            </a-menu-item>
            <a-menu-item key="references">
              <LinkOutlined />
              <span>查看引用</span>
            </a-menu-item>
          </a-menu-item-group>
          <a-menu-divider />
          <a-menu-item key="delete" danger :aria-disabled="Boolean(restrictions.deleteReason)">
            <a-tooltip placement="left" :title="restrictions.deleteReason || '移入回收站，可在回收站中恢复'">
              <span :class="{ 'media-delete-protected': restrictions.deleteReason }" class="media-delete-trigger" tabindex="0">
                <DeleteOutlined /> 移入回收站
              </span>
            </a-tooltip>
          </a-menu-item>
        </a-menu>
      </template>
    </a-dropdown>
  </a-space>
</template>

<script setup>
import { computed, inject } from 'vue'
import { getMediaActionRestrictions } from './mediaCategoryOptions'
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  LinkOutlined,
  MoreOutlined,
  PictureOutlined,
  StarOutlined,
  SwapOutlined
} from '@ant-design/icons-vue'

const props = defineProps({ record: { type: Object, default: () => ({}) } })
const personal = inject('mediaPersonal', null)
const processCopy = inject('mediaDerivative', null)
const canProcess = computed(() => processCopy && personal?.canMark(props.record) && props.record.scene === 'admin-library' &&
  !props.record.systemManaged && (props.record.kind === 'image' || props.record.mimeType?.startsWith('video/')))
const restrictions = computed(() => getMediaActionRestrictions(props.record))

const emit = defineEmits(['view', 'download', 'rename', 'move', 'references', 'delete'])

function handleMenuClick({ key }) {
  if (key === 'copy' && canProcess.value) return processCopy(props.record)
  if (key === 'personal') return personal?.open(props.record)
  if (key === 'download') personal?.used(props.record)
  if (key === 'move' && restrictions.value.moveReason) return
  if (key === 'delete' && restrictions.value.deleteReason) return emit('references')
  emit(key)
}
</script>

<style scoped>
.media-delete-trigger { display: block; }
.media-delete-protected { color: var(--console-text-secondary); cursor: help; }

.media-row-action {
  width: 28px;
  min-width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 6px;
}

.media-row-action--view {
  color: #3b82f6;
}

.media-row-action--view:hover {
  color: #2563eb;
  background: #eff6ff;
}

:deep(.dark-theme) .media-row-action--view:hover {
  background: var(--console-surface-hover);
}
</style>
