<template>
  <a-modal
    :open="open"
    :title="report?.id ? `编辑${reportLabel}` : `${reportLabel}草稿`"
    :width="980"
    :body-style="{ maxHeight: '70vh', overflowY: 'auto' }"
    wrap-class-name="work-journal-dialog"
    @cancel="requestClose"
  >
    <div class="work-report-editor" :inert="saving || refreshing">
      <div class="work-report-editor__meta">
        <a-form-item label="报告标题">
          <a-input v-model:value="form.title" :maxlength="160" />
        </a-form-item>
        <div class="work-report-editor__range">
          <span>{{ report?.company }}</span>
          <span>{{ report?.fromDate }} 至 {{ report?.toDate }}</span>
          <a-tag :color="form.status === 'final' ? 'green' : 'default'" :bordered="false">{{ form.status === 'final' ? '已定稿' : '草稿' }}</a-tag>
          <a-tag v-if="report?.sourceStatus !== 'current' && !report?.sourceTracked" :bordered="false">旧报告来源待核对</a-tag>
          <a-tag v-else-if="report?.sourceStatus === 'changed'" color="orange" :bordered="false">日报来源有变化</a-tag>
          <a-popconfirm
            v-if="form.status === 'draft' && report?.sourceStatus !== 'current'"
            title="按最新日报更新这篇草稿？"
            :description="report?.sourceTracked ? '系统会重建自动整理内容，并保留“手动补充”章节。' : '旧报告没有来源正文快照。更新后会把当前正文保留在“手动补充”章节，请检查是否有重复内容。'"
            ok-text="更新并检查"
            cancel-text="取消"
            @confirm="refreshDraft"
          >
            <a-button size="small" :loading="refreshing">更新日报来源</a-button>
          </a-popconfirm>
        </div>
      </div>
      <a-alert
        v-if="report?.sourceStatus === 'changed' || report?.sourceStatus === 'untracked'"
        type="warning"
        show-icon
        :message="form.status === 'final' ? '这篇报告已经定稿。重新打开为草稿后，才可以更新来源并保留手动补充内容。' : !report?.sourceTracked ? '这篇旧报告没有日报来源快照，无法识别已修改的日报。更新时会将当前正文保留在“手动补充”章节。' : sourceChangeMessage"
        class="work-report-editor__source-alert"
      />
      <MdEditor
        v-model="form.contentMarkdown"
        class="work-report-editor__markdown"
        :theme="appStore.isDark ? 'dark' : 'light'"
        language="zh-CN"
        preview-theme="github"
        code-theme="atom"
        :toolbars="toolbars"
        :footers="[]"
        :no-upload-img="true"
      />
    </div>
    <template #footer>
      <div class="work-report-editor__actions">
        <a-button :loading="saving" @click="save('draft')">保存草稿</a-button>
        <a-button type="primary" :loading="saving" :disabled="!form.contentMarkdown.trim()" @click="save(form.status === 'final' ? 'draft' : 'final')">
          {{ form.status === 'final' ? '重新打开为草稿' : '保存并定稿' }}
        </a-button>
      </div>
    </template>
  </a-modal>
</template>

<script setup>
import { useEditorGuard } from '@/composables/useEditorGuard'
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { useAppStore } from '@/stores/app'
import { updateWorkReport } from '@/services/workJournal'
import 'md-editor-v3/lib/style.css'

const MdEditor = defineAsyncComponent(() => import('md-editor-v3').then((module) => module.MdEditor))
const toolbars = ['bold', 'italic', '-', 'title', 'quote', 'unorderedList', 'orderedList', 'task', '-', 'code', 'link', 'table', '-', 'revoke', 'next', 'fullscreen']
const props = defineProps({
  open: { type: Boolean, default: false },
  report: { type: Object, default: null },
  period: { type: String, default: 'week' },
  refreshing: { type: Boolean, default: false }
})
const emit = defineEmits(['update:open', 'saved', 'refresh-sources'])
const appStore = useAppStore()
const saving = ref(false)
const form = reactive({ title: '', contentMarkdown: '', status: 'draft' })
const reportLabel = computed(() => props.period === 'week' ? '周报' : '月报')
const sourceChangeMessage = computed(() => {
  const changes = props.report?.sourceChanges || {}
  return `日报来源有变化，新增 ${changes.added || 0} 篇、修改 ${changes.changed || 0} 篇、移除 ${changes.removed || 0} 篇。`
})

const { markClean, requestClose } = useEditorGuard(form, () => props.open, () => saving.value || props.refreshing, () => emit('update:open', false))

function refreshDraft() {
  if (saving.value || props.refreshing) return
  emit('refresh-sources', { title: form.title, contentMarkdown: form.contentMarkdown, version: props.report.version })
}

watch(() => [props.open, props.report], ([visible, report]) => {
  if (!visible || !report) return
  form.title = report.title
  form.contentMarkdown = report.contentMarkdown || ''
  form.status = report.status || 'draft'
  markClean()
}, { immediate: true })

async function save(status) {
  if (!props.report?.id || props.refreshing || saving.value) return
  saving.value = true
  try {
    const updated = await updateWorkReport(props.report.id, { ...form, status, version: props.report.version })
    form.status = updated.status
    message.success(status === 'final' ? `${reportLabel.value}已定稿` : `${reportLabel.value}已保存`)
    emit('saved', updated)
  } catch (error) {
    message.error(error.message || `保存${reportLabel.value}失败`)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.work-report-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.work-report-editor__meta {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) auto;
  align-items: end;
  gap: 14px;
}

.work-report-editor__meta :deep(.ant-form-item) {
  margin-bottom: 0;
}

.work-report-editor__range {
  display: flex;
  min-height: 56px;
  align-items: center;
  gap: 10px;
  color: var(--console-text-secondary, #606266);
  font-size: 12px;
}

.work-report-editor__source-alert {
  margin-bottom: 2px;
}

.work-report-editor__markdown {
  height: clamp(200px, 49dvh, 500px);
  overflow: hidden;
  border: 1px solid var(--console-border, #dcdfe6);
  border-radius: 6px;
}

.work-report-editor__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 700px) {
  .work-report-editor__meta {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .work-report-editor__range {
    min-height: 36px;
    flex-wrap: wrap;
  }
}
</style>
