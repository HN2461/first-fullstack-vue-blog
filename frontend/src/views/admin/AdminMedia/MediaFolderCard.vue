<template>
  <article
    class="media-folder-card"
    :class="{ 'is-system': folder.system }"
    role="button"
    tabindex="0"
    :aria-description="details"
    @click="emit('open', folder)"
    @keydown.enter.prevent="emit('open', folder)"
    @keydown.space.prevent="emit('open', folder)"
  >
    <div class="media-folder-card__icon" aria-hidden="true">
      <LockOutlined v-if="kind === 'vault'" />
      <AppstoreOutlined v-else-if="kind === 'builtin'" />
      <FolderOpenOutlined v-else />
    </div>
    <div class="media-folder-card__title">
      <strong :title="folder.name">{{ folder.name }}</strong>
      <RightOutlined class="media-folder-card__arrow" aria-hidden="true" />
    </div>
    <div class="media-folder-card__meta">
      <span class="media-folder-card__count">{{ folder.count || 0 }} 个资源</span>
      <a-tag v-if="kind === 'builtin'" color="cyan">只读</a-tag>
      <a-tag v-else-if="kind === 'vault'" color="orange">密码保护</a-tag>
      <a-tag v-else-if="kind === 'system'" color="blue">系统</a-tag>
    </div>
    <div class="media-folder-card__footer">
      <a-tooltip :title="details">
        <small class="media-folder-card__description">{{ summary }}</small>
      </a-tooltip>
      <small v-if="folder.childCount" class="media-folder-card__children">{{ folder.childCount }} 个子文件夹</small>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { AppstoreOutlined, FolderOpenOutlined, LockOutlined, RightOutlined } from '@ant-design/icons-vue'
import { getMediaCategoryKind } from './mediaCategoryOptions'

const props = defineProps({
  folder: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['open'])
const kind = computed(() => getMediaCategoryKind(props.folder))
const owner = computed(() => props.folder.ownerName ? `归属：${props.folder.ownerName}` : '')
const path = computed(() => props.folder.parentId ? props.folder.path : '')

// 搜索结果可能包含同名子目录，直接显示路径，完整归属和说明仍可在提示中查看。
const summary = computed(() => {
  if (kind.value === 'builtin') return '随项目发布'
  if (kind.value === 'vault') return '验证密码后查看'
  return path.value || owner.value || props.folder.description || '资源分类文件夹'
})
const details = computed(() => [path.value, owner.value, props.folder.description].filter(Boolean).join(' · ') || summary.value)
</script>

<style scoped>
.media-folder-card {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  /* 各分组共用相同的三行基线，标签、子目录和长说明都不能增加行数。 */
  grid-template-rows: 22px 20px 18px;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
  padding: 15px 14px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease;
}

.media-folder-card:hover,
.media-folder-card:focus-visible {
  border-color: var(--console-primary-strong);
  background: var(--console-surface-hover);
  outline: none;
}

.media-folder-card.is-system {
  background: var(--console-surface-muted);
}

.media-folder-card__icon {
  grid-row: 1 / 3;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 8px;
  color: var(--console-primary-strong);
  background: var(--console-primary-soft);
  font-size: 20px;
}

.media-folder-card.is-system .media-folder-card__icon {
  color: var(--console-text-secondary);
  background: var(--console-surface);
}

.media-folder-card__title,
.media-folder-card__meta,
.media-folder-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  white-space: nowrap;
}

.media-folder-card__title strong,
.media-folder-card__count,
.media-folder-card__description {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.media-folder-card__title strong {
  color: var(--console-text);
  font-size: 14px;
  font-weight: 600;
  line-height: 22px;
}

.media-folder-card__footer {
  grid-column: 1 / -1;
}

.media-folder-card__count,
.media-folder-card__footer small {
  color: var(--console-text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
}

.media-folder-card__children,
.media-folder-card__meta :deep(.ant-tag) {
  flex: 0 0 auto;
}

.media-folder-card__meta :deep(.ant-tag) {
  margin: 0;
  padding-inline: 5px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 18px;
}

.media-folder-card__arrow {
  flex: 0 0 auto;
  color: var(--console-text-tertiary, var(--console-text-secondary));
  font-size: 12px;
}

@media (max-width: 900px) {
  .media-folder-card {
    grid-template-columns: 32px minmax(0, 1fr);
    padding: 13px 12px;
  }

  .media-folder-card__icon {
    width: 32px;
    height: 32px;
    font-size: 17px;
  }

  .media-folder-card__arrow {
    display: none;
  }
}
</style>
