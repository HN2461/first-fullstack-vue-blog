---
title: "第 05 篇：Codex CLI、插件、App 三端联动实战"
slug: "ai-agent-codex-codex-cli-app-afad6d17"
summary: "用文章列表分页故障串起 CLI 定位、IDE 选区修复与 App 审阅。列出扩展 26.51218.51550 的八项设置、WSL 迁移、工作树辨认、Cloud 接力和验收用例。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "App"
  - "CLI"
  - "Codex"
  - "插件"
  - "配置联动"
status: "published"
sortOrder: 50
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf6e"
originalSlug: "ai-agent-codex-codex-cli-app-afad6d17"
originalStatus: "published"
publishedAt: "2026-06-04T13:41:34.293Z"
updatedAt: "2026-11-17T15:01:25.268Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 05 篇：Codex CLI、插件、App 三端联动实战

> 2026-12-23 更新。本文讲 CLI、VS Code 和桌面 App 在同一个项目里怎样接力。IDE 设置来自扩展清单，桌面版本来自 Windows 包信息，菜单可见性以实际账号和宿主为准。

[[toc]]

假设你在 VS Code 里选中一段分页代码，让 Codex 修改。切回终端后 `git diff` 为空，桌面端却显示“已完成”。这种时候先别再改一次。可能的原因有三个：文件还没保存，改动已经暂存，或者任务写在另一份工作树甚至云端。下面用同一条需求把三个入口串起来。

## 1. 先画清楚三端的关系

```mermaid
flowchart TD
  A["同一条需求"] --> B["CLI<br/>目录、命令、测试和 Git"]
  A --> C["IDE 扩展<br/>选区、当前文件和局部讨论"]
  A --> D["桌面 App<br/>任务列表、工作树和审阅"]
  B --> E{"是否在同一执行环境"}
  C --> E
  D --> E
  E --> F["同一工作树<br/>核对保存状态、暂存区与写入顺序"]
  E --> G["不同工作树或 Cloud<br/>核对基线、变更来源和交接方式"]
```

这里的“插件”主要指编辑器的 `openai.chatgpt` 扩展。`codex plugin list` 看到的是 Codex 插件，里面可能包含技能、MCP 或其他组件。它不会替你列出 VS Code 的扩展版本。

| 想做的事 | 优先入口 | 完成的判据 |
|---|---|---|
| 查安装、PATH、当前仓库和脚本 | CLI | 路径、分支、当前提交和命令结果清楚 |
| 解释当前函数、追踪一次调用 | IDE | 引用的文件、选区和工作区正确 |
| 同时处理两条独立需求 | App 的独立工作树或 CLI 的 `--worktree` | 两个任务的目录和写入范围可区分 |
| 继续原线程 | 原入口恢复，或使用支持的接力功能 | 能指出原来的线程、基线和已完成工作 |
| 让任务在其他环境运行 | 已配置的 Cloud 环境或获授权的远程主机 | 目标仓库、依赖、权限、分支和验证结果可追溯 |
| 确认改动能合并 | 在实际产生改动的目录审查 Git，并对集成结果再验证 | 能对应到具体差异、命令和退出状态 |

## 2. 一张可以复查的版本表

| 核对对象 | 2026-12-23 的结果 | 这项结果不能说明什么 |
|---|---|---|
| npm `latest` 与 GitHub 稳定标签 | `0.180.0` | 不能证明机器上的程序已更新 |
| 终端 PATH 命令 | `codex-cli 0.177.4` | 不能代表 App 或 IDE 自带的执行端 |
| 官方 Windows x64 独立包 | `codex-cli 0.180.0`，单独核对帮助 | 不能表示本机旧 CLI 已替换 |
| VS Code Marketplace 与本机较新扩展包 | `openai.chatgpt 26.51218.51550`，声明 VS Code `^1.96.2` | 安装目录同时有旧包时，仍要看当前窗口启用版本 |
| Windows 应用包 | `OpenAI.Codex 26.1215.9514.0` | 不能从包号推断远端功能是否向这个账号开放 |

