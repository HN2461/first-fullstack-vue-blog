<template>
  <a-modal
    :open="open"
    :title="isBatch ? '批量迁移资源分类' : '调整资源分类'"
    :confirm-loading="submitting"
    ok-text="确认迁移"
    cancel-text="取消"
    :ok-button-props="{ disabled: !destination || (publishing && !confirmed) }"
    width="500px"
    :body-style="{ maxHeight: '70vh', overflow: 'hidden' }"
    @update:open="emit('update:open', $event)"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <div class="media-category-move">
      <div class="media-category-move__context">
        <template v-if="isBatch">
          <span>待迁移资源</span>
          <strong>已选择 {{ selectedCount }} 个媒体文件</strong>
        </template>
        <template v-else>
          <span>当前资源</span>
          <strong>{{ record?.originalName || '未选择资源' }}</strong>
        </template>
      </div>

      <a-form layout="vertical">
        <a-form-item label="目标分类" required>
          <a-select
            v-model:value="targetCategory"
            show-search
            option-filter-prop="label"
            placeholder="选择目标资源分类"
            :options="categoryOptions"
          />
        </a-form-item>
      </a-form>

      <a-alert v-if="!categoryOptions.length" type="warning" show-icon message="只能将本人上传的素材移至本人的可用分类。" />
      <template v-else-if="publishing">
        <a-alert type="warning" show-icon :message="`移出密码箱后，${vaultIds.length} 个文件将转为公开资源，持有新地址的人可直接访问。`" />
        <a-checkbox v-model:checked="confirmed" class="media-category-move__confirm">我确认移出并公开这些文件</a-checkbox>
      </template>
      <p v-else-if="destination?.vault" class="media-category-move__note">移入密码箱会改变文件地址，之后须解锁才能访问。仍有引用或分享的文件无法移入。</p>
      <p v-else-if="destination" class="media-category-move__note">普通分类之间调整仅改变归档位置，文件地址和现有引用保持不变。</p>
    </div>
  </a-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { getMediaCategoryPath } from './mediaCategoryOptions'

const props = defineProps({
  open: { type: Boolean, default: false },
  record: { type: Object, default: null },
  selectedCount: { type: Number, default: 0 },
  vaultIds: { type: Array, default: () => [] },
  categories: { type: Array, default: () => [] },
  submitting: { type: Boolean, default: false }
})

const emit = defineEmits(['update:open', 'submit'])
const targetCategory = ref(undefined)
const isBatch = computed(() => props.selectedCount > 0)
const categoryOptions = computed(() => props.categories
  .filter((item) => item.id)
  .map((item) => ({
    label: `${getMediaCategoryPath(item, props.categories)}${item.description ? ` - ${item.description}` : ''}`,
    value: item.id,
    vault: item.accessMode === 'vault' || item.builtinKey === 'vault',
    name: item.name
  })))
const destination = computed(() => categoryOptions.value.find((item) => item.value === targetCategory.value))
const publishing = computed(() => Boolean(destination.value && !destination.value.vault && props.vaultIds.length))
const confirmed = ref(false)

// 目标或实际文件集合变化后必须重新确认，不能沿用上次选择。
watch(() => [props.open, targetCategory.value, props.vaultIds.join(',')], () => { confirmed.value = false })

watch(
  () => [props.open, props.record, props.selectedCount],
  ([visible, record, selectedCount]) => {
    if (!visible) {
      targetCategory.value = undefined
      return
    }

    const matches = props.categories.filter((item) => item.name === record?.category)
    targetCategory.value = selectedCount > 0 ? undefined : record?.categoryId || (matches.length === 1 ? matches[0].id : undefined)
  },
  { immediate: true }
)

function handleCancel() {
  emit('update:open', false)
}

function handleSubmit() {
  if (!targetCategory.value) {
    message.warning('请选择目标资源分类')
    return
  }

  const selectedCategory = destination.value
  if (!selectedCategory) return message.warning('目标分类已失效，请重新选择')
  if (publishing.value && !confirmed.value) return message.warning('请先确认移出密码箱后公开')
  emit('submit', {
    id: selectedCategory.value,
    name: selectedCategory.name,
    ...(publishing.value ? { confirmedVaultIds: [...props.vaultIds] } : {})
  })
}
</script>

<style scoped>
.media-category-move {
  max-height: min(60vh, 460px);
  overflow-y: auto;
  padding-right: 2px;
  scrollbar-width: none;
}

.media-category-move::-webkit-scrollbar {
  display: none;
}

.media-category-move__context {
  display: grid;
  gap: 4px;
  margin-bottom: 18px;
  padding: 12px 14px;
  border: 1px solid var(--console-border);
  border-radius: 8px;
  background: var(--console-surface-muted);
}

.media-category-move__context span,
.media-category-move__note {
  color: var(--console-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.media-category-move__context strong {
  color: var(--console-text);
  font-size: 14px;
  overflow-wrap: anywhere;
}

.media-category-move__note {
  margin: 0;
}

.media-category-move__confirm {
  margin-top: 12px;
}
</style>
