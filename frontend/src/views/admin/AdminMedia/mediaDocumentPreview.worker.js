self.onmessage = async ({ data: { type, fileName, buffer } }) => {
  try {
    if (type === 'email') {
      const { parseEmail } = await import('./parseEmail.js')
      const result = await parseEmail(buffer)
      // 将附件直接移交给预览组件，避免跨线程复制大文件。
      self.postMessage({ result }, result.attachments.map(item => item.content))
    } else if (type === 'legacy') {
      const { legacyOfficeText } = await import('./legacyOfficeText.js')
      self.postMessage({ result: legacyOfficeText(buffer, fileName) })
    } else if (['archive', 'openDocument', 'ebook'].includes(type)) {
      const { archiveEntries, openDocumentText } = await import('./archivePreview.js')
      const result = type === 'archive' ? archiveEntries(buffer, fileName) : await openDocumentText(buffer, type === 'ebook')
      self.postMessage({ result })
    } else {
      const { readSpreadsheet } = await import('./readSpreadsheet.js')
      self.postMessage({ result: readSpreadsheet(buffer, fileName) })
    }
  } catch {
    self.postMessage({ error: '文件格式无法识别、内容损坏或已加密，请下载原件查看。' })
  }
}