```powershell
Get-Command codex -All | Select-Object CommandType, Source
codex --version
npm view @openai/codex version --registry=https://registry.npmjs.org
Get-AppxPackage -Name OpenAI.Codex | Select-Object Name, Version
```

需要查 VS Code 时，可以在扩展页按 `@id:openai.chatgpt` 搜索，核对发布者 OpenAI。命令行工具配置好后，也可以使用下面的查询。远程开发窗口还要区分本地、WSL 和 SSH 主机上的安装位置。

```powershell
code --list-extensions --show-versions | Select-String '^openai\.chatgpt@'
```

新装扩展可从扩展页安装，也可在 VS Code 快速打开框输入 `ext install openai.chatgpt`。其他兼容编辑器的市场、扩展宿主与菜单可能有差别。不要用一份 VS Code 测试结果保证所有编辑器都支持相同设置。

## 3. 第一项对照实验，在每端找出目标工作树

在 CLI 窗口、编辑器集成终端和 App 对应任务的本地终端分别执行下列命令。对 Cloud 任务，让它报告对应环境的信息，避免把本地终端的结果算在 Cloud 上。

```powershell
Get-Location
git rev-parse --show-toplevel
git rev-parse --git-dir
git branch --show-current
git rev-parse --short HEAD
git worktree list
git status --short --branch
```

| 比较结果 | 下一步 |
|---|---|
| 根路径相同、提交相同 | 检查 IDE 缓冲区有没有保存、是否已有暂存或未跟踪文件 |
| 提交相同、路径不同 | 两边可能从同一提交建立了独立工作树。比较各自的状态 |
| 根路径相同、当前目录不同 | 项目配置、`AGENTS.md`、相对路径和 npm 包目录可能不同 |
| 目录是 `C:\...` 和 `/mnt/c/...` | 可能映射到同一批文件，但执行程序、用户目录和环境不同 |
| 分支名为空 | 可能处于 detached HEAD，记录提交和目录再决定如何保存 |
| 只有云端有变化 | 先审查云端差异及来源，再使用支持的方式接回，不要在本地重做一遍 |

**同一个 Git 提交只证明起点相同。** 验证本地是否真的拿到了改动，需同时看磁盘文件、未暂存差异、暂存区和未跟踪文件。

## 4. 理清共享配置与会话状态

### 4.1 三类长期文件

| 文件或存储 | 职责 | 跨端复用的条件 |
|---|---|---|
| `$CODEX_HOME/config.toml`、独立 profile | 用户偏好、提供方、工具、权限 | 指向同一配置根并由该宿主加载。一次启动指定的 profile 不会自动传给另一窗口 |
| 登录凭据存储 | 身份认证 | 取决于账号、组织、凭据后端和执行主机。使用系统凭据库时可以没有可读的认证文件 |
| `AGENTS.md` 和项目 `.codex/config.toml` | 协作规则和项目配置 | 仓库版本、项目根、当前目录、信任状态和入口支持一致 |

用户级 `AGENTS.md` 适合语言偏好，仓库根目录放构建、测试与提交规范，子目录放模块例外。项目 TOML 只适合允许项目控制的设置，`model_provider` 和 `model_providers` 会在项目层被过滤。完整字段和过滤规则见 [第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）](/console/articles/ai-agent-codex-codex-edeadb5e)。

### 4.2 四件不应假设同步的事

1. **线程身份**。标题重名不代表同一会话。优先用精确线程 ID，检查账号、工作区和本地或云端来源。
2. **启动覆盖**。在 PowerShell 用 `codex --profile readonly_audit` 不会自动修改 IDE 中已开启的线程。
3. **授权状态**。ChatGPT 登录、公司网关、Git 远端和 MCP OAuth 分别核实，不能仅复制 `auth.json`。
4. **保存状态**。IDE 里尚未保存的内容、App 的独立工作树和 Cloud 文件不一定是原目录当前能读到的文件。

### 4.3 一份最小规则示例

