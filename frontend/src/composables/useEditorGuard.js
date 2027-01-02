import { Modal } from 'ant-design-vue'
import { useUnsavedChanges } from './useAdminUi'

/**
 * 让表单弹窗沿用控制台的标签和离开保护。敏感字段只保留在组件内存中。
 * @param {object} form 正在编辑的表单
 * @param {Function} active 是否打开
 * @param {Function} busy 是否正在提交
 * @param {Function} dismiss 确认后关闭
 * @returns {object} 登记基准和请求关闭的方法，取消时保留输入。
 */
export function useEditorGuard(form, active, busy, dismiss) {
  const { isDirty, markClean } = useUnsavedChanges({ enabled: active, getSnapshot: () => form })
  function requestClose() {
    if (busy()) return
    if (!isDirty.value) return dismiss()
    Modal.confirm({
      title: '放弃未保存的修改？', okText: '放弃修改', cancelText: '继续编辑',
      onOk: () => { if (!busy()) dismiss() }
    })
  }
  return { markClean, requestClose, isDirty }
}
