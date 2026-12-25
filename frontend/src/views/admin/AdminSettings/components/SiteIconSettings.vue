<template>
  <section class="site-icons">
    <div class="site-icons__label">
      <span>站点图标</span>
      <a-tooltip title="在此单独保存，立即更新门户、控制台、账号页面、文章分享和浏览器标签。已上传图标对所有访客公开。">
        <QuestionCircleOutlined aria-label="查看站点图标说明" />
      </a-tooltip>
    </div>
    <div class="site-icons__row">
      <SiteLogo class="site-icons__current" />
      <a-button @click="openEditor">更换站点图标</a-button>
    </div>
    <a-modal :open="visible" title="站点图标" :width="620" destroy-on-close
      :body-style="{ maxHeight: 'min(62vh, 580px)', overflowY: 'auto' }"
      :mask-closable="false" :closable="!saving" :keyboard="!saving"
      :confirm-loading="saving" :ok-button-props="{ disabled: !changed || loading || Boolean(loadError) || pickerOpen || uploading }"
      ok-text="保存图标" cancel-text="取消" :cancel-button-props="{ disabled: saving }"
      @ok="save" @cancel="requestClose">
      <a-spin v-if="loading" tip="正在读取站点图标"><div class="site-icons__wait" /></a-spin>
      <a-alert v-else-if="loadError" type="error" :message="loadError" show-icon>
        <template #action><a-button size="small" @click="load">重试</a-button></template>
      </a-alert>
      <div v-else-if="draft" class="site-icons__editor" :inert="saving || undefined">
        <div class="site-icons__previews">
          <div v-for="tone in ['light', 'dark']" :key="tone" :class="'site-icons__sample site-icons__sample--' + tone">
            <img :src="logoUrl" width="38" height="38" :alt="tone === 'light' ? '浅色预览' : '深色预览'">
            <span>{{ site.profile.brandName }}</span>
          </div>
          <div class="site-icons__sample site-icons__sample--tab">
            <img :src="faviconUrl" width="16" height="16" alt="浏览器标签预览">
            <span>{{ site.siteTitle }}</span>
          </div>
        </div>
        <div v-for="slot in slots" :key="slot.key" class="site-icons__field">
          <div class="site-icons__row">
            <strong>{{ slot.label }}</strong>
            <a-checkbox v-if="slot.key === 'favicon'" :disabled="uploading" :checked="!draft.favicon" @change="followLogo($event.target.checked)">
              跟随网站图标
            </a-checkbox>
          </div>
          <template v-if="draft[slot.key]">
            <div class="site-icons__row">
              <a-radio-group :disabled="uploading" :value="draft[slot.key].builtin" @change="setBuiltin(slot.key, $event.target.value)">
                <a-radio-button value="pages">蓝色书页</a-radio-button>
                <a-radio-button value="book">经典书本</a-radio-button>
              </a-radio-group>
              <a-button :disabled="uploading" @click="openPicker(slot.key)">选择公开素材</a-button>
              <ResourceUpload scene="site-icon" accept="image/png,image/jpeg,image/webp,image/gif"
                button-text="上传公开图片" :show-list="false" :disabled="saving || pickerOpen || uploading"
                @uploading="uploading = $event" @uploaded="select(slot.key, $event)" />
            </div>
            <small v-if="draft[slot.key].mediaId">已选自定义图片</small>
          </template>
        </div>
        <div class="site-icons__row">
          <small>建议使用正方形透明 PNG，保存后全站公开展示。</small>
          <a-button type="link" size="small" :disabled="uploading" @click="reset">恢复内置图标</a-button>
        </div>
        <a-alert v-if="saveError" type="error" :message="saveError" show-icon>
          <template v-if="conflict" #action><a-button size="small" :disabled="uploading" @click="reload">重新读取</a-button></template>
        </a-alert>
      </div>
      <ResourcePicker v-if="pickerOpen" v-model:open="pickerOpen" scene="site-icon" @select="select(pickerTarget, $event)" />
    </a-modal>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { message, Modal } from 'ant-design-vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import SiteLogo from '@/components/SiteLogo.vue'
import ResourcePicker from '@/components/resources/ResourcePicker.vue'
import ResourceUpload from '@/components/resources/ResourceUpload.vue'
import { useSiteStore } from '@/stores/site'
import http from '@/services/http'
import { builtinIcons } from '@/utils/siteIcons'

