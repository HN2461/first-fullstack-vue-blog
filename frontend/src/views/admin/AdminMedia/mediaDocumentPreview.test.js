import { afterEach, describe, expect, it, vi } from 'vitest'
import { CFB, utils, write } from '@e965/xlsx'
import { zipSync, strToU8 } from 'fflate'
import { archiveEntries, openDocumentText } from './archivePreview'
import { legacyOfficeText } from './legacyOfficeText'
import { readResourceBlob } from '@/services/resources'
import { loadDocumentPreview } from './mediaDocumentPreview'
import { parseEmail } from './parseEmail'
import { readSpreadsheet } from './readSpreadsheet'
import { isMediaFileExtensionAllowed } from './mediaUploadConfig'
import MediaPreview from './MediaPreviewModal.vue'

vi.mock('@/services/resources', () => ({ readResourceBlob: vi.fn() }))
vi.mock('vue', async actual => ({ ...await actual(), useSSRContext: () => ({ modules: new Set() }) }))

const bytes = source => new TextEncoder().encode(source).buffer

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('资源预览入口', () => {
  it.each([
    ['report.XLS', 'spreadsheet'], ['work.ods', 'spreadsheet'], ['work.xlsx', 'spreadsheet'],
    ['report.tsv', 'spreadsheet'], ['report.tab', 'spreadsheet'], ['letter.EML', 'email'],
    ['header.hpp', 'text'], ['config.toml', 'text'], ['notes.markdown', 'markdown'],
    ['legacy.doc', 'legacy'], ['legacy.ppt', 'legacy'], ['slides.odp', 'openDocument'],
    ['book.epub', 'ebook'], ['font.woff2', 'font'], ['media.ogg', 'audio'], ['sub.vtt', 'text'],
    ['slides.ppsx', 'presentation'], ['project.zip', 'archive'], ['data.xlsb', 'spreadsheet']
  ])('允许上传 %s 并正确选择预览器', (originalName, kind) => {
    const page = MediaPreview.setup({ open: false, record: { originalName } }, { emit: vi.fn(), expose: vi.fn() })
    expect(isMediaFileExtensionAllowed(originalName)).toBe(true)
    expect(page.previewType.value).toBe(kind)
  })

  it('关闭弹窗后终止正在解析的任务', async () => {
    const terminate = vi.fn()
    vi.stubGlobal('Worker', class {
      terminate = terminate
      postMessage() {}
    })
    readResourceBlob.mockResolvedValue(new Blob(['test']))
    const controller = new AbortController()
    const result = loadDocumentPreview({ url: '/api/resources/id/content', type: 'email', signal: controller.signal })
    await new Promise(resolve => setTimeout(resolve, 0))
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(terminate).toHaveBeenCalledOnce()
  })

  it('文件超限时保留下载入口并跳过读取', async () => {
    await expect(loadDocumentPreview({ size: 33 * 1024 * 1024, url: '/api/resources/id/content' })).rejects.toThrow('下载')
    expect(readResourceBlob).not.toHaveBeenCalled()
  })
})

describe('归档和文档正文', () => {
  it('只列出压缩包目录，开放文档只读取正文，忽略脚本', async () => {
    const data = zipSync({ 'content.xml': strToU8('<office:text><text:p>文件内容</text:p><script>ignored</script></office:text>'), '子目录/说明.txt': strToU8('123') })
    expect(archiveEntries(data.buffer, 'file.zip')[1]).toEqual({ name: '子目录/说明.txt', size: 3 })
    expect(await openDocumentText(data.buffer, false)).toBe('文件内容')
  })

  it('电子书按目录指定的阅读顺序提取文字', async () => {
    const data = zipSync({
      'book/info.opf': strToU8('<item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/><spine><itemref idref="b"/><itemref idref="a"/></spine>'),
      'book/a.xhtml': strToU8('<p>第二章</p>'), 'book/b.xhtml': strToU8('<p>第一章</p>')
    })
    expect(await openDocumentText(data.buffer, true)).toBe('第一章\n\n第二章')
  })

  it('提取复合文件中的旧版 Word 中文正文和演示文字', () => {
    const archive = CFB.utils.cfb_new()
    const word = Buffer.alloc(520)
    word.writeUInt16LE(0xa5ec, 0)
    word.writeUInt32LE(2, 76)
    word.write('正文', 512, 'utf16le')
    const table = Buffer.alloc(21)
    table[0] = 2
    table.writeUInt32LE(16, 1)
    table.writeUInt32LE(2, 9)
    table.writeUInt32LE(512, 15)
    CFB.utils.cfb_add(archive, 'WordDocument', word)
    CFB.utils.cfb_add(archive, '0Table', table)
    const ppt = Buffer.alloc(12)
    ppt.writeUInt16LE(4000, 2)
    ppt.writeUInt32LE(4, 4)
    ppt.write('演示', 8, 'utf16le')
    CFB.utils.cfb_add(archive, 'PowerPoint Document', ppt)
    const data = CFB.write(archive, { type: 'array' })
    expect(legacyOfficeText(data, 'old.doc')).toBe('正文')
    expect(legacyOfficeText(data, 'old.ppt')).toBe('演示')
  })
})

