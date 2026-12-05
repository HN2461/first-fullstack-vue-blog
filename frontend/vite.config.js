import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // 首页绘制线程只导入当前作品组，ESM 格式支持 worker 内的动态分块。
  worker: { format: 'es' },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  optimizeDeps: {
    include: ['cropperjs']
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return
          }

          if (id.includes('markdown-it')) {
            return 'markdown-vendor'
          }

          if (id.includes('@ant-design') || id.includes('ant-design-vue')) {
            return 'antd-vendor'
          }

          if (id.includes('@lucide/vue')) {
            return 'icon-vendor'
          }

          if (id.includes('/vue/') || id.includes('vue-router') || id.includes('pinia')) {
            return 'vue-vendor'
          }
        }
      }
    }
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        ws: true
      },
      '/uploads': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      },
      '/legacy-notes': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  }
})
