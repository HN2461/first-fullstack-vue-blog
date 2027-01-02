<template>
  <a-modal
    :open="open && books.length > 0"
    :width="680"
    :footer="null"
    :body-style="{ maxHeight: '68vh', overflow: 'hidden' }"
    :closable="!busy"
    :mask-closable="!busy"
    :keyboard="!busy"
    destroy-on-close
    @cancel="close"
  >
    <template #title>
      账本管理
      <a-popover placement="bottomLeft">
        <template #content>
          <div class="book-help">
            <p>新账本排在首位。拖动或使用箭头调整顺序，修改后自动保存。</p>
            <p>在全部账本下记账或导入时，默认选择首位账本。</p>
            <p>归档后仍可查询，收支计入全部账本。恢复后排在使用中列表末尾。</p>
          </div>
        </template>
        <a-button type="text" size="small" aria-label="查看账本排序与归档说明">
          <template #icon><QuestionCircleOutlined /></template>
        </a-button>
      </a-popover>
    </template>
    <div class="book-manager" :aria-busy="busy">
      <div class="book-tools">
        <a-input v-model:value="search" placeholder="搜索账本名称" allow-clear :disabled="busy">
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-button type="primary" :disabled="busy" @click="edit()">新建账本</a-button>
      </div>
      <div class="book-list">
        <a-empty v-if="!visibleActive.length && !archived.length" description="没有匹配的账本">
          <a-button type="link" @click="search = ''">清除搜索</a-button>
        </a-empty>
        <template v-else>
          <div class="book-group">使用中（{{ visibleActive.length }}）</div>
          <div v-if="!active.length" class="book-hint">暂无使用中的账本，可新建或展开下方列表恢复账本。</div>
          <div ref="listRef">
            <div v-for="{ book, index } in visibleActive" :key="book.id" class="book-row">
              <span
                class="book-grip"
                :class="{ 'is-disabled': !canDrag }"
                :title="keyword ? '清除搜索后可拖动排序' : '拖动排序'"
              ><HolderOutlined /></span>
              <div class="book-info">
                <strong>{{ book.name }}</strong>
                <a-tag v-if="book.id === active[0]?.id" color="blue" :bordered="false">首选</a-tag>
                <small v-if="book.description">{{ book.description }}</small>
              </div>
              <div class="book-actions">
                <a-tooltip v-for="action in moves" :key="action.label" :title="action.label">
                  <a-button
                    type="text"
                    :aria-label="action.label"
                    :disabled="busy || !active[action.target(index)] || action.target(index) === index"
                    @click="move(index, action.target(index))"
                  >
                    <template #icon><component :is="action.icon" /></template>
                  </a-button>
                </a-tooltip>
                <a-button size="small" type="link" :disabled="busy" @click="edit(book)">编辑</a-button>
                <a-popconfirm
                  :title="'归档「' + book.name + '」后只能查看历史收支，确定归档吗？'"
                  ok-text="归档"
                  cancel-text="取消"
                  :disabled="busy"
                  @confirm="changeStatus(book, 'archived')"
                >
                  <a-button size="small" type="link" :disabled="busy">归档</a-button>
                </a-popconfirm>
              </div>
            </div>
          </div>
          <template v-if="archived.length">
            <button
              class="book-group book-toggle"
              type="button"
              :aria-expanded="showArchived"
              @click="showArchived = !showArchived"
            >
              <DownOutlined v-if="showArchived" /><RightOutlined v-else />
              已归档（{{ archived.length }}）
            </button>
            <div v-if="showArchived">
              <div v-for="book in archived" :key="book.id" class="book-row">
                <div class="book-info">
                  <strong>{{ book.name }}</strong>
                  <small v-if="book.description">{{ book.description }}</small>
                </div>
                <div class="book-actions">
                  <a-button size="small" type="link" :disabled="busy" @click="edit(book)">编辑</a-button>
                  <a-button size="small" type="link" :disabled="busy" @click="changeStatus(book, 'active')">恢复</a-button>
                </div>
              </div>
            </div>
          </template>
        </template>
      </div>
    </div>
  </a-modal>

  <a-modal
    :open="editorOpen"
    :title="editing ? '编辑账本' : '新建账本'"
    :confirm-loading="busy"
    :body-style="{ maxHeight: '68vh', overflowY: 'auto' }"
    :closable="!busy"
    :mask-closable="!busy"
    :keyboard="!busy"
    @cancel="cancelEdit"
    @ok="save"
  >
    <a-form layout="vertical">
      <a-form-item label="账本名称" required>
        <a-input v-model:value="form.name" maxlength="60" show-count placeholder="例如：杭漂、杭州工作期｜公司名称" />
      </a-form-item>
      <a-form-item label="说明">
        <a-textarea v-model:value="form.description" maxlength="240" show-count :rows="3" />
      </a-form-item>
      <a-form-item v-if="editing" label="状态">
        <a-select v-model:value="form.status" :options="statusOptions" show-search option-filter-prop="label" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  ArrowDownOutlined, ArrowUpOutlined, DownOutlined, HolderOutlined,
  QuestionCircleOutlined, RightOutlined, SearchOutlined, VerticalAlignTopOutlined
} from '@ant-design/icons-vue'
import Sortable from 'sortablejs'
import { createLedgerBook, reorderLedgerBooks, updateLedgerBook } from '@/services/ledger'
import { moveBook } from './ledgerBooks'

const props = defineProps({
  open: Boolean,
  refreshing: Boolean,
  books: { type: Array, required: true }
})

