<template>
  <article
    class="media-folder-card"
    :class="{ 'is-system': folder.system }"
    role="button"
    tabindex="0"
    @click="emit('open', folder)"
    @keydown.enter.prevent="emit('open', folder)"
    @keydown.space.prevent="emit('open', folder)"
  >
    <div class="media-folder-card__icon" aria-hidden="true">
      <LockOutlined v-if="folder.accessMode === 'vault' || folder.builtinKey === 'vault'" />
      <AppstoreOutlined v-else-if="folder.origin === 'builtin'" />
      <FolderOpenOutlined v-else />
    </div>
    <div class="media-folder-card__body">
      <div class="media-folder-card__title" :title="folder.name">
        <strong>{{ folder.name }}</strong>
      </div>
      <div class="media-folder-card__meta">
        <span>{{ folder.count || 0 }} 个资源</span>
        <span v-if="folder.childCount">{{ folder.childCount }} 个子文件夹</span>
        <a-tag v-if="folder.origin === 'builtin'" class="media-folder-card__system-tag" :bordered="true" color="cyan">内置 · 只读</a-tag>
        <a-tag v-else-if="folder.system" class="media-folder-card__system-tag" :bordered="true" color="blue">系统</a-tag>
        <a-tag v-else-if="folder.accessMode === 'vault' || folder.builtinKey === 'vault'" class="media-folder-card__system-tag" :bordered="true" color="orange">密码保护</a-tag>
      </div>
      <small v-if="folder.parentId" class="media-folder-card__path" :title="folder.path">{{ folder.path }}</small>
      <small class="media-folder-card__description" :title="folder.ownerName ? `归属：${folder.ownerName}` : (folder.description || '资源分类文件夹')">
        {{ folder.ownerName ? `归属：${folder.ownerName}` : (folder.description || '资源分类文件夹') }}
      </small>
    </div>
    <RightOutlined class="media-folder-card__arrow" aria-hidden="true" />
  </article>
</template>

<script setup>
import { AppstoreOutlined, FolderOpenOutlined, LockOutlined, RightOutlined } from '@ant-design/icons-vue'

defineProps({
  folder: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['open'])
</script>

<style scoped>
.media-folder-card {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  min-height: 104px;
  padding: 13px 14px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, transform 0.16s ease;
}

.media-folder-card:hover,
.media-folder-card:focus-visible {
  border-color: var(--console-primary-strong);
  background: var(--console-surface-hover);
  outline: none;
  transform: translateY(-1px);
}

.media-folder-card.is-system {
  background: var(--console-surface-muted);
}

.media-folder-card__icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: 8px;
  color: var(--console-primary-strong);
  background: var(--console-primary-soft);
  font-size: 20px;
}

.media-folder-card.is-system .media-folder-card__icon {
  color: var(--console-text-secondary);
  background: var(--console-surface);
}

.media-folder-card__body {
  display: grid;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.media-folder-card__title {
  display: block;
  min-width: 0;
}

.media-folder-card__title strong {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  color: var(--console-text);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

.media-folder-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  row-gap: 4px;
  min-width: 0;
  margin-top: 3px;
}

.media-folder-card__description,
.media-folder-card__path {
  overflow: hidden;
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-folder-card__meta > span {
  flex: 0 0 auto;
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.5;
  white-space: nowrap;
}

.media-folder-card__description {
  display: -webkit-box;
  margin: 0;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

.media-folder-card__path {
  color: var(--console-primary-strong);
  font-size: 11px;
}

.media-folder-card__system-tag {
  flex: 0 0 auto;
  margin: 0;
  padding-inline: 5px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 18px;
}

.media-folder-card__arrow {
  flex: 0 0 auto;
  margin-top: 3px;
  color: var(--console-text-tertiary, var(--console-text-secondary));
  font-size: 12px;
}

</style>
