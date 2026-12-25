import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import { auditFrontendBuild } from './scripts/auditFrontendBuild.js'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { AntDesignVueResolver } from 'unplugin-vue-components/resolvers'

export default defineConfig({
  plugins: [
    vue(),
    auditFrontendBuild(),
    // 保留业务组件显式导入。Ant Design Vue 4 在运行时注入样式，入口只需保留 reset.css。
    Components({
      dirs: [],
      dts: false,
      resolvers: [AntDesignVueResolver({ importStyle: false })]
    })
  ],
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
    // 具体预算由审计插件按加载路径执行。普通分块仍按 500 kB 检查，最大单块另留 Vite 兜底。
    chunkSizeWarningLimit: 1500,
    manifest: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vue-vendor', test: /node_modules\/(?:@vue\/|vue\/|vue-router\/|pinia\/)/ },
            { name: 'markdown-vendor', test: /node_modules\/markdown-it/ },
            { name: 'icon-vendor', test: /node_modules\/@lucide\/vue/ },
            // 先固定入口依赖，避免日历、表格等功能把共享的日期或样式模块带回入口。
            { name: 'ui-core', test: /node_modules\//, tags: ['$initial'] },
            { name: 'ui-icons', test: /node_modules\/@ant-design\/icons/ },
            { name: 'ui-forms', test: /ant-design-vue\/es\/(?:button|input|form|tooltip|spin|checkbox|alert)\// },
            { name: 'ui-modal', test: /ant-design-vue\/es\/(?:modal|popover)\// },
            { name: 'ui-display', test: /ant-design-vue\/es\/(?:space|divider|row|col|grid|card|empty|skeleton|typography|tag)\// },
            { name: 'ui-navigation', test: /ant-design-vue\/es\/(?:menu|layout|drawer|badge|dropdown|avatar|tabs|popconfirm|list|pagination)\// },
            { name: 'ui-select', test: /ant-design-vue\/es\/(?:select|tree-select|tree|radio|switch|progress|upload|segmented)\// },
            { name: 'ui-tables', test: /ant-design-vue\/es\/table\// },
            { name: 'ui-calendar', test: /ant-design-vue\/es\/(?:date-picker|calendar|time-picker)\// },
            { name: 'ui-other', test: /node_modules\/(?:ant-design-vue|@ant-design)\// }
          ]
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
