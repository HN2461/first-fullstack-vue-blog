import { CFB } from '@e965/xlsx'

const view = data => new DataView(data.buffer, data.byteOffset, data.byteLength)
const utf16 = new TextDecoder('utf-16le')
const latin = new TextDecoder('windows-1252')

function stream(archive, name) {
  const entry = CFB.find(archive, name)
  if (!entry?.content) throw new Error('缺少文档数据')
  return new Uint8Array(entry.content)
}

function wordText(archive) {
  const doc = stream(archive, 'WordDocument')
  const fib = view(doc)
  const flags = fib.getUint16(10, true)
  if (fib.getUint16(0, true) !== 0xa5ec || flags & 0x8100) throw new Error('无法读取旧版 Word')
  // Word 97–2003 的正文分散存储，按 FIB 指向的 CLX 片段表恢复阅读顺序。
  const table = stream(archive, flags & 0x200 ? '1Table' : '0Table')
  const data = view(table)
  const length = fib.getUint32(76, true)
  let offset = fib.getUint32(418, true)
  while (table[offset] === 1) offset += 3 + data.getUint16(offset + 1, true)
  if (table[offset] !== 2) throw new Error('缺少正文片段表')
  const count = (data.getUint32(offset + 1, true) - 4) / 12
  offset += 5
  if (!Number.isInteger(count) || count < 1 || offset + 4 + count * 12 > table.length) throw new Error('片段表不完整')
  const parts = []
  for (let i = 0; i < count; i += 1) {
    const start = data.getUint32(offset + i * 4, true)
    if (start >= length) break
    const end = Math.min(length, data.getUint32(offset + (i + 1) * 4, true))
    const fc = data.getUint32(offset + 4 * (count + 1) + 8 * i + 2, true)
    const compressed = fc & 0x40000000
    const begin = (fc & 0x3fffffff) / (compressed ? 2 : 1)
    const limit = begin + (end - start) * (compressed ? 1 : 2)
    if (end < start || limit > doc.length) throw new Error('正文不完整')
    parts.push((compressed ? latin : utf16).decode(doc.subarray(begin, limit)))
  }
  return parts.join('').replace(/\u0007/g, '\t').replace(/\r/g, '\n')
}

function slideText(archive) {
  const ppt = stream(archive, 'PowerPoint Document')
  const data = view(ppt)
  const parts = []
  // PowerPoint 二进制记录中仅提取 TextCharsAtom 和 TextBytesAtom，跳过嵌入对象。
  function collect(start, end, depth) {
    if (depth > 32) return
    for (let pos = start; pos + 8 <= end;) {
      const container = (ppt[pos] & 15) === 15
      const type = data.getUint16(pos + 2, true)
      const limit = pos + 8 + data.getUint32(pos + 4, true)
      if (limit > end) break
      if (container) collect(pos + 8, limit, depth + 1)
      else if (type === 4000 || type === 4008) {
        parts.push((type === 4000 ? utf16 : latin).decode(ppt.subarray(pos + 8, limit)))
      }
      pos = limit
    }
  }
  collect(0, ppt.length, 0)
  return parts.join('\n')
}

/**
 * 提取旧版 Office 可读文字，不运行文档中的对象或宏。
 * @param {ArrayBuffer} buffer 复合文档内容。
 * @param {string} fileName 原文件名，用于区分 Word 与演示文稿。
 * @returns {string} 可提取的正文，缺少文字时为空。
 * @throws {Error} 加密、损坏或缺少必要数据流时拒绝解析。
 */
export function legacyOfficeText(buffer, fileName) {
  const archive = CFB.read(new Uint8Array(buffer), { type: 'array' })
  const text = /\.(doc|dot)$/i.test(fileName) ? wordText(archive) : slideText(archive)
  return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').trim()
}
