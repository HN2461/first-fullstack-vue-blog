import { reactive, ref } from 'vue'
import { useUnsavedChanges } from './useAdminUi'

const copy = value => JSON.parse(JSON.stringify(value))
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)

/**
 * 为分组表单保留独立草稿。保存或外部快捷操作只确认对应字段。
 * @param {object} groups 页签与可写字段的映射，未登记的字段不提交
 * @param {object} initial 已标准化的表单初值
 * @returns {object} 表单、变更提取、回填及重置方法。初始化完成前不会触发离开提示。
 */
export function useSettingsDraft(groups, initial) {
  const form = reactive(copy(initial))
  const baseline = ref(copy(initial))
  const keys = Object.values(groups).flat()
  const { markClean } = useUnsavedChanges({
    getSnapshot: () => form,
    content: '还有未保存的设置，离开会丢弃这些修改。'
  })

  function load(data) {
    for (const key of keys) form[key] = copy(data[key])
    baseline.value = copy(form)
    markClean()
  }

  function changes(section) {
    const changed = (groups[section] || []).filter(key => !same(form[key], baseline.value[key]))
    return copy(Object.fromEntries(changed.map(key => [key, form[key]])))
  }

  function reset(section) {
    for (const key of groups[section] || []) form[key] = copy(baseline.value[key])
  }

  function accept(sent, saved) {
    for (const key of Object.keys(sent)) {
      if (!keys.includes(key)) continue
      // 请求期间可能已有新的输入，保留它供下一次保存。
      if (same(form[key], sent[key])) form[key] = copy(saved[key])
      baseline.value[key] = copy(saved[key])
    }
    markClean(baseline.value)
  }

  function syncExternal(key, value, merge = (_, next) => next) {
    if (!keys.includes(key)) return
    // 快捷入口允许对复合字段做局部合并，避免清掉同一组里的其他草稿。
    form[key] = copy(merge(form[key], value))
    baseline.value[key] = copy(merge(baseline.value[key], value))
    markClean(baseline.value)
  }

  return { form, load, changes, reset, accept, syncExternal }
}