describe('邮件读取', () => {
  it('解码主题和附件名称，HTML 正文转为文本，完整保留二进制附件', async () => {
    const raw = [
      'From: Test <sender@example.com>', 'To: receiver@example.com', 'Cc: cc@example.com',
      'Subject: =?UTF-8?B?5rWL6K+V?=', 'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary=parts', '',
      '--parts', 'Content-Type: text/html; charset=utf-8', '',
      '<p>中文正文<img src="https://example.com/photo"></p>',
      '--parts', 'Content-Type: application/octet-stream',
      "Content-Disposition: attachment; filename*=utf-8''%E6%B5%8B%E8%AF%95.pdf",
      'Content-Transfer-Encoding: base64', '', 'AP8B', '--parts',
      'Content-Type: application/octet-stream', 'Content-Disposition: inline; filename="../pic.png"',
      'Content-Transfer-Encoding: base64', '', 'iVBORw0KGgo=', '--parts--', ''
    ]
    const mail = await parseEmail(bytes(raw.join('\r\n')))
    expect(mail).toMatchObject({ subject: '测试', from: 'Test <sender@example.com>', to: 'receiver@example.com', cc: 'cc@example.com' })
    expect(mail.text).toContain('中文正文')
    expect(mail.text).not.toContain('<img')
    expect(mail).not.toHaveProperty('html')
    expect(mail.attachments[0].name).toBe('测试.pdf')
    expect([...new Uint8Array(mail.attachments[0].content)]).toEqual([0, 255, 1])
    expect(mail.attachments[1]).toMatchObject({ name: 'pic.png', imageType: 'image/png', inline: true })
  })

  it('拒绝将没有任何邮件头的内容当成邮件', async () => {
    await expect(parseEmail(bytes('not an email'))).rejects.toThrow()
  })
})

describe('旧版和开放格式表格', () => {
  it.each(['xls', 'ods'])('%s 保留工作表、合并表头和中文', bookType => {
    const sheet = utils.aoa_to_sheet([['出勤统计'], ['编号', '工时'], ['003', 8]])
    sheet['!merges'] = [utils.decode_range('A1:B1')]
    const book = utils.book_new()
    utils.book_append_sheet(book, sheet, '明细')
    utils.book_append_sheet(book, utils.aoa_to_sheet([['总计']]), '汇总')
    const sheets = readSpreadsheet(write(book, { type: 'array', bookType }))
    expect(sheets.map(s => s.name)).toEqual(['明细', '汇总'])
    expect(sheets[0].rows[0].cells).toMatchObject([{ text: '出勤统计', colSpan: 2 }])
    expect(sheets[0].rows[2].cells.map(cell => cell.text)).toEqual(['003', '8'])
  })

  it('识别 GBK 网页表格和含前导零的文本导出表', () => {
    const buffer = Uint8Array.from([...new TextEncoder().encode('<table><tr><td>'), 0xd6, 0xd0, 0xce, 0xc4,
      ...new TextEncoder().encode('</td></tr></table>')]).buffer
    expect(readSpreadsheet(buffer)[0].rows[0].cells[0].text).toBe('中文')
    expect(readSpreadsheet(bytes('编号\t工时\r\n001\t8'))[0].rows[1].cells[0].text).toBe('001')
    expect(() => readSpreadsheet(bytes('no table'))).toThrow()
  })
})
