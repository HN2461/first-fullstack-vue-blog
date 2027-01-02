import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import ResumeEditor from './ResumeEditor.vue'
import { getResume, updateResume } from '@/services/resume'
import { createDraftResume } from './resumeHelpers'

const mocks = vi.hoisted(() => ({
  route: { name: 'ConsoleResumeEditor', query: { id: 'a' } },
  router: { currentRoute: { value: {} }, afterEach: vi.fn(), replace: vi.fn() }
}))
vi.mock('vue', async original => ({
  ...await original(),
  useSSRContext: () => ({ modules: new Set() }),
  onMounted: vi.fn(), onUnmounted: vi.fn(), onBeforeUnmount: vi.fn()
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route, useRouter: () => mocks.router,
  onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn()
}))
vi.mock('@/stores/consoleTabs', () => ({ useConsoleTabsStore: () => ({ setDirty: vi.fn() }) }))
vi.mock('@/services/resume', () => ({ getResume: vi.fn(), updateResume: vi.fn() }))
vi.mock('ant-design-vue', async original => ({ ...await original(), message: { error: vi.fn(), warning: vi.fn() } }))

let scope, editor
beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  scope = effectScope()
  editor = scope.run(() => ResumeEditor.setup({}, { expose: vi.fn() }))
  getResume.mockResolvedValue({ ...createDraftResume(), id: 'a', title: '旧内容', version: 1 })
  await editor.loadResume()
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

it('确认已提交的快照，继续串行保存请求期间新输入的内容', async () => {
  const first = Promise.withResolvers()
  updateResume.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ version: 3 })
  editor.resume.title = '第一稿'
  await vi.advanceTimersByTimeAsync(1000)
  editor.resume.title = '第二稿'
  expect(updateResume).toHaveBeenCalledTimes(1)
  first.resolve({ title: '第一稿', version: 2 })
  await vi.advanceTimersByTimeAsync(1)
  expect(updateResume.mock.calls.map(([, data]) => [data.title, data.version])).toEqual([['第一稿', 1], ['第二稿', 2]])
  expect(editor.resume.title).toBe('第二稿')
  expect(editor.isDirty.value).toBe(false)
})

it('版本冲突不清空脏状态，切换后迟到的保存不能确认新文档', async () => {
  updateResume.mockRejectedValueOnce(new Error('版本冲突'))
  editor.resume.title = '保留输入'
  await editor.saveNow()
  expect(editor.isDirty.value).toBe(true)
  const pending = Promise.withResolvers()
  updateResume.mockReturnValueOnce(pending.promise)
  const request = editor.saveNow()
  getResume.mockResolvedValueOnce({ ...createDraftResume(), id: 'b', title: '另一份', version: 5 })
  await editor.loadResume()
  pending.resolve({ version: 2 })
  await request
  expect(editor.resume).toMatchObject({ id: 'b', title: '另一份', version: 5 })
  expect(editor.isDirty.value).toBe(false)
})