把适合项目的约定写进对应仓库的 `AGENTS.md`，同一平台的按钮和私人路径留在各自环境。下面仅为样例，项目已有规则时不要整份覆盖。

```markdown
## 修改文章列表时
- 先查路由、筛选状态和 API 参数，确认哪一层拥有当前页码。
- 前端脚本从 frontend/package.json 查，后端脚本从 backend/package.json 查。
- 保留工作树已有修改。未经要求，不提交、不推送、不改生产数据。
- 交付时给出改动文件、实际运行的检查和未覆盖项。
```

## 5. CLI 负责建立基线和独立复核

先从目标仓库执行以下命令。诊断可能访问网络，需符合所在环境的规定。

```powershell
codex login status
codex doctor --summary
codex plugin list
codex mcp list
codex --sandbox read-only --ask-for-approval never
```

进入会话后，用 `/pwd` 看工作位置，`/status` 看模型和权限，`/debug-config` 查覆盖来源，`/warnings` 查被忽略的设置。要带入编辑器上下文，可在支持的连接中使用 `/ide`。若没有连接，直接指明文件和函数。

### 5.1 第一次只问事实

```text
请从当前工作树追踪文章列表切换分类后的页码传递。
找出路由入口、前端状态、请求参数和服务端分页处理。
逐条列出文件位置、已确认事实和还需验证的猜测。只读，不改文件。
```

记录它提到的文件路径。回到编辑器打开这些文件，核对请求参数是否真的按它的描述生成。若路径对不上，先返回第 3 节。

### 5.2 安排写入时指定一个入口

同一份工作树只让一个任务负责写入目标文件。第二个入口只做解释或查看差异。要同时尝试另一种修改方案，选择独立工作树，明确哪个任务负责最后集成。

0.180.0 的 `codex exec --trust` 会持久保存信任，即使并用 `--ephemeral` 也不会自动撤销。`workspace-write` 和是否信任项目配置分开判断。要人工处理审批，交互会话检查 `approvals_reviewer = 'user'` 和 `approval_policy = 'on-request'`。非交互 `exec` 不会为需要人处理的请求一直等待。

## 6. IDE 负责选区、文件和定点修改

### 6.1 先指定上下文再提问

1. 在正确的工作树打开列表组件。先保存要让其他进程读到的内容，确认标签页对应的绝对路径。
2. 选中筛选变化的回调，使用 **Add to Codex Chat**，再用 **Add File to Codex Chat** 补充分页封装或测试文件。
3. 提示里写清入口事件、预期页码、不能改动的范围，并要求确认引用的文件。
4. 把范围限制在所属组件或状态管理层。若已有通用组件被多个页面复用，优先验证业务调用方式。

```text
选区是分类切换回调，附加文件是当前列表使用的查询封装。
从第 4 页切到仅 1 页的分类时，应先回第一页并且只请求一次。
先确认页码由谁维护，再改最小范围。不要改全局表格组件或接口契约。
请覆盖切换分类、同分类翻页、清空筛选三种场景，说明如何避免旧请求覆盖新结果。
```

### 6.2 这个版本声明的 8 个设置

下表来自 26.51218.51550 扩展的 `contributes.configuration`，可在 VS Code 设置中搜索完整键名。设置写在编辑器配置，和 Codex TOML 分开。

| 设置名 | 默认值或可选值 | 作用 |
|---|---|---|
| `chatgpt.commentCodeLensEnabled` | `true` | 在适用的 TODO 注释上显示实现入口，仍受上下文限制 |
| `chatgpt.openOnStartup` | `false` | 扩展启动完成后是否聚焦侧边栏 |
| `chatgpt.followUpQueueMode` | 默认 `queue`，还支持 `steer`、`interrupt` | 新消息排队、引导当前执行或中断当前执行 |
| `chatgpt.composerEnterBehavior` | 默认 `enter`，还支持 `cmdIfMultiline`、`cmdAlways` | 管理输入框回车发送和多行编辑行为 |
| `chatgpt.reviewDelivery` | 默认 `inline`，另有 `detached` | 尽可能在原对话审查，或另开审查对话 |
| `chatgpt.localeOverride` | 默认空 | 界面语言覆盖，空值沿用自动检测 |
| `chatgpt.cliExecutable` | 默认空，应用范围受限 | 给 CLI 开发调试使用，随意指定可能导致扩展部分行为异常 |
| `chatgpt.runCodexInWindowsSubsystemForLinux` | `false`，已弃用 | 新的 WSL 工作方式用 Microsoft WSL 扩展重新打开目录。关闭旧设置可回到 Windows，修改触发重载 |

