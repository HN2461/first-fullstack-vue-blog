import { readResourceBlob } from '@/services/resources'

const PREVIEW_LIMIT_MB = 32
const PREVIEW_BYTES = PREVIEW_LIMIT_MB * 1024 * 1024

function checkSize(size) {
  if (size > PREVIEW_BYTES) throw new Error(`文件超过 ${PREVIEW_LIMIT_MB} MB，请下载原件查看。`)
}

/**
 * 按原件权限读取文件，仅在本机解析邮件和旧版表格。
 * @param {object} options 本站路径或已授权的 Blob 地址、类型、原名、文件大小及取消信号。
 * @returns {Promise<object|Array>} 邮件内容或工作表集合。
 * @throws {Error} 文件过大、读取失败、超时或切换预览时停止处理。
 */
export async function loadDocumentPreview({ url, type, fileName, size, signal }) {
  checkSize(size)
  const blob = url.startsWith('blob:')
    ? await fetch(url, { signal }).then(response => response.blob())
    : await readResourceBlob(url, { signal })
  checkSize(blob.size)
  if (type === 'font') return blob
  const buffer = await blob.arrayBuffer()
  signal.throwIfAborted()

  // 每次预览独立解析，关闭弹窗时可以直接终止大表格的同步计算。
  const worker = new Worker(new URL('./mediaDocumentPreview.worker.js', import.meta.url), { type: 'module' })
  let timer
  let abort
  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      timer = setTimeout(() => reject(new Error('解析超时，请下载原件查看。')), 30000)
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result)
      worker.onerror = () => reject(new Error('预览组件加载失败，请重试或下载原件。'))
      worker.postMessage({ type, fileName, buffer }, [buffer])
    })
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
    worker.terminate()
  }
}
