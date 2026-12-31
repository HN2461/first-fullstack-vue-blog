import fs from 'node:fs/promises'
import { inspectPromoFile } from './promoFile.service.js'
import path from 'node:path'
import crypto from 'node:crypto'
import { createReadStream } from 'node:fs'
import sharp from 'sharp'
import { processMediaImage, pixelLimitError } from './mediaImage.service.js'
import { decodeUploadFilename } from '#utils/uploadFilename.js'
import { resourceError } from '../constants/resourceScenes.js'
import { inferMimeType } from '../utils/mediaInventory.util.js'

const rasterExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp', '.heic', '.heif', '.jfif', '.tiff', '.tif'])
const imageMime = { jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' }

/**
 * 校验上传大小与真实图片内容，MIME 和后缀只作为辅助信息。
 * @param {object} file Multer 文件，支持 buffer 或服务端 path。
 * @param {object} policy 服务端场景限制。
 * @returns {Promise<object>} 真实名称、大小、类型、扩展名与 SHA-256。
 * @throws {Error} 空文件、超限、伪造或损坏图片返回 400。
 */
export async function validateResourceFile(file, policy) {
  if (!file || (!file.buffer && !file.path)) throw resourceError(400, 'FILE_REQUIRED', '请选择要上传的文件')
  const originalName = path.basename(decodeUploadFilename(file.originalname || file.filename || 'file')).slice(0, 180)
  const size = file.buffer ? file.buffer.length : (await fs.stat(file.path)).size
  if ((!size && policy.imageFormats) || size > policy.maxBytes) throw resourceError(400, 'RESOURCE_SIZE_LIMIT', `文件超过场景大小限制 ${policy.maxBytes / 1024 / 1024}MB，图片不能为空`)
  let extension = path.extname(originalName).toLowerCase()
  let mimeType = String(file.mimetype || 'application/octet-stream')
  if (mimeType === 'application/octet-stream') mimeType = inferMimeType(originalName)
  if (policy.promoVideo) {
    if (extension !== '.mp4') throw resourceError(400, 'PROMO_FORMAT', '宣传视频仅支持 MP4')
    await inspectPromoFile({ path: file.path, buffer: file.buffer, size })
    mimeType = 'video/mp4'
  }
  const source = file.buffer || file.path
  const limitInputPixels = policy.maxPixels || 40_000_000
  if (policy.maxPixels && ['.bmp', '.heic', '.heif'].includes(extension)) {
    await processMediaImage(source, extension === '.bmp' ? 'bmp' : 'heif', limitInputPixels)
    mimeType = 'image/' + extension.slice(1)
  } else if (policy.imageFormats || rasterExtensions.has(extension) || mimeType.startsWith('image/') && mimeType !== 'image/svg+xml') {
    try {
      const metadata = await sharp(source, { limitInputPixels }).metadata()
      const format = metadata.format === 'heif' && metadata.compression === 'av1' ? 'avif' : metadata.format
      const allowed = policy.maxPixels ? { ...imageMime, tiff: 'image/tiff' } : imageMime
      if (!allowed[format] || (policy.imageFormats && !policy.imageFormats.includes(format))) {
        throw resourceError(400, 'RESOURCE_IMAGE_INVALID', policy.imageFormats?.length === 1 ? '仅支持有效的 JPG 图片' : '当前用途不支持这种图片编码，请转换为 JPG 或 PNG')
      }
      // 实际解码可拒绝只有正确文件头、内容截断或像素数量异常的图片。
      await sharp(source, { limitInputPixels }).resize(1, 1).toBuffer()
      mimeType = allowed[format]
      extension = format === 'jpeg' ? '.jpg' : `.${format}`
    } catch (error) {
      if (error.statusCode) throw error
      if (/pixel limit/i.test(error.message)) throw pixelLimitError(limitInputPixels)
      throw resourceError(400, 'RESOURCE_IMAGE_INVALID', policy.imageFormats?.length === 1 ? '仅支持有效的 JPG 图片' : '图片内容损坏或无法解码，请检查原件后重试')
    }
  }
  const hash = crypto.createHash('sha256')
  if (file.buffer) hash.update(file.buffer)
  else for await (const chunk of createReadStream(file.path)) hash.update(chunk)
  return { originalName, size, mimeType, extension, sha256: hash.digest('hex') }
}