例如，想减少多行文本误发、又希望审查单独开线程，可以只把以下三项合并到现有设置中。

```json
{
  "chatgpt.followUpQueueMode": "queue",
  "chatgpt.composerEnterBehavior": "cmdIfMultiline",
  "chatgpt.reviewDelivery": "detached"
}
```

该版本的设置帮助还说明，任务进行中可用 `Ctrl+Shift+Enter`（macOS 为 `Cmd+Shift+Enter`）临时反转一次跟进消息的发送方式。提交前看输入框提示，检查编辑器是否有快捷键冲突。排队的“稍后补测试”和需要立即生效的“停止修改这个文件”有不同的时效。

### 6.3 从命令面板找常用操作

| 用途 | 命令 ID | 核对重点 |
|---|---|---|
| 打开侧栏 | `chatgpt.openSidebar` | 当前窗口是否启用扩展 |
| 打开命令菜单 | `chatgpt.openCommandMenu` | 看本端真正可用的命令 |
| 新建面板 | `chatgpt.newCodexPanel` | 检查项目和会话来源 |
| 新聊天 | `chatgpt.newChat` | 快捷键由焦点与上下文决定 |
| 加入选区 | `chatgpt.addToThread` | 确认选中的内容和目标对话 |
| 加入文件 | `chatgpt.addFileToThread` | 看文件是否来自当前工作树，避开敏感内容 |

扩展声明了命令不等于所有命令总能从面板直接调用。`chatgpt.implementTodo` 在本包的命令声明里有启用条件限制，查 TODO 入口时还要核对 CodeLens 和当前编辑器状态。不要把 CLI 的斜杠命令表逐条搬进 IDE。

## 7. 桌面 App 负责组织任务和审阅

### 7.1 继续原来的本地改动

在 App 选择与编辑器一致的项目和实际目录。若当前版本支持，可从终端会话用 `/app` 接续。`codex app .` 用于打开当前工作区，缺少程序时可能进入安装流程。单纯打开同一路径不能证明已接续同一线程。

回到文章列表的例子，先看原组件有无变化，再查新增测试。检查测试名称和实际断言是否覆盖“第 4 页切换到 1 页分类”。如果只有“能够渲染”的测试，仍需补齐边界。

### 7.2 在独立工作树评估第二种方案

如果想比较“在筛选回调重置”和“在请求封装统一重置”，先固定基线，再让两个任务各自使用独立的工作树。方案 A 允许编辑业务组件，方案 B 先只读评估公共封装的调用范围。比较请求次数、可复用性和影响面，选定一条再合并。不要同时应用两套修复，否则可能出现重复请求。

### 7.3 委派到 Cloud

使用客户端提供的云端任务入口前，核对仓库连接、分支、基线、环境准备、可用凭据和网络策略。当前 Windows CLI 在支持条件下可通过实验性的 `/agents` 集成打开 Cloud 聊天。0.174.0 引入 `codex --cloud` 和 `codex resume --cloud`，0.175.0 支持 `codex exec --cloud`。已经移除旧的 `codex cloud` 和 `codex apply` 命令。

Cloud 返回结果后核对差异并按宿主支持的方式接回本地，再重新验证。`--remote` 表示连接已有的 app-server，和选择 Cloud 环境用途不同。平台细节见 [第 08 篇：Codex 桌面 App 当前功能与 Windows 实战](/console/articles/ai-agent-codex-desktop-app-windows-workflow-20260726)。

## 8. 最后回到真实工作树验收

