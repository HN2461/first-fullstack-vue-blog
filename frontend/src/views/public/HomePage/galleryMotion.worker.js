import { createGalleryPainter } from './galleryPainter'

let painter
self.onmessage = ({ data }) => {
  try {
    if (data.canvas) {
      // 接管画布后直接合成到页面，逐帧绘制期间无需与主线程传递位图或时钟消息。
      painter = createGalleryPainter(data.canvas, {
        onReady: revision => self.postMessage({ type: 'ready', revision }),
        onError: revision => self.postMessage({ type: 'error', revision })
      })
    }
    painter.update(data.state)
  } catch {
    // 包括浏览器支持 transfer、但 worker 无法创建 2D 上下文的情况。
    self.postMessage({ type: 'unavailable' })
  }
}
