# Frontend

独立前端应用，负责页面、路由、状态和静态资源构建。

## 开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
```

构建产物为 `dist/`。

模板中的 Ant Design Vue 控件由 `unplugin-vue-components` 按需引入。渲染函数、服务调用和业务组件继续显式导入。组件测试若要替换模板控件，在 `ant-design-vue/es` 的导入处提供替身。

生产构建使用 [auditFrontendBuild.js](scripts/auditFrontendBuild.js) 检查模块引用、静态循环、分块大小及常用页面预算。入口和路由按静态依赖集合计算，页面跳转只计起点未包含的文件。日志给出逐文件 gzip 后的总量和文件数，不含图片、字体、接口和后续按需加载。

普通 JS 以上限 500 kB 校验。ExcelJS、Mermaid 布局与解析、账本图表和节日图标只在保持延后加载且未超出各自上限时单独列示。新增或超出预算的分块会阻止构建。调整预算前先核对入口、登录、文章列表和菜单跳转上的增量，并检查组件与静态资源是否被提前加载。构建清单完成核验后移除，不随网站发布。
