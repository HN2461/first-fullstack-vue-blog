<template>
  <a-form layout="vertical" class="portal-settings">
    <div class="portal-settings__line">
      <strong>电脑端登录与注册</strong>
      <a-radio-group v-model:value="language" size="small" button-style="solid">
        <a-radio-button value="zh">中文</a-radio-button>
        <a-radio-button value="en">English</a-radio-button>
      </a-radio-group>
    </div>
    <a-row :gutter="16">
      <a-col v-for="item in titles" :key="item.key" :xs="24" :md="12">
        <a-form-item :label="item.label">
          <a-input v-model:value="display[item.key + suffix]" :maxlength="suffix ? 48 : 24"
                   :placeholder="suffix ? '留空沿用中文' : '留空则隐藏标题'" allow-clear />
        </a-form-item>
      </a-col>
    </a-row>
    <div class="portal-settings__switches">
      <label>功能介绍 <a-switch v-model:checked="display.showFeatures" aria-label="功能介绍" /></label>
      <label>内容统计 <a-switch v-model:checked="display.showAuthStats" aria-label="登录注册页内容统计" /></label>
    </div>
    <template v-if="display.showFeatures">
      <div v-for="(feature, index) in display.features" :key="index" class="intro-row">
        <a-select v-model:value="feature.icon" aria-label="功能图标" show-search option-filter-prop="label">
          <a-select-option v-for="icon in introductionIcons" :key="icon.value" :value="icon.value" :label="icon.label">
            <component :is="icon.component" /> {{ icon.label }}
          </a-select-option>
        </a-select>
        <a-input v-model:value="feature['title' + suffix]" aria-label="功能标题" :maxlength="suffix ? 36 : 16"
                 :placeholder="suffix ? feature.title : '功能标题'" />
        <a-input v-model:value="feature['detail' + suffix]" aria-label="功能介绍文字" :maxlength="suffix ? 90 : 40"
                 :placeholder="suffix ? feature.detail : '简短说明（可留空）'" />
        <a-space :size="0">
          <a-tooltip title="上移"><a-button type="text" aria-label="上移" :disabled="!index" @click="move(index, -1)"><ArrowUpOutlined /></a-button></a-tooltip>
          <a-tooltip title="下移"><a-button type="text" aria-label="下移" :disabled="index === display.features.length - 1" @click="move(index, 1)"><ArrowDownOutlined /></a-button></a-tooltip>
          <a-tooltip title="移除"><a-button type="text" aria-label="移除" danger @click="display.features.splice(index, 1)"><DeleteOutlined /></a-button></a-tooltip>
        </a-space>
      </div>
      <a-button v-if="display.features.length < 4" type="dashed" @click="addFeature">添加介绍</a-button>
      <small>登录和注册共用这组文字，最多四项。居中布局和手机端不显示介绍区。修改介绍不会调整菜单和授权。</small>
    </template>
    <a-divider />
    <div class="portal-settings__line">
      <strong>经典首页</strong>
      <label>内容统计 <a-switch v-model:checked="display.showHomeStats" aria-label="经典首页内容统计" /></label>
    </div>
    <a-row :gutter="16">
      <a-col :xs="24" :md="12">
        <a-form-item label="首页标签"><a-input v-model:value="display.homeLabel" :maxlength="20" placeholder="留空则隐藏" allow-clear /></a-form-item>
      </a-col>
      <a-col v-for="item in limits" :key="item.key" :xs="12" :md="6">
        <a-form-item :label="item.label">
          <a-input-number v-model:value="display[item.key]" :min="0" :max="24" :precision="0" addon-after="篇" />
        </a-form-item>
      </a-col>
    </a-row>
    <small>篇数设为 0 可隐藏对应栏目。展览首页仍按「外观与展示」中的作品设置播放。</small>
    <a-form-item label="首页和认证页的统计范围">
      <a-radio-group v-model:value="display.statsScope">
        <a-radio value="site">全站内容规模</a-radio>
        <a-radio value="readable">仅当前可读内容</a-radio>
      </a-radio-group>
    </a-form-item>
    <a-button @click="reset">恢复本页预设</a-button>
  </a-form>
</template>

<script setup>
import { computed, ref } from 'vue'
import { ArrowUpOutlined, ArrowDownOutlined, DeleteOutlined } from '@ant-design/icons-vue'
import { introductionIcons } from '@/composables/usePortalDisplay'
import { DEFAULT_PORTAL_DISPLAY } from '@/utils/siteProfile'

const props = defineProps({ value: { type: Object, required: true } })
const emit = defineEmits(['update:value'])
const display = computed(() => props.value)
const language = ref('zh')
const suffix = computed(() => language.value === 'en' ? 'En' : '')
const titles = [{ key: 'loginTitle', label: '登录介绍标题' }, { key: 'registerTitle', label: '注册介绍标题' }]
const limits = [{ key: 'recentLimit', label: '最近发布' }, { key: 'recommendedLimit', label: '推荐文章' }]

function addFeature() {
  language.value = 'zh'
  display.value.features.push({ icon: 'book', title: '', detail: '', titleEn: '', detailEn: '' })
}

function move(index, step) {
  const rows = display.value.features
  rows.splice(index + step, 0, rows.splice(index, 1)[0])
}

function reset() {
  // 仅替换草稿，保留本组放弃修改的能力。
  emit('update:value', JSON.parse(JSON.stringify(DEFAULT_PORTAL_DISPLAY)))
}
</script>

<style scoped>
.portal-settings__line,
.portal-settings__switches,
.portal-settings label {
  display: flex;
  align-items: center;
  gap: 12px;
}
.portal-settings__line,
.portal-settings__switches {
  flex-wrap: wrap;
  margin-bottom: 16px;
  color: var(--console-text);
}
.portal-settings__line { justify-content: space-between; }
.portal-settings__switches { gap: 24px; }
.intro-row {
  display: grid;
  grid-template-columns: 108px minmax(110px, 1fr) minmax(170px, 2fr) auto;
  gap: 8px;
  margin-bottom: 10px;
}
.portal-settings small {
  display: block;
  margin: 10px 0 18px;
  color: var(--console-text-secondary);
  font-size: 13px;
}
@media (max-width: 920px) {
  .intro-row { grid-template-columns: 105px minmax(0, 1fr); }
  .intro-row > :nth-child(3) { grid-column: 1 / -1; }
  .intro-row > :last-child { grid-column: 2; justify-self: end; }
}
</style>
