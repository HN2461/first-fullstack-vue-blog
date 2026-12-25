import { expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AntDesignVueResolver } from 'unplugin-vue-components/resolvers'
import * as components from 'ant-design-vue/es'
import * as datePicker from 'ant-design-vue/es/date-picker/dayjs'
import * as calendar from 'ant-design-vue/es/calendar/dayjs'
import { checkChunkSizes, createAssetGraph } from './auditFrontendBuild'

it('取消全量安装后，所有模板中的 Ant Design Vue 控件都有可解析的导出', async () => {
  const resolver = AntDesignVueResolver({ importStyle: false })
  const exports = {
    'ant-design-vue/es': components,
    'ant-design-vue/es/date-picker/dayjs': datePicker,
    'ant-design-vue/es/calendar/dayjs': calendar
  }
  const names = new Set()
  for (const file of readdirSync('src', { recursive: true })) {
    if (!file.endsWith('.vue')) continue
    const source = readFileSync(join('src', file), 'utf8')
    for (const [, tag] of source.matchAll(/<(a-[a-z0-9-]+)\b/g)) {
      names.add(tag.replace(/(?:^|-)([a-z])/g, (_, letter) => letter.toUpperCase()))
    }
  }
  expect(names.has('AConfigProvider')).toBe(true)
  for (const name of names) {
    const resolved = await resolver.resolve(name)
    expect(resolved, name).toBeTruthy()
    const module = exports[resolved.from]
    expect(module, resolved.from).toBeTruthy()
    expect(module[resolved.name || 'default'], name).toBeTruthy()
  }
})

it('入口和页面共用依赖去重，延后模块不计入跳转预算，CSS 计入', () => {
  const files = createAssetGraph({
    app: { file: 'index.js', imports: ['core'], dynamicImports: ['page'] },
    page: { file: 'page.js', imports: ['core'], css: ['page.css'], dynamicImports: ['preview'] },
    preview: { file: 'preview.js' },
    core: { file: 'core.js' }
  })
  expect([...files('app', 'page')]).toEqual(['index.js', 'core.js', 'page.js', 'page.css'])
})

it('缺失的静态、动态依赖与循环分块都会阻止构建通过', () => {
  expect(() => createAssetGraph({ page: { file: 'p.js', imports: ['missing'] } })).toThrow('缺少模块')
  expect(() => createAssetGraph({ page: { file: 'p.js', dynamicImports: ['missing'] } })).toThrow('缺少动态')
  expect(() => createAssetGraph({ page: { file: 'p.js', imports: ['page'] } })).toThrow('循环')
})

it('仅允许已知异步模块在独立预算内超过 500 kB，其他分块和提前加载一律拦截', () => {
  const excel = { 'node_modules/exceljs/dist/exceljs.min.js': { file: 'excel.js' } }
  const empty = new Set()
  expect(checkChunkSizes(excel, empty, () => 930000)).toEqual(['ExcelJS 930 kB'])
  expect(() => checkChunkSizes(excel, empty, () => 960001)).toThrow('超出')
  expect(() => checkChunkSizes(excel, new Set(['excel.js']), () => 930000)).toThrow('超出')
  expect(() => checkChunkSizes({ a: { file: 'new.js' } }, empty, () => 500001)).toThrow('超出')
})
