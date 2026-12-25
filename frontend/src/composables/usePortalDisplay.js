import { computed } from 'vue'
import {
  ReadOutlined, HistoryOutlined, StarOutlined, CommentOutlined,
  FolderOutlined, CalendarOutlined, FormOutlined, ToolOutlined
} from '@ant-design/icons-vue'
import { useSiteStore } from '@/stores/site'
import { DEFAULT_PORTAL_DISPLAY } from '@/utils/siteProfile'

export const introductionIcons = [
  ['book', '阅读', ReadOutlined], ['history', '历史', HistoryOutlined],
  ['star', '收藏', StarOutlined], ['message', '讨论', CommentOutlined],
  ['files', '文件', FolderOutlined], ['calendar', '日历', CalendarOutlined],
  ['note', '记录', FormOutlined], ['tools', '工具', ToolOutlined]
].map(([value, label, component]) => ({ value, label, component }))

/**
 * 组合认证页的公开介绍。只解析内置图标，不从个人菜单推断对外展示的内容。
 * @param {'login'|'register'} page 认证页面
 * @param {import('vue').Ref<string>} lang 当前界面语言
 * @returns {object} 标题、可见功能和统计开关。英文未填时沿用中文，允许主动隐藏。
 */
export function usePortalDisplay(page, lang) {
  const site = useSiteStore()
  const display = computed(() => site.profile?.portalDisplay || DEFAULT_PORTAL_DISPLAY)
  const localized = (row, key) => (lang.value === 'en' && row[key + 'En']) || row[key]
  const heading = computed(() => localized(display.value, page + 'Title'))
  const showStats = computed(() => display.value.showAuthStats)
  const featureItems = computed(() => display.value.showFeatures ? display.value.features.map(item => ({
    icon: introductionIcons.find(option => option.value === item.icon)?.component || ReadOutlined,
    title: localized(item, 'title'),
    desc: localized(item, 'detail')
  })) : [])
  return { heading, featureItems, showStats }
}
