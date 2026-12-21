import { fork } from 'node:child_process'
import fs from 'node:fs/promises'
import { resourceError } from '../constants/resourceScenes.js'

let tail = Promise.resolve()
let jobs = 0

/**
 * 受限解码 BMP 或 HEIF，原始文件只读，派生图仅作为预览使用。
 * @param {string|Buffer} source 已经授权的服务端路径或上传缓冲区。
 * @param {string} format bmp 或 heif。
 * @param {number} limit 最大像素数。
 * @param {string} mode validate 仅校验，thumbnail 生成小图，preview 生成高清图。
 * @param {object} thumbnail 已校验的小图边长和质量，仅生成小图时使用。
 * @returns {Promise<Buffer|null>} 校验成功返回空，其他模式返回 WebP。
 * @throws {Error} 超限、超时或无法解码时拒绝，避免阻塞请求线程。
 */
export async function processMediaImage(source, format, limit, mode = 'validate', thumbnail = {}) {
  const size = typeof source === 'string' ? (await fs.stat(source)).size : source.length
  if (size > (format === 'bmp' ? 256 : 64) * 1024 * 1024) throw resourceError(400, 'RESOURCE_SIZE_LIMIT', '图片超过当前格式的解码大小上限')
  if (jobs >= 8) throw resourceError(429, 'MEDIA_IMAGE_BUSY', '图片处理繁忙，请稍后重试')
  jobs++
  // 高像素解码串行执行，独立进程退出后释放 WASM 内存，避免影响主服务的内存阈值。
  const run = tail.then(async () => {
    const worker = fork(new URL('./mediaImageWorker.js', import.meta.url), [], {
      serialization: 'advanced', execArgv: [], windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc']
    })
    let timer
    try {
      const result = await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(resourceError(422, 'MEDIA_IMAGE_TIMEOUT', '图片解码超时，请降低分辨率后重试')), 45000)
        worker.once('message', resolve)
        worker.once('error', reject)
        worker.once('exit', () => reject(resourceError(422, 'MEDIA_IMAGE_DECODE', '图片解码未完成，请尝试转换为 JPG')))
        worker.send({ source, format, limit, mode, thumbnail })
      })
      if (result.error === 'pixels') throw pixelLimitError(limit)
      if (result.error) throw resourceError(400, 'RESOURCE_IMAGE_INVALID', format === 'bmp'
        ? '请使用完整的 24 位或 32 位无压缩 BMP 图片'
        : 'HEIC / HEIF 图片无法解码，请检查原件或转换为 JPG')
      return result.data ? Buffer.from(result.data) : null
    } finally {
      clearTimeout(timer)
      if (worker.exitCode === null && !worker.killed) worker.kill()
    }
  })
  tail = run.catch(() => {}).finally(() => { jobs-- })
  return run
}

export function pixelLimitError(limit) {
  return resourceError(400, 'RESOURCE_IMAGE_PIXELS', `图片超过 ${limit / 10000} 万像素，请降低分辨率后上传`)
}
