import fs from 'node:fs/promises'
import sharp from 'sharp'

// 单次调用只接收媒体服务核对过的路径或缓冲区。
const { source, format, limit, mode, thumbnail = {} } = await new Promise((resolve) => process.once('message', resolve))

function checkSize(width, height) {
  if (width <= 0 || height <= 0) throw new Error('size')
  if (width * height > limit) throw new RangeError('pixels')
}

// BMP 的行按四字节对齐，正高度从底部开始。仅接受可完整校验的无压缩真彩位图。
function bitmap(bytes) {
  if (bytes.toString('ascii', 0, 2) !== 'BM' || bytes.length < 54) throw new Error('bmp')
  const offset = bytes.readUInt32LE(10)
  const header = bytes.readUInt32LE(14)
  const width = bytes.readInt32LE(18)
  const signedHeight = bytes.readInt32LE(22)
  const height = Math.abs(signedHeight)
  const channels = bytes.readUInt16LE(28) / 8
  checkSize(width, height)
  if (header < 40 || offset < 14 + header || bytes.readUInt16LE(26) !== 1 ||
    ![3, 4].includes(channels) || bytes.readUInt32LE(30) !== 0) throw new Error('bmp-layout')
  const stride = Math.ceil(width * channels / 4) * 4
  if (offset + height * stride > bytes.length) throw new Error('truncated')
  if (mode === 'validate') return
  const data = Buffer.alloc(width * height * 3)
  let cursor = 0
  for (let y = 0; y < height; y++) {
    let pixel = offset + (signedHeight > 0 ? height - 1 - y : y) * stride
    for (let x = 0; x < width; x++, pixel += channels) {
      data[cursor++] = bytes[pixel + 2]
      data[cursor++] = bytes[pixel + 1]
      data[cursor++] = bytes[pixel]
    }
  }
  return sharp(data, { raw: { width, height, channels: 3 } })
}

async function heif(bytes) {
  if (bytes.toString('ascii', 4, 8) !== 'ftyp' || !['heic', 'heix', 'mif1', 'heis', 'hevc', 'hevx'].includes(bytes.toString('ascii', 8, 12))) throw new Error('container')
  const { default: lib } = await import('libheif-js/wasm-bundle.js')
  const [image] = new lib.HeifDecoder().decode(bytes)
  const width = image.get_width()
  const height = image.get_height()
  checkSize(width, height)
  const data = new Uint8ClampedArray(width * height * 4)
  const decoded = await new Promise((resolve) => image.display({ width, height, data }, resolve))
  if (!decoded) throw new Error('heif')
  return sharp(Buffer.from(data.buffer), { raw: { width, height, channels: 4 } })
}

try {
  const bytes = typeof source === 'string' ? await fs.readFile(source) : Buffer.from(source)
  const image = format === 'bmp' ? bitmap(bytes) : await heif(bytes)
  const side = mode === 'thumbnail' ? (thumbnail.side ?? 640) : 4096
  const data = mode === 'validate' ? null : await image
    .resize(side, side, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: mode === 'thumbnail' ? (thumbnail.quality ?? 78) : 92 }).toBuffer()
  process.send({ data })
} catch (error) {
  process.send({ error: error.message })
}
