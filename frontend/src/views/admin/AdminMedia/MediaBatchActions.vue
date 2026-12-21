<template>
  <div class="media-batch-actions">
    <span class="media-batch-actions__count">已选择 {{ count }} 个</span>
    <div class="media-batch-actions__commands">
      <a-button size="small" type="primary" ghost @click="emit('download')">
        <template #icon><DownloadOutlined /></template>
        批量下载
      </a-button>
      <a-dropdown :trigger="['click']" placement="bottomRight">
        <a-button size="small">
          批量操作
          <DownOutlined />
        </a-button>
        <template #overlay>
          <a-menu class="media-action-menu" @click="handleMenuClick">
            <a-menu-item-group title="组织管理">
              <a-menu-item v-if="renameGroup" key="rename" :disabled="moveDisabled || shareDisabled">
                <EditOutlined />
                <span>批量重命名</span>
              </a-menu-item>
              <a-menu-item key="move" :disabled="moveDisabled" :title="moveDisabled ? '选择中包含业务维护文件' : ''">
                <SwapOutlined />
                <span>迁移分类</span>
              </a-menu-item>
              <a-menu-item v-if="canManageShares" key="share" :disabled="shareDisabled" :title="shareDisabled ? '私人文件和密码箱文件不能创建公开分享' : ''">
                <ShareAltOutlined />
                <span>创建分享</span>
              </a-menu-item>
            </a-menu-item-group>
            <a-menu-divider />
            <a-menu-item key="delete" danger>
              <a-tooltip placement="left" :title="deleteDisabled ? '部分文件有使用位置，点击核对可删除范围' : '移入回收站，可恢复'">
                <span style="display: block"><DeleteOutlined /> 移入回收站</span>
              </a-tooltip>
            </a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>
    <a-button size="small" type="default" class="media-batch-actions__clear" aria-label="清除媒体选择" @click="emit('clear')">
      <template #icon><CloseOutlined /></template>
      清除选择
    </a-button>
  </div>
</template>

<script setup>
import { inject } from 'vue'
import {
  CloseOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  DownOutlined,
  ShareAltOutlined,
  SwapOutlined
} from '@ant-design/icons-vue'

const props = defineProps({
  shareDisabled: Boolean,
  moveDisabled: Boolean,
  deleteDisabled: Boolean,
  count: {
    type: Number,
    default: 0
  },
  canManageShares: {
    type: Boolean,
    default: false
  }
})

const renameGroup = inject('renameGroup', null)
const emit = defineEmits(['download', 'move', 'share', 'delete', 'clear'])

function handleMenuClick({ key }) {
  if (key === 'rename') return renameGroup?.()
  if ((key === 'move' && props.moveDisabled) || (key === 'share' && props.shareDisabled)) return
  emit(key)
}
</script>

<style scoped>
.media-batch-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  min-width: 0;
  flex-wrap: wrap;
}

.media-batch-actions__count {
  color: var(--console-text-secondary);
  font-size: 13px;
  white-space: nowrap;
}

.media-batch-actions__commands {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.media-batch-actions__clear {
  color: var(--console-text-secondary);
}

.media-batch-actions__clear:hover {
  color: var(--console-primary-strong);
  border-color: var(--console-primary-strong);
}

@media (max-width: 560px) {
  .media-batch-actions {
    width: 100%;
    justify-content: flex-start;
    gap: 8px;
  }

  .media-batch-actions__count {
    width: 100%;
  }
}
</style>
