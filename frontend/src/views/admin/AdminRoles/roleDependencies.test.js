import { expect, it } from 'vitest'
import { dependencyHints } from './roleDependencies'

it('开通关联功能前给出提示，勾选不会被自动扩大', () => {
  const selected = ['/console/ledger/monthly', '/console/resume-templates', '/console/work-journal/weekly']
  expect(dependencyHints(selected)).toHaveLength(3)
  expect(selected).toHaveLength(3)
  expect(dependencyHints([...selected, '/console/ledger/daily', '/console/resumes', '/console/work-journal/employments'])).toEqual([])
})
