import { message } from 'ant-design-vue'

/** 打开可读文章的主文件。参数为文章对象，无返回值，缺少下载地址时保留阅读位置并提示。 */
export function downloadPrimary(article) {
  const url = article.document?.originalUrl || article.resources?.[0]?.url
  if (!url) return message.info('当前文章没有可下载资源')
  window.open(url, '_blank', 'noopener,noreferrer')
}
