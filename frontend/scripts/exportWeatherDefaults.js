import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// 在开发机复用实际表单的初始化与序列化，避免迁移脚本再维护一套地点、分组和取景规则。
// Vite 只在进程内解析 import.meta.glob，不监听端口。标准输出仅包含可保存的 JSON。
const vite = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }
})
try {
  const { galleryFrom, galleryPayload } = await vite.ssrLoadModule('/src/components/weather/weatherGallery.js')
  process.stdout.write(JSON.stringify(galleryPayload(galleryFrom())))
} finally {
  await vite.close()
}
