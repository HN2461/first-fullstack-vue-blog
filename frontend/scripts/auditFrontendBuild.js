import { readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const ordinaryLimit = 500000
const knownDeferredChunks = [
  ['ExcelJS', 960000, key => key.endsWith('/exceljs/dist/exceljs.min.js')],
  ['Mermaid ELK', 1500000, key => /\/mermaid\/dist\/chunks\/mermaid\.core\/elk-[\w-]+\.mjs$/.test(key)],
  ['Mermaid 解析器', 660000, (key, parents) => parents.some(name => name.includes('/@mermaid-js/parser/'))],
  ['节日图标', 575000, key => key === 'src/components/festival/FestivalIcon.vue'],
  ['账本图表', 540000, (key, parents) => parents.some(name => name.endsWith('/LedgerPage/LedgerDashboard.vue'))]
]

/**
 * 沿静态依赖找出页面切换前必需的文件，动态导入仅校验目标完整性。
 * @param {object} manifest Vite 生成的模块映射
 * @returns {Function} 对给定入口去重后的文件集合，缺失引用或循环依赖会中断发布
 */
export function createAssetGraph(manifest) {
  const cache = new Map()
  const visiting = new Set()
  function visit(key) {
    if (cache.has(key)) return cache.get(key)
    const chunk = manifest[key]
    if (!chunk?.file) throw new Error('构建缺少模块 ' + key)
    if (visiting.has(key)) throw new Error('存在静态循环分块 ' + key)
    visiting.add(key)
    const files = new Set([chunk.file, ...(chunk.css || [])])
    for (const item of chunk.imports || []) {
      for (const file of visit(item)) files.add(file)
    }
    for (const item of chunk.dynamicImports || []) {
      if (!manifest[item]?.file) throw new Error('缺少动态模块 ' + item)
    }
    visiting.delete(key)
    cache.set(key, files)
    return files
  }
  for (const key of Object.keys(manifest)) visit(key)
  return (...keys) => new Set(keys.flatMap(key => [...visit(key)]))
}

/**
 * 只有确认未进入入口或路由静态依赖的已知重型功能可以使用单独预算。
 * @param {object} manifest 构建清单
 * @param {Set} required 入口及页面直接需要的文件
 * @param {Function} size 返回指定文件的字节数
 * @returns {string[]} 延时加载的已知大文件摘要，新增或超预算的大包直接阻止发布
 */
export function checkChunkSizes(manifest, required, size) {
  const summary = []
  for (const [key, { file }] of Object.entries(manifest)) {
    if (!file.endsWith('.js')) continue
    const bytes = size(file)
    if (bytes <= ordinaryLimit) continue
    const parents = Object.keys(manifest).filter(name => manifest[name].imports?.includes(key))
    const rule = knownDeferredChunks.find(([, , matches]) => matches(key, parents))
    if (!rule || required.has(file) || bytes > rule[1]) {
      throw new Error('分块超出加载预算 ' + file + '，实际 ' + bytes + ' 字节，请复核加载时机和依赖')
    }
    summary.push(rule[0] + ' ' + Math.ceil(bytes / 1000) + ' kB')
  }
  return summary
}

/**
 * 校验生产资源和常用路径，防止首屏变小却让切换菜单承担更多等待。
 * @returns {object} Vite 构建插件。校验失败抛出异常，源码清单仅供本地构建使用
 */
export function auditFrontendBuild() {
  return {
    name: 'audit-frontend-build',
    apply: 'build',
    enforce: 'post',
    writeBundle({ dir }) {
      const path = join(dir, '.vite/manifest.json')
      const manifest = JSON.parse(readFileSync(path, 'utf8'))
      const gather = createAssetGraph(manifest)
      const data = new Map()
      const compressed = new Map()
      for (const chunk of Object.values(manifest)) {
        for (const file of [chunk.file, ...(chunk.css || []), ...(chunk.assets || [])]) {
          if (data.has(file)) continue
          if (!/^assets\/[\w.~+-]+$/.test(file)) throw new Error('无效构建路径 ' + file)
          const bytes = readFileSync(join(dir, file))
          if (!bytes.length) throw new Error('空资源 ' + file)
          data.set(file, bytes)
        }
      }

      const entry = 'index.html'
      const routes = manifest[entry].dynamicImports
      const required = gather(entry, ...routes)
      const deferred = checkChunkSizes(manifest, required, file => data.get(file).length)
      const manifestFiles = new Set(Object.values(manifest).map(item => item.file))
      // 独立 Worker 等文件可能没有主清单条目，仍需执行普通分块上限及服务器文件名约束。
      for (const name of readdirSync(join(dir, 'assets'))) {
        const file = 'assets/' + name
        if (!/^[\w][\w.~-]*-[\w-]{8}\.(?:js|css|webp|woff2|png|svg|webm)$/.test(name)) {
          throw new Error('发布目录存在未命名版本的资源 ' + file)
        }
        if (!manifestFiles.has(file) && file.endsWith('.js') && statSync(join(dir, file)).size > ordinaryLimit) {
          throw new Error('独立脚本超过 500 kB ' + file)
        }
      }
      const screen = (...views) => gather(entry, ...views.map(view => 'src/views/' + view))
      const layout = 'console/ConsoleLayout/index.vue'
      const articles = screen(layout, 'public/ArticleListPage/index.vue')
      const login = screen('auth/LoginPage/index.vue')
      const report = []
      function measure(label, files, maxKB, maxFiles, cached = new Set()) {
        const requests = [...files].filter(file => !cached.has(file))
        let total = 0
        for (const file of requests) {
          if (!compressed.has(file)) compressed.set(file, gzipSync(data.get(file)).length)
          total += compressed.get(file)
        }
        const result = label + ' ' + (total / 1000).toFixed(1) + ' kB / ' + requests.length + ' 个文件'
        if (total > maxKB * 1000 || requests.length > maxFiles) {
          throw new Error(result + '，超出预算 ' + maxKB + ' kB / ' + maxFiles + ' 个文件')
        }
        report.push(result)
      }
      measure('公共入口', gather(entry), 190, 12)
      measure('首页', screen('public/PublicLayout/index.vue', 'public/HomePage/index.vue'), 410, 30)
      measure('登录', login, 330, 30)
      measure('文章列表', articles, 605, 60)
      measure('登录到文章列表', articles, 325, 48, login)
      measure('文章列表到正文', screen(layout, 'public/ArticleDetailPage/index.vue'), 210, 20, articles)
      measure('文章列表到媒体', screen(layout, 'admin/AdminMedia/index.vue'), 165, 32, articles)
      measure('文章列表到账本', screen(layout, 'console/LedgerPage/index.vue', 'console/LedgerPage/LedgerOverviewPage.vue'), 110, 25, articles)

      // 不把含源码路径的 Vite 清单放进发布包。
      unlinkSync(path)
      console.log('页面依赖核验通过（gzip）\n' + report.join('\n'))
      console.log('按需大文件核验通过（构建体积）', deferred.join('、'))
    }
  }
}
