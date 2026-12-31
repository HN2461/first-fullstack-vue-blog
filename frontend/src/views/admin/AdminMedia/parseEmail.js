import PostalMime from 'postal-mime'
import { htmlBodyText } from './htmlBodyText.js'

function addressText(value) {
  if (value?.group) return addressList(value.group)
  const { name, address } = value || {}
  return name && address && name !== address ? name + ' <' + address + '>' : address || name || ''
}

function addressList(values = []) {
  return values.map(addressText).filter(Boolean).join('，')
}

function detectImage(content) {
  const bytes = new Uint8Array(content, 0, Math.min(12, content.byteLength))
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  const head = String.fromCharCode(...bytes)
  if (/^GIF8[79]a/.test(head)) return 'image/gif'
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'image/webp'
  return ''
}

function attachmentName(name, index) {
  // 只保留文件名，避免邮件中的路径、控制字符或方向标记改变下载名称的含义。
  return String(name || '').split(/[\\/]/).pop()
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>:"|?*]/g, '')
    .trim().replace(/[. ]+$/, '') || '附件-' + (index + 1)
}

/**
 * 从 MIME 邮件提取可显示的文本和原始附件，不把邮件 HTML 挂入页面。
 * @param {ArrayBuffer} buffer 已授权的 EML 原件。
 * @returns {Promise<object>} 收发信息、纯文本和附件字节，含内嵌文件。
 * @throws {Error} 无可辨认邮件头或 MIME 层级超限时拒绝解析。
 */
export async function parseEmail(buffer) {
  const mail = await PostalMime.parse(buffer, { rfc822Attachments: true, maxNestingDepth: 32 })
  if (!mail.headers.some(header => ['from', 'to', 'subject', 'date', 'mime-version', 'message-id', 'content-type'].includes(header.key))) {
    throw new Error('无法识别邮件头')
  }
  return {
    subject: mail.subject || '无主题',
    from: addressText(mail.from || mail.sender),
    to: addressList(mail.to),
    cc: addressList(mail.cc),
    date: mail.date || '',
    text: mail.text?.trim() || await htmlBodyText(mail.html),
    attachments: mail.attachments.map((item, index) => ({
      name: attachmentName(item.filename, index),
      imageType: detectImage(item.content),
      inline: item.disposition === 'inline' || Boolean(item.related),
      content: item.content
    }))
  }
}