const endpoint = '/api/admin/settings/site-icons'
const site = useSiteStore()
const slots = [{ key: 'logo', label: '网站图标' }, { key: 'favicon', label: '浏览器标签图标' }]
const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const uploading = ref(false)
const loadError = ref('')
const saveError = ref('')
const conflict = ref(false)
const draft = ref(null)
const baseline = ref('')
const pickerOpen = ref(false)
const pickerTarget = ref('logo')
const changed = computed(() => draft.value && JSON.stringify(draft.value) !== baseline.value)
const logoUrl = computed(() => preview(draft.value.logo))
const faviconUrl = computed(() => draft.value.favicon ? preview(draft.value.favicon) : logoUrl.value)
let sequence = 0

function preview(icon) {
  return icon.mediaId ? '/api/resources/' + icon.mediaId + '/content' : builtinIcons[icon.builtin]
}

function openEditor() {
  visible.value = true
  load()
}

async function load() {
  const current = ++sequence
  loading.value = true
  loadError.value = ''
  saveError.value = ''
  conflict.value = false
  draft.value = null
  try {
    const { logo, favicon, version, missing } = await http.get(endpoint)
    if (current !== sequence) return
    // 只回传素材编号和内置选项，预览地址与可见性均由后端实时判断。
    draft.value = { logo, favicon, version }
    baseline.value = JSON.stringify(draft.value)
    if (missing) saveError.value = '已选图标不可用，请重新选择或恢复内置图标。'
  } catch (error) {
    if (current === sequence) loadError.value = error.message || '读取图标失败'
  } finally {
    if (current === sequence) loading.value = false
  }
}

function reload() {
  Modal.confirm({ title: '放弃当前图标草稿并重新读取？', okText: '重新读取', cancelText: '保留草稿', onOk: load })
}

function requestClose() {
  if (saving.value) return
  if (!changed.value && !uploading.value) return close()
  Modal.confirm({ title: '放弃尚未保存的图标修改？', okText: '放弃修改', cancelText: '继续编辑', onOk: close })
}

function close() {
  sequence++
  uploading.value = false
  pickerOpen.value = false
  visible.value = false
  draft.value = null
}

function setBuiltin(key, builtin) {
  draft.value[key] = { builtin }
}

function followLogo(follow) {
  draft.value.favicon = follow ? null : { ...draft.value.logo }
}

function openPicker(key) {
  pickerTarget.value = key
  pickerOpen.value = true
}

function select(key, file) {
  if (saving.value || !draft.value?.[key]) return
  draft.value[key] = { mediaId: file.mediaId }
}

function reset() {
  setBuiltin('logo', 'pages')
  followLogo(true)
}

async function save() {
  if (loading.value || saving.value || uploading.value || !changed.value || pickerOpen.value) return
  saving.value = true
  saveError.value = ''
  conflict.value = false
  try {
    const { logoUrl, faviconUrl } = await http.put(endpoint, draft.value)
    site.setProfile({ ...site.profile, siteIcons: { logoUrl, faviconUrl } })
    close()
    message.success('站点图标已保存')
  } catch (error) {
    conflict.value = error.code === 'SITE_ICONS_CONFLICT'
    saveError.value = error.message || '保存图标失败'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.site-icons { display: grid; gap: 8px; margin-bottom: 20px; }
.site-icons__label, .site-icons__row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.site-icons__label { font-weight: 500; color: var(--console-text); gap: 6px; }
.site-icons__label .anticon, .site-icons__editor small { color: var(--console-text-secondary); font-size: 13px; }
.site-icons__current { width: 38px; height: 38px; object-fit: contain; }
.site-icons__wait { min-height: 92px; }
.site-icons__editor { display: grid; gap: 18px; color: var(--console-text); }
.site-icons__previews { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.site-icons__sample { display: flex; align-items: center; gap: 8px; border-radius: 6px; padding: 12px; min-width: 0; }
.site-icons__sample--light { color: #303133; background: #fff; border: 1px solid #dcdfe6; }
.site-icons__sample--dark { color: #f2f6fd; background: #171e2b; border: 1px solid #334155; }
.site-icons__sample--tab { background: var(--console-surface-muted); border: 1px solid var(--console-border); }
.site-icons__sample img { flex: none; object-fit: contain; }
.site-icons__sample span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.site-icons__field { display: grid; gap: 10px; }
@media (max-width: 600px) {
  .site-icons__previews { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .site-icons__sample { padding: 8px; }
  .site-icons__sample--tab { grid-column: span 2; }
}
</style>
