import { MEDIA_EXTENSION_GROUPS } from './mediaUploadConfig'

const textExtensions = new Set(MEDIA_EXTENSION_GROUPS.find(group => group.key === 'code').extensions)

export const previewLabels = {
  email: '邮件', image: '图片', video: '视频', audio: '音频', pdf: 'PDF', docx: 'Word',
  spreadsheet: '表格', presentation: '演示文稿', markdown: 'Markdown', html: 'HTML',
  text: '文本', legacy: 'Office 正文', archive: '压缩包目录', ebook: '电子书',
  openDocument: '开放文档', font: '字体', other: '文件'
}

/**
 * 统一识别资源预览方式，浏览器可能给 CSV 和 XLS 返回同一个 MIME。
 * @param {object} record 含原始文件名和媒体类型的资源描述。
 * @returns {string} 预览组件类型，未知格式只开放原件下载。
 * @throws {Error} 不发起请求，空记录返回 other。
 */
export function getPreviewType(record) {
  const mime = String(record?.mimeType || '').toLowerCase().split(';')[0]
  const ext = String(record?.originalName || '').split('.').pop().toLowerCase()
  if (ext === 'eml' || mime === 'message/rfc822') return 'email'
  if (mime.startsWith('image/') || record?.fileClass === 'image') return 'image'
  if (['doc', 'dot', 'ppt', 'pps', 'pot'].includes(ext)) return 'legacy'
  if (['odt', 'ott', 'odp', 'otp', 'odg'].includes(ext)) return 'openDocument'
  if (ext === 'epub') return 'ebook'
  if (['zip', 'jar', 'war', 'cbz', 'apk', 'tar'].includes(ext)) return 'archive'
  if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) return 'font'
  if (['xls', 'xlsx', 'xlsb', 'xlsm', 'xlt', 'xltx', 'xltm', 'ods', 'fods', 'et', 'ett', 'dbf', 'dif', 'slk', 'csv', 'tsv', 'tab'].includes(ext)) return 'spreadsheet'
  if (['docx', 'dotx', 'docm', 'dotm'].includes(ext)) return 'docx'
  if (['pptx', 'ppsx', 'potx', 'pptm', 'ppsm', 'potm'].includes(ext)) return 'presentation'
  if (['md', 'markdown', 'mdown', 'mkdn'].includes(ext) || mime === 'text/markdown') return 'markdown'
  if (['html', 'htm', 'xhtml'].includes(ext)) return 'html'
  if (textExtensions.has('.' + ext) || ['env', 'npmrc'].includes(ext)) return 'text'
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'ogv', 'mkv', 'avi', 'mpeg', 'mpg', '3gp'].includes(ext)) return 'video'
  if (['mp3', 'wav', 'm4a', 'ogg', 'oga', 'flac', 'aac', 'opus', 'weba', 'wma'].includes(ext)) return 'audio'
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx'
  if (['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.oasis.opendocument.spreadsheet', 'application/vnd.ms-excel'].includes(mime)) return 'spreadsheet'
  if (mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') return 'presentation'
  if (['text/html', 'application/xhtml+xml'].includes(mime)) return 'html'
  return mime.startsWith('text/') ? 'text' : 'other'
}
