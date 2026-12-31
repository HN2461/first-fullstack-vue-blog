import { read, utils } from '@e965/xlsx'

const MAX_ROWS = 1000
const MAX_COLUMNS = 80

function readWorkbook(buffer, fileName) {
  const bytes = new Uint8Array(buffer)
  const options = { sheetRows: MAX_ROWS, cellHTML: false, cellFormula: false, cellText: true }
  if (/\.(dbf|dif|slk|fods)$/i.test(fileName)) return read(bytes, { ...options, type: 'array' })
  // Excel 旧版二进制、ODS 压缩包，以及某些系统用 .xls 命名的 HTML/XML 或制表文本。
  if (bytes[0] === 0xd0 || bytes[0] === 0x50 && bytes[1] === 0x4b || bytes[0] === 0x09 && bytes[1] <= 8) {
    return read(bytes, { ...options, type: 'array' })
  }
  let text
  try {
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
    text = new TextDecoder(utf16, { fatal: true }).decode(bytes)
  } catch {
    text = new TextDecoder('gb18030').decode(bytes)
  }
  if (!/<(?:table|(?:\w+:)?workbook)\b/i.test(text) && !/[\t,]/.test(text)) throw new Error('未找到表格')
  return read(text.trimStart(), { ...options, type: 'string', raw: true })
}

function readSheet(sheet, name) {
  if (!sheet['!ref']) return { name, rows: [], columnCount: 0 }
  const { s, e } = utils.decode_range(sheet['!ref'])
  const bottom = Math.min(e.r, s.r + MAX_ROWS - 1)
  const right = Math.min(e.c, s.c + MAX_COLUMNS - 1)
  const spans = new Map()
  for (const merge of sheet['!merges'] || []) {
    const first = merge.s
    if (first.r < s.r || first.c < s.c || first.r > bottom || first.c > right) continue
    const rowSpan = Math.min(bottom, merge.e.r) - first.r + 1
    const colSpan = Math.min(right, merge.e.c) - first.c + 1
    for (let r = 0; r < rowSpan; r += 1) {
      for (let c = 0; c < colSpan; c += 1) {
        const key = (first.r + r - s.r) * MAX_COLUMNS + first.c + c - s.c
        spans.set(key, r || c ? null : { rowSpan, colSpan })
      }
    }
  }
  const rows = []
  for (let r = s.r; r <= bottom; r += 1) {
    const cells = []
    for (let c = s.c; c <= right; c += 1) {
      const span = spans.get((r - s.r) * MAX_COLUMNS + c - s.c)
      if (span === null) continue
      const key = utils.encode_cell({ r, c })
      const cell = sheet[key]
      // 只读工作簿已保存的显示值，不计算公式，不加载外部链接。
      cells.push({ key, text: String(cell?.w ?? cell?.v ?? ''), ...span })
    }
    rows.push({ number: r + 1, cells })
  }
  return { name, rows, columnCount: right - s.c + 1 }
}

/**
 * 解析旧版 XLS、网页导出表和 ODS，保持与原工作表组件相同的行列结构。
 * @param {ArrayBuffer} buffer 原始表格字节。
 * @param {string} fileName 原始文件名，用于识别数据库表及交换格式。
 * @returns {Array} 各工作表的可见数据，每张最多 1000 行、80 列。
 * @throws {Error} 格式损坏、加密或无工作表时交给预览弹窗提示下载。
 */
export function readSpreadsheet(buffer, fileName = '') {
  const workbook = readWorkbook(buffer, fileName)
  if (!workbook.SheetNames.length) throw new Error('工作簿中没有工作表')
  return workbook.SheetNames.map(name => readSheet(workbook.Sheets[name], name))
}
