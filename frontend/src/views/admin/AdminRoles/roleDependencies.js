/**
 * 在保存前提示组合使用的影响，不自动扩大勾选范围。
 * @param {string[]} paths 已选择的页面
 * @returns {string[]} 关联功能说明，独立可用时为空。
 */
export function dependencyHints(paths) {
  const has = key => paths.includes('/console/' + key)
  const hints = []
  if (['resume-templates', 'resume-interviews', 'resume-exports'].some(has) && !has('resumes')) {
    hints.push('未选简历列表时可以预览模板和查看关联选项，编辑简历、应用模板需另开简历列表。')
  }
  if (['daily', 'weekly', 'monthly', 'attendance'].some(key => has('work-journal/' + key)) && !has('work-journal/employments')) {
    hints.push('没有工作经历的新成员需要先开通工作经历，才能登记岗位和考勤规则。')
  }
  if ((has('ledger/overview') || has('ledger/monthly')) && !has('ledger/entries') && !has('ledger/daily')) {
    hints.push('成员首次建账需要流水明细或日表格。')
  }
  if (has('manage/users') && !has('manage/roles')) hints.push('未选角色管理时会隐藏角色筛选。')
  if (has('manage/articles') && !has('manage/media')) hints.push('可选择已有分类和标签，媒体后台素材选择需额外授权。')
  if (has('question-bank/questions') || has('question-bank/papers')) hints.push('题目库与试卷库包含公共内容维护操作，学习成员只需练习和复习功能。')
  return hints
}
