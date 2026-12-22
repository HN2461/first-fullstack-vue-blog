import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 生成可随后端独立发布的基线。运行时不能以当前文件重新计算“期望摘要”，否则无法识别原件损坏。
const root = fileURLToPath(new URL('../assets/', import.meta.url))
const output = new URL('../data/builtinFonts.json', import.meta.url)
const entries = []
for (const name of (await fs.readdir(root, { recursive: true })).sort()) {
  const file = name.replaceAll('\\', '/')
  if (!(await fs.lstat(path.join(root, file))).isFile() || /\/(OFL|LICENSE)\.txt$/.test(file)) continue
  const match = /^fonts\/noto-sans-sc\/NotoSansSC-(CJK|Latin)-(Bold|Regular)\.ttf$/.exec(file)
  if (!match) throw new Error('请先核对后端资源的业务及许可 ' + file)
  const data = await fs.readFile(path.join(root, file))
  const [, script, weight] = match
  entries.push({
    key: ('font:pdf:' + script + ':' + weight).toLowerCase(), folder: 'font:pdf', file,
    title: (script === 'CJK' ? '中文' : '拉丁文') + (weight === 'Bold' ? '粗体' : '常规') + ' · 简历 PDF',
    filename: path.basename(file), size: data.length, sha256: createHash('sha256').update(data).digest('hex'),
    credit: 'Noto Sans SC', license: 'SIL OFL 1.1'
  })
}
if (entries.length !== 4) throw new Error('简历导出字体缺失')
const text = JSON.stringify(entries, null, 2) + '\n'
if (process.argv.includes('--write')) await fs.writeFile(output, text)
else if ((await fs.readFile(output, 'utf8')).replaceAll('\r\n', '\n') !== text) throw new Error('后端字体清单不一致，核实后用 --write 更新')
console.log('后端字体核对通过', entries.length, '份')
