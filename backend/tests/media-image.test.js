import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { getResourceScene } from '#modules/media/constants/resourceScenes.js'
import { validateResourceFile } from '#modules/media/services/resourceValidation.service.js'
import { processMediaImage } from '#modules/media/services/mediaImage.service.js'

const policy = getResourceScene('admin-library')
const sample = (width, height) => sharp({ create: { width, height, channels: 3, background: '#445566' } })

describe('媒体原图校验', () => {
  it('4800 万像素允许入库，超过像素上限单独提示，业务场景保持原限制', async () => {
    const file = { buffer: await sample(8000, 6000).jpeg().toBuffer(), originalname: 'phone.jfif' }
    expect((await validateResourceFile(file, policy)).mimeType).toBe('image/jpeg')
    await expect(validateResourceFile(file, getResourceScene('article-cover'))).rejects.toMatchObject({ code: 'RESOURCE_IMAGE_PIXELS' })
    const large = { buffer: await sample(8100, 8000).jpeg().toBuffer(), originalname: 'large.jpg' }
    await expect(validateResourceFile(large, policy)).rejects.toMatchObject({ code: 'RESOURCE_IMAGE_PIXELS' })
  })

  it('BMP 解码先校验像素区，预览派生为 WebP，拒绝截断文件', async () => {
    const buffer = Buffer.alloc(58)
    buffer.write('BM')
    for (const [offset, value] of [[2, 58], [10, 54], [14, 40], [18, 1], [22, 1], [34, 4]]) buffer.writeUInt32LE(value, offset)
    buffer.writeUInt16LE(1, 26)
    buffer.writeUInt16LE(24, 28)
    const file = { originalname: 'picture.bmp', buffer }
    expect((await validateResourceFile(file, policy)).mimeType).toBe('image/bmp')
    const thumb = await processMediaImage(buffer, 'bmp', policy.maxPixels, 'thumbnail')
    expect((await sharp(thumb).metadata()).format).toBe('webp')
    await expect(validateResourceFile({ ...file, buffer: buffer.subarray(0, 55) }, policy)).rejects.toMatchObject({ code: 'RESOURCE_IMAGE_INVALID' })
  })

  it('支持 TIFF，拒绝伪造的 HEIC', async () => {
    const file = { buffer: await sample(4, 3).tiff().toBuffer(), originalname: 'raw.tif' }
    expect((await validateResourceFile(file, policy)).mimeType).toBe('image/tiff')
    await expect(validateResourceFile({ ...file, originalname: 'raw.heic' }, policy)).rejects.toMatchObject({ code: 'RESOURCE_IMAGE_INVALID' })
  })
})
