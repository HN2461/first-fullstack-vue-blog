import { open } from 'node:fs/promises'
import { resourceError } from '../constants/resourceScenes.js'

function invalid() {
  throw resourceError(400, 'PROMO_MP4_INVALID', '请选择完整的 H.264 编码 MP4 视频，建议使用 AAC 音轨')
}

// 只扫描需要的层级，跳过 mdat 负载。盒子长度不得越过父级或让游标停在原位。
function box(data, start, end) {
  if (start + 8 > end) invalid()
  let size = data.readUInt32BE(start)
  const header = size === 1 ? 16 : 8
  if (start + header > end) invalid()
  if (size === 1) size = Number(data.readBigUInt64BE(start + 8))
  if (!size) size = end - start
  if (size < header || size > end - start) invalid()
  return { type: data.toString('ascii', start + 4, start + 8), offset: start + header, next: start + size }
}

function children(data, name) {
  const found = []
  for (let cursor = 0; cursor < data.length;) {
    const { type, offset, next } = box(data, cursor, data.length)
    if (type === name) found.push(data.subarray(offset, next))
    cursor = next
  }
  return found
}

function metadata(data) {
  const [mvhd] = children(data, 'mvhd')
  if (!mvhd || mvhd.length < 32 || mvhd[0] > 1) invalid()
  const duration = mvhd[0] ? Number(mvhd.readBigUInt64BE(24)) : mvhd.readUInt32BE(16)
  const seconds = duration / mvhd.readUInt32BE(mvhd[0] ? 20 : 12)
  if (!Number.isFinite(seconds) || seconds <= 0) invalid()
  for (const track of children(data, 'trak')) {
    const [media] = children(track, 'mdia')
    if (!media || children(media, 'hdlr')[0]?.toString('ascii', 8, 12) !== 'vide') continue
    const [info] = children(media, 'minf')
    const [table] = info ? children(info, 'stbl') : []
    const [format] = table ? children(table, 'stsd') : []
    if (!format || format.length < 44) invalid()
    const [avc] = children(format.subarray(8), 'avc1')
    if (!avc || avc.length < 78 || !children(avc.subarray(78), 'avcC')[0]?.length) invalid()
    const width = avc.readUInt16BE(24)
    const height = avc.readUInt16BE(26)
    if (!width || !height) invalid()
    return { seconds, width, height }
  }
  invalid()
}

/**
 * 检查宣传片容器、时长与视频轨，避免仅凭扩展名或浏览器声明开放文件。
 * @param {object} file 服务端上传文件或已解析的资源路径，含 size 及 path 或 buffer
 * @returns {Promise<object>} 视频秒数及画面尺寸
 * @throws {Error} 结构损坏、元数据超限或没有 AVC 轨道时拒绝，读取失败向上抛出。
 */
export async function inspectPromoFile({ path, size, buffer }) {
  const handle = buffer ? null : await open(path, 'r')
  const read = async (start, length) => {
    if (buffer) return buffer.subarray(start, start + length)
    const bytes = Buffer.alloc(length)
    if ((await handle.read(bytes, 0, length, start)).bytesRead !== length) invalid()
    return bytes
  }
  try {
    let movie
    let payload = false
    let count = 0
    for (let cursor = 0; cursor < size;) {
      if (++count > 2048) invalid()
      const header = await read(cursor, Math.min(16, size - cursor))
      const { type, offset, next } = box(header, 0, size - cursor)
      if (!cursor && type !== 'ftyp') invalid()
      if (type === 'mdat' && next > offset) payload = true
      if (type === 'moov') {
        if (movie || next - offset > 8 * 1024 * 1024) invalid()
        movie = metadata(await read(cursor + offset, next - offset))
      }
      cursor += next
    }
    if (!movie || !payload) invalid()
    return movie
  } catch (error) {
    if (error instanceof RangeError) invalid()
    throw error
  } finally {
    await handle?.close()
  }
}