const emit = defineEmits(['update:open', 'changed', 'reordered'])
const saving = ref(false)
const busy = computed(() => saving.value || props.refreshing)
const listRef = ref(null)
const search = ref('')
const keyword = computed(() => search.value.trim().toLowerCase())
const matches = (book) => book.name.toLowerCase().includes(keyword.value)
const active = computed(() => props.books.filter((book) => book.status === 'active'))
// 在搜索结果内操作仍以完整列表的位置为准，不把首条匹配误认成首选。
const visibleActive = computed(() => active.value.map((book, index) => ({ book, index }))
  .filter(({ book }) => matches(book)))
const archived = computed(() => props.books.filter((book) => book.status === 'archived' && matches(book)))
const showArchived = ref(false)
watch(keyword, (value) => { showArchived.value = Boolean(value) })
const canDrag = computed(() => !busy.value && !keyword.value && active.value.length > 1)
const editorOpen = ref(false)
const editing = ref(null)
const form = reactive({ name: '', description: '', status: 'active' })
const statusOptions = [
  { label: '使用中', value: 'active' },
  { label: '已归档', value: 'archived' }
]

const moves = [
  { label: '移到首位', icon: VerticalAlignTopOutlined, target: () => 0 },
  { label: '上移', icon: ArrowUpOutlined, target: (index) => index - 1 },
  { label: '下移', icon: ArrowDownOutlined, target: (index) => index + 1 }
]

watch(() => props.open, (open) => {
  if (!open) return
  search.value = ''
  showArchived.value = false
  if (!props.books.length) edit()
})

watch([listRef, canDrag], ([list, enabled], _, onCleanup) => {
  if (!list || !enabled) return
  const sortable = Sortable.create(list, {
    handle: '.book-grip',
    ghostClass: 'book-ghost',
    onEnd({ oldIndex, newIndex, item }) {
      if (oldIndex === newIndex) return
      // 还原 Sortable 直接改过的节点，交给 Vue 根据服务端结果重排。失败时列表仍与数据一致。
      item.remove()
      list.insertBefore(item, list.children[oldIndex] || null)
      move(oldIndex, newIndex)
    }
  })
  onCleanup(() => sortable.destroy())
}, { flush: 'post' })

function close() {
  if (!busy.value) emit('update:open', false)
}

function edit(book = null) {
  editing.value = book
  form.name = book?.name || ''
  form.description = book?.description || ''
  form.status = book?.status || 'active'
  editorOpen.value = true
}

function cancelEdit() {
  if (busy.value) return
  editorOpen.value = false
  if (!props.books.length) close()
}

async function move(from, to) {
  if (busy.value) return
  const ids = active.value.map((book) => book.id)
  const next = moveBook(ids, from, to)
  if (next === ids) return
  saving.value = true
  try {
    emit('reordered', await reorderLedgerBooks(ids, next))
    message.success('账本顺序已保存')
  } catch (error) {
    message.error(error.message || '排序保存失败')
    emit('changed')
  } finally {
    saving.value = false
  }
}

async function changeStatus(book, status) {
  if (busy.value) return
  saving.value = true
  try {
    const saved = await updateLedgerBook(book.id, { status })
    emit('changed', saved)
    message.success(status === 'active' ? '账本已恢复' : '账本已归档')
  } catch (error) {
    message.error(error.message || '更新账本状态失败')
  } finally {
    saving.value = false
  }
}

async function save() {
  if (busy.value) return
  if (!form.name.trim()) return message.warning('请输入账本名称')
  saving.value = true
  try {
    const payload = { name: form.name.trim(), description: form.description }
    if (editing.value && form.status !== editing.value.status) payload.status = form.status
    const saved = editing.value
      ? await updateLedgerBook(editing.value.id, payload)
      : await createLedgerBook(payload)
    editorOpen.value = false
    emit('changed', saved, !editing.value)
    if (!editing.value) emit('update:open', false)
    message.success(editing.value ? '账本已更新' : '账本已创建')
  } catch (error) {
    message.error(error.message || '账本保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.book-manager {
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: min(68vh, calc(100dvh - var(--console-modal-top-gap) - var(--console-modal-bottom-gap) - 96px));
}

.book-tools, .book-row, .book-actions, .book-toggle {
  display: flex;
  align-items: center;
}

.book-tools {
  gap: 12px;
  padding-bottom: 8px;
}

.book-list {
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}

.book-group {
  color: var(--console-text-secondary);
  padding: 10px 0;
  font-weight: 600;
  font-size: 13px;
}

.book-toggle {
  width: 100%;
  gap: 6px;
  cursor: pointer;
  border: 0;
  background: transparent;
}

.book-row {
  gap: 8px;
  padding: 12px 0;
  border-bottom: 1px solid var(--console-border);
}

.book-grip {
  color: var(--console-text-secondary);
  cursor: grab;
  padding: 6px 3px;
  touch-action: none;
}

.book-grip.is-disabled {
  opacity: 0.4;
  cursor: default;
  touch-action: auto;
}

.book-ghost {
  background: var(--console-surface-hover);
}

.book-info {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--console-text);
}

.book-info strong {
  margin-right: 8px;
}

.book-info small, .book-hint {
  display: block;
  margin-top: 3px;
  color: var(--console-text-secondary);
  font-size: 12px;
}

.book-help {
  max-width: min(300px, calc(100vw - 72px));
}

.book-help p {
  margin: 0;
}

.book-help p + p {
  margin-top: 6px;
}

@media (max-width: 560px) {
  .book-row {
    flex-wrap: wrap;
  }

  .book-actions {
    flex-basis: 100%;
    justify-content: flex-end;
  }

  .book-actions :deep(.ant-btn) {
    min-height: 32px;
  }

  .book-grip {
    display: none;
  }
}
</style>
