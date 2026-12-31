import { unzipSync } from 'fflate'

const MAX_ENTRIES = 3000
const MAX_TEXT = 8 * 1024 * 1024

function tarEntries(bytes) {
  const result = []
  const decode = new TextDecoder()
  const field = (offset, length) => decode.decode(bytes.subarray(offset, offset + length)).split('\0')[0]
  for (let offset = 0; offset + 512 <= bytes.length && bytes[offset];) {
    const name = field(offset, 100)
    const size = parseInt(field(offset + 124, 12).trim(), 8)
    if (!(size >= 0) || offset + 512 + size > bytes.length) throw new Error('文件目录不完整')
    const prefix = field(offset + 345, 155)
    result.push({ name: prefix ? prefix + '/' + name : name, size })
    if (result.length === MAX_ENTRIES) break
    offset += 512 + Math.ceil(size / 512) * 512
  }
  return result
}

/**
 * 读取归档文件目录，不展开文件内容，也不向磁盘写入任何路径。
 * @param {ArrayBuffer} buffer 归档原件。
 * @param {string} fileName 原文件名。
 * @returns {Array} 最多 3000 个条目的名称和大小。
 * @throws {Error} 格式损坏或不支持时提示下载。
 */
export function archiveEntries(buffer, fileName) {
  const bytes = new Uint8Array(buffer)
  if (/\.tar$/i.test(fileName)) return tarEntries(bytes)
  const entries = []
  unzipSync(bytes, {
    filter({ name, originalSize }) {
      if (entries.length < MAX_ENTRIES) entries.push({ name, size: originalSize })
      return false
    }
  })
  return entries
}

/**
 * 仅提取开放文档和 EPUB 的正文节点，忽略脚本、样式和外部资源。
 * @param {ArrayBuffer} buffer ZIP 容器字节。
 * @param {boolean} ebook 是否按 EPUB 正文处理。
 * @returns {Promise<string>} 纯文本段落。
 * @throws {Error} 累计解压文本超过预览预算或文件损坏时拒绝。
 */
export async function openDocumentText(buffer, ebook) {
  let total = 0
  const files = unzipSync(new Uint8Array(buffer), {
    filter({ name, originalSize }) {
      if (ebook ? !/\.(x?html?|opf)$/i.test(name) : name !== 'content.xml') return false
      total += originalSize
      if (total > MAX_TEXT) throw new Error('正文超限')
      return true
    }
  })
  const decode = new TextDecoder()
  const { htmlBodyText } = await import('./htmlBodyText.js')
  const pages = []
  const names = Object.keys(files).filter(name => !/\.opf$/i.test(name))
  if (ebook) {
    const opf = Object.keys(files).find(name => /\.opf$/i.test(name))
    if (opf) {
      const manifest = decode.decode(files[opf])
      const items = new Map()
      for (const [item] of manifest.matchAll(/<item\s[^>]*>/gi)) {
        const id = item.match(/\bid=["']([^"']+)/i)?.[1]
        const href = item.match(/\bhref=["']([^"']+)/i)?.[1]
        if (id && href) items.set(id, decodeURIComponent(new URL(href, 'https://localhost/' + opf).pathname.slice(1)))
      }
      const order = [...manifest.matchAll(/<itemref\s[^>]*?\bidref=["']([^"']+)/gi)].map(match => items.get(match[1])).filter(name => files[name])
      if (order.length) names.splice(0, names.length, ...new Set(order))
    }
  }
  for (const name of names) {
    const text = await htmlBodyText(decode.decode(files[name]))
    if (text) pages.push(text)
  }
  return pages.join('\n\n')
}
