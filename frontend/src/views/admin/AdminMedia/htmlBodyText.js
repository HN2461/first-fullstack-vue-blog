/**
 * 从隔离的文档树提取可读文本，不渲染标签。
 * @param {string} html 网页或开放文档正文。
 * @returns {Promise<string>} 纯文本，空正文返回空串。
 * @throws {Error} 解析组件加载失败时交给上层提示。
 */
export async function htmlBodyText(html) {
  if (!html) return ''
  // HTML 邮件在工作线程中只解析节点，不创建浏览器 DOM，保留段落和表格的阅读顺序。
  const { parse } = await import('parse5')
  const stack = [parse(html)]
  const parts = []
  while (stack.length) {
    const node = stack.pop()
    if (node.nodeName === '#text') {
      parts.push(node.value)
      continue
    }
    if (['head', 'script', 'style', 'noscript', 'template', 'iframe', 'svg'].includes(node.nodeName)) continue
    if (['br', 'p', 'div', 'li', 'tr', 'hr', 'blockquote', 'text:p', 'text:h', 'text:line-break', 'table:table-row'].includes(node.nodeName)) parts.push('\n')
    if (['td', 'th', 'table:table-cell'].includes(node.nodeName)) parts.push('\t')
    for (let index = (node.childNodes?.length || 0) - 1; index >= 0; index -= 1) stack.push(node.childNodes[index])
  }
  return parts.join('').replace(/\n{3,}/g, '\n\n').trim()
}