```powershell
git status --short --branch
git diff --stat
git diff --cached --stat
git diff --check
git diff --cached --check
npm --prefix frontend run
```

本例的前端拥有独立 `package.json`，最后一条只列脚本。根据实际项目运行相应测试和构建。使用 `codex review --uncommitted` 时，当前工作树的已暂存、未暂存和未跟踪文件都可能进入审阅范围，先检查有没有其他人的改动。

| 用例 | 起点 | 应看到的结果 |
|---|---|---|
| 切换分类 | 全部文章第 4 页 | 新分类请求从第 1 页开始，只发一次 |
| 正常翻页 | 已选分类第 1 页 | 第 2 页请求保留该分类，页码没有被强制改回 1 |
| 重置筛选 | 多个筛选同时生效 | 筛选恢复默认，页码与界面一致 |
| 快速切换 | A 响应慢、B 响应快 | 迟到的 A 结果不能覆盖 B |
| 空结果 | 目标分类没有文章 | 空状态与分页总数一致，不保留旧列表 |

自动化无法覆盖的项目写清楚。没有授权时不启动浏览器。不要把“构建通过”写成“已点击真实页面验证”。

## 9. 三端不一致的排查矩阵

| 现象 | 先收集的证据 | 常见解决方向 |
|---|---|---|
| CLI 看不到 IDE 改动 | 路径、保存图标、Git 状态和工作树 | 保存文件，切到正确目录，区分暂存与未暂存 |
| IDE 报错，外部终端正常 | 扩展宿主、WSL 状态、PATH、用户目录 | 用目标环境重新打开项目，核对工具链 |
| 旧线程仍显示以前的模型 | Provider、账号、线程 ID | 新建短会话对照，核对用户主配置和显式覆盖 |
| CLI 能连 MCP，App 不行 | 运行主机、可执行文件路径、授权与环境变量是否存在 | 在对应宿主单独核实，必要时重新授权 |
| 聊天列表缺少任务 | 工作区、登录账号、目录、归档、Cloud 来源 | 放宽本机目录筛选，查归档，确认是同一账号 |
| 更新后仍提示旧版 | 各端独立版本、`/daemon`、`/warnings` | 先确认谁在提供后台服务，避免中断正在进行的任务 |
| 参数在旧文章里存在，本机不认 | 根帮助、子命令帮助、功能开关 | 以本机版本为准，核对迁移说明 |

### 可以直接带到下一个入口的交接单

```text
执行位置：本地 / 独立工作树 / Cloud，分支与起始提交
任务范围：只处理文章列表筛选和相关测试
已改位置：文件、函数、变更意图，是否已暂存
验证记录：实际命令、退出结果、尚缺的证据
保留内容：已有无关改动、不可触碰的公共组件和生产数据
下一步：只审阅或继续指定项，需要授权时停止
```

不在交接单中粘贴私有日志、令牌和客户数据。需要分享截图时按最小范围脱敏。以前针对静态 GitHub Pages 的图片路径建议不适用于这里的全栈博客，文章媒体按站点资源策略处理。

## 10. 核对依据

- [Visual Studio Marketplace 的 OpenAI 扩展](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt)与本机同版本包的 `package.json`，分别核对展示版本、编辑器要求、设置与命令声明。
- [Microsoft 在 WSL 中使用 VS Code 的说明](https://code.visualstudio.com/docs/remote/wsl)可供切换环境时查阅。远程窗口中的工具、设置与登录以该环境为准。
- OpenAI 发布说明　[0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0)、[0.174.0](https://github.com/openai/codex/releases/tag/rust-v0.174.0)、[0.175.0](https://github.com/openai/codex/releases/tag/rust-v0.175.0)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[命令入口](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/main.rs)、[终端斜杠命令](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)
- 初次安装看 [第 01 篇：Codex CLI 第一日开发实战](/console/articles/ai-agent-codex-codex-cli-10e9408b)，旧网关迁移看 [第 04 篇：Codex 多线路接入与迁移总手册](/console/articles/ai-agent-codex-codex-94189641)，参数归属看 [第 06 篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)。
