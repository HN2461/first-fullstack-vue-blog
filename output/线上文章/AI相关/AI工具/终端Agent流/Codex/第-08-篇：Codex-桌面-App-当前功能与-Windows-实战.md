---
title: "第 08 篇：Codex 桌面 App 当前功能与 Windows 实战"
slug: "ai-agent-codex-desktop-app-windows-workflow-20260726"
summary: "按 2026 年 12 月产品变更和 Windows 安装包核对桌面入口。详解本地与工作树、Cloud 资格、远控、WSL 发行版、审阅与桌面授权，补充音视频、共享用量和 Intel Mac 支持时间。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "Browser"
  - "Codex"
  - "Scheduled tasks"
  - "Windows"
  - "Worktree"
  - "桌面 App"
status: "published"
sortOrder: 80
cover: ""
originalId: "6a6b691f4bf50146e9b95e6c"
originalSlug: "ai-agent-codex-desktop-app-windows-workflow-20260726"
originalStatus: "published"
publishedAt: "2026-07-30T15:09:19.559Z"
updatedAt: "2026-11-17T15:01:25.192Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 08 篇：Codex 桌面 App 当前功能与 Windows 实战

> 2026-12-23 更新。本篇面向使用 Windows 的开发者。产品能力按 OpenAI 帮助中心和发布记录核对，桌面包版本来自系统查询，未逐项操作客户端界面。

[[toc]]

如果准备在 Windows 上修一个项目，最先确认两件事：**你打开了哪一份文件，任务实际在哪台机器执行。** 将任务放进新的工作树、远程控制本机、委派给 Cloud 都可以让你切换窗口继续工作，文件归属和机器休眠后的结果却完全不同。

## 1. 为什么桌面上看到的是 ChatGPT，包名仍是 OpenAI.Codex

Windows 的 [Microsoft Store 产品页](https://apps.microsoft.com/detail/9PLM9XGG6VKS)把 Codex 作为 ChatGPT 中的软件开发入口介绍。当前 [OpenAI 帮助中心](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)也指引用户在 ChatGPT 桌面应用里选择 Codex，保留独立标签和聊天历史。Windows 应用包仍可以名为 `OpenAI.Codex`。

2026 年 12 月 14 日发布记录宣布在符合条件的账号中逐步合并 Chat 和 Work 的体验。**Codex 仍保留独立入口。** 旧截图里并排的 Chat、Work 和 Codex 三个入口不再适合作为所有人必须看到的布局。不同套餐、企业开关和批次会影响显示。

### 1.1 四个版本各查各的

| 对象 | 本轮读到的版本 | 用来回答的问题 |
|---|---|---|
| Windows 应用包 | `OpenAI.Codex 26.1215.9514.0` | 系统当前登记了哪一版桌面应用 |
| PowerShell 当前 CLI | `codex-cli 0.177.4` | 终端直接输入 `codex` 会走哪一版 |
| npm 稳定 CLI | `0.180.0` | 官方已经发布到哪个版本 |
| VS Code 官方扩展 | `openai.chatgpt 26.51218.51550` | Marketplace 与本机较新安装包的版本，活动窗口仍需另查 |

这些结果来自安装包和发布资料。下文的工作流用于操作时对照，按钮名称与入口顺序以正在运行的版本为准。

## 2. Windows 安装、启动与更新

### 2.1 先查安装包和命令

```powershell
Get-AppxPackage -Name OpenAI.Codex |
  Select-Object Name, Version, Architecture
Get-Command codex -All | Select-Object Source
codex --version
codex app --help
```

Store 包查询为空时先检查 Windows 当前用户和安装渠道。若使用企业托管版本，联系管理员核对批准的构建与 MDM 分发状态。不要把 Chromium 运行时文件版本和桌面产品版本放在同一列比较。

### 2.2 打开项目或接着对话

以下命令用于实际启动应用。当前版本在没有安装 App 时可能打开安装流程。只查语法请用上面的帮助。

```powershell
codex app .
codex app 'C:\Projects\example-blog'
```

第一条传入当前目录，第二条传入指定工作区。希望延续当前 CLI 对话时，先检查支持的 Windows 或 macOS 终端里有没有 `/app`。仅打开同名项目，不能推断聊天已经接续。

### 2.3 更新后最值得核对什么

1. 查看应用内的版本、更新说明和系统商店可用更新。优先按原安装渠道更新。企业设备还要确认组织允许的版本。
2. 回到之前的项目，确认选择了相同账号和工作区，检查本地文件是否仍在原位置。
3. 取一个没有敏感资料的项目做只读对照，记录执行系统、Git 根目录、当前提交和可见工具。
4. 只有一个入口异常时，先核对它自己的版本与后台连接。`codex update` 面向 CLI 和相应的托管后台，不能替代桌面商店更新，重启还可能中断会话。

### 2.4 macOS 用户也要检查处理器架构

OpenAI 在 2026 年 12 月 18 日公告，将于 **2027 年 1 月 15 日**结束对 Intel Mac 上 ChatGPT 桌面应用、Codex CLI（含 `codex exec`）和 Codex IDE 扩展的官方支持。公告说明不会主动禁用已有安装。Apple Silicon 机器误装 Intel 版本的，可在同一台机器改装原生构建。该时间点与 Windows 支持无关。

## 3. Local、Worktree、Cloud 和 Remote 一次分清

| 方式 | 文件实际在哪里 | 电脑休眠后 | 启动前核对 |
|---|---|---|---|
| Local | 当前主机上的原项目目录 | 依赖这台机器的执行通常会受影响 | 已有差异、分支、工具链、文件权限 |
| 本机 Worktree | 同一 Git 仓库的另一工作目录 | 仍依赖本机 | 起始提交、工作树路径、依赖与配置 |
| Codex Cloud | OpenAI 托管的计算机和已发布的云环境 | 云任务可以继续 | Cloud 权限、代码来源、环境、网络和凭据 |
| Remote Control | 被控制的目标主机 | 目标主机休眠、断线或权限失效会影响访问 | 目标设备、登录工作区、发现与控制授权 |
| SSH 开发环境 | 项目所在远程主机 | 取决于远端任务、连接方式和会话存续 | 远端路径、用户身份、依赖与权限 |

**判断题。** “想合上笔记本，让测试继续运行”需要能独立运行的执行环境。手机能看见你电脑上的 Codex，并不能让休眠中的电脑继续跑构建。符合条件又能把仓库交给托管环境时，可以用 Cloud。必须使用内网 Windows 软件时，要让获准的 Windows 主机保持可用。

### 3.1 多文件夹项目

如果客户端提供 Edit project 或主目录选择，可以把相关目录放进同一个项目视图。先选主目录，再检查 Git 和规则发现落在哪儿。额外目录可作为上下文来源，访问范围由权限控制。不要默认它会把两个仓库合成一个提交，也不要假设次目录里的配置覆盖所有任务。

- **同一仓库下的 `frontend` 和 `backend`**，优先打开仓库根。两端分别看自己的 `package.json`、锁文件和测试命令。
- **两个独立仓库**，逐个查根路径、远端、分支和待提交文件，分别交付，约定接口兼容次序。
- **文档在另一个目录**，先说明只读范围。不要为读一份文档把整个家目录设成可写。

### 3.2 在当前目录工作

适合需要直接使用本机未提交修改、现有依赖、运行中的服务和本地数据库的情况。先让 Codex 只读回答下面的问题。

```text
请报告自己实际使用的操作系统、shell、当前目录、Git 工作树根、分支、
当前提交和已有差异。指出代码入口与测试脚本，不要读取私人凭据或修改文件。
```

把回答与本机终端对照。若目录不同，先解决目标选择再让它写。

### 3.3 在独立工作树开第二个任务

Git worktree 为同一仓库提供不同的工作目录与暂存区，仍共享对象和部分仓库状态。适合并行实现或在干净基线上验证旧问题。创建时确认所选提交、分支、是否带入原目录改动以及 setup 脚本。

```powershell
git worktree list
git rev-parse --show-toplevel
git rev-parse --short HEAD
git branch --show-current
git status --short --branch
```

新工作树若处于 detached HEAD，先决定如何保留结果，再做清理。源目录的未跟踪文件、被忽略的依赖、认证文件或本地环境变量不会因 Git 提交自动齐备。部分客户端提供 `.worktreeinclude` 或类似准备机制，只列确有必要的可复制内容，勿通配复制密钥和运行数据。

旧版记录里的自动清理数量和归档后快照保留方式不应视为备份承诺。关闭、归档或清理任务前，先确认变更已进入预期分支、可靠补丁或其他可恢复材料，再核对原目录和新目录的状态。

### 3.4 将任务交给 Cloud

根据当前 Codex 帮助页，Codex 本身覆盖包括 Free、Go 在内的 ChatGPT 计划。**Cloud 不包含在 Free 和 Go 中**。Cloud 面向符合条件的 Plus、各 Pro 档、Business、Enterprise、Healthcare 与教育账号，仍需满足上线批次和工作区策略。

1. 在桌面或网页准备并发布云环境。检查仓库权限、默认分支、安装脚本、锁文件、网络访问和任务确实需要的配置。
2. 选择一项没有生产副作用的任务，例如在测试环境复现已知失败。确认目标提交，必要时明确携带哪些本地变更。
3. 可从支持的桌面、网页或移动端启动与继续任务。运行后检查实际提交、日志与测试输出。
4. 取回差异并在目标工作树复测。CI 环境、云环境和个人 Windows 机器可能缺少彼此的工具链。
5. 云端结果审核通过后，按项目授权决定是否合并、提交或发起 PR。不要把云任务完成理解为生产已经更新。

企业工作区的 Cloud 访问可以和本地 Codex 分开控制。尚未启用的 Enterprise 工作区默认关闭 Cloud。创建或编辑工作区共享环境还需 Manage workspace environments 权限。Guest、K–12 和 Enterprise 仅查看席位不能创建云环境。遇到缺少入口，先查角色再重装应用。

### 3.5 在执行环境之间交接

如果当前客户端提供 Handoff，先确认源和目标确实是匹配的 Git 项目。常见场景包括将本机改动移入独立工作树，或把同一项目交给已连接的远程主机。具体能否带入未提交文件以确认页为准。无对应入口时，可用已审阅的分支、提交或补丁交接。

交接前后都检查仓库根、当前提交、分支、未跟踪文件、目标端依赖、环境变量和授权。不要只交接聊天摘要。目标主机完全可能理解要做什么，却没有对应文件。

## 4. Windows 原生和 WSL，应按项目选

| 条件 | 优先考虑 | 原因 |
|---|---|---|
| 代码在 Windows 盘，依赖 PowerShell、Visual Studio 或 Windows SDK | Windows 原生 | 路径、SDK 和本地服务一致 |
| 代码在 Linux 家目录，依赖 Bash、Linux 包、容器工具 | WSL 2 | 减少跨系统路径和执行权限问题 |
| 多个 WSL 发行版共存 | 明确选择项目所在发行版 | 每个发行版有自己的用户、工具链、依赖和配置 |
| 既要操作 Windows 应用又要构建 Linux 服务 | 分开说明两个任务的执行端 | 桌面控制权限和 Linux 命令权限分别核实 |

### 4.1 分别查两套环境

Windows PowerShell 中执行以下命令。

```powershell
wsl.exe --list --verbose
Get-Location
Get-Command git, node, npm, codex | Select-Object Name, Source
git rev-parse --show-toplevel
git rev-parse --short HEAD
```

在真正运行任务的 WSL 终端中对照以下结果。

```bash
pwd
uname -s
command -v git node npm codex
git rev-parse --show-toplevel
git rev-parse --short HEAD
printf '%s\n' "${CODEX_HOME:-$HOME/.codex}"
```

App 的集成终端和任务执行端可以不同。看到 PowerShell 提示符时，仍需让目标任务自己报告 cwd 和 Git 根。Windows 盘映射到 `/mnt/c` 不代表两端共用 `node_modules`、`~/.codex` 或系统凭据库。出现原生依赖错误时，先确认实际运行环境和锁文件，不直接互拷两套依赖。

### 4.2 新版 VS Code 的 WSL 入口

本文核对的 `openai.chatgpt 26.51218.51550` 已把 `chatgpt.runCodexInWindowsSubsystemForLinux` 标为 Deprecated。需要在 WSL 工作，使用 Microsoft WSL 扩展在所需发行版中重新打开项目文件夹。旧选项关闭可返回 Windows，修改它会重载窗口。桌面应用有自己的 WSL 发行版选择，不能靠 VS Code 的一个设置统一三端。

### 4.3 哪个权限在阻止操作

`[windows] sandbox` 指 Windows 沙箱实现，任务的读写范围看 `sandbox_mode` 或命名权限。能在终端写项目文件，不表示能点击另一个桌面程序。再区分 `approval_policy` 和 `approvals_reviewer`。符合条件时 App 输入区审批菜单可选 **Approve for me**，由独立审核器检查部分需要审批的动作。组织限制和其他确认仍可能存在。

## 5. 把环境准备和日常动作分开

Local environments 可以把新工作树初始化与手动执行的动作分开。维护已有项目时，先审阅仓库内的环境配置，确认客户端识别的是实际根目录。安装依赖可能执行第三方生命周期脚本，先核对锁文件、包管理器和仓库可信度。

以独立前后端的博客为例，可把下面的动作写进团队说明，再按客户端支持情况配置为本地动作。

| 动作 | 在仓库根目录运行 | 说明 |
|---|---|---|
| 查可用脚本 | `npm --prefix frontend run`、`npm --prefix backend run` | 先确认项目真实支持的命令 |
| 前端编译 | `npm --prefix frontend run build` | 验证编译与构建，不替代页面验收 |
| 后端测试 | `npm --prefix backend run test` | 先确认测试数据库和外部依赖隔离 |
| 核对工作区 | `git status --short --branch` | 识别测试或构建产生的额外文件 |

新目录有锁文件且确实需要初始化时，再考虑对相应子项目运行 `npm ci`。它会重建对应依赖目录，不适合每次切换任务都自动运行。两个工作树即使代码目录隔离，仍可能争用同一端口、数据库和上传目录。给每个任务选独立的测试资源。

## 6. 编辑、Review、Git 与 PR

### 6.1 点选文本和标注的适用范围

在支持直接编辑的 Markdown、代码或差异视图中，选中一小段并写出预期、不能改的含义和检查方法。跨文件行为改动则回到线程交代影响范围，避免多条独立标注彼此冲突。

```text
只改选中段落里关于审批默认值的描述。注明 0.176 与 0.180
适用条件的区别。保留其余段落、标题和原始链接，并核对引用。
```

### 6.2 提交前切到正确的审阅范围

| 查看对象 | Git 对照命令 | 最容易漏掉 |
|---|---|---|
| 工作区未暂存内容 | `git diff` | 已暂存差异、未跟踪文件 |
| 准备提交的内容 | `git diff --cached` | 尚未暂存的测试或修复 |
| 文件状态 | `git status --short` | 单看文件名无法知道改动意图 |
| 与基准分支比较 | `git diff main...HEAD` | 仅比较提交历史，未提交变更需另查 |
| 最近一次提交 | `git show --stat HEAD` | 统计不能代替逐行审查 |

App 若提供 Last turn，只能用它辅助定位最近一轮。真正提交前看全部暂存区、目标分支和实际差异。`/review` 或审查面板适合提出问题，仍需自己确认触发条件并运行测试。

### 6.3 PR Chat

在支持 GitHub PR 上下文的入口，先确认仓库、PR 号、源分支和基准分支。依赖 GitHub CLI 的流程可用 `gh auth status` 核对状态，不复制凭据内容。已连接应用或组织角色也要具备对应仓库权限。把建议补丁、接受修改、发送评论和提交 PR 审核分开处理，发送前确认接收对象和授权。

## 7. 选择看图、浏览器还是桌面控制

| 入口 | 适合做什么 | 权限与验证 |
|---|---|---|
| 图片或窗口上下文（Appshots） | 给出某时刻的窗口、布局和可用文本 | 先裁掉敏感区域，只能说明采集时刻的状态 |
| 内置浏览器 | 在获准范围预览、浏览和标注网页 | 确认当前浏览器身份，不假定继承日常浏览器登录 |
| 浏览器扩展 | 使用用户选择的已有标签页和上下文 | 真实账号可能已登录，外部动作需单独确认 |
| Site tools / WebMCP | 使用网站直接提供的结构化操作 | 需要支持的站点、账号和模型，发布说明限定在内置浏览器 |
| Developer mode | 针对真实交互查看控制台、网络、DOM、样式或性能 | 仅在确有需要并获准时启用，额外调试访问可能受组织限制 |
| Computer Use | 需要可视界面操作的桌面应用 | 按具体应用授权，留意前台、系统权限与隐私 |

0.180.0 CLI 的 `features list` 里某项显示 stable，无法证明 Windows App 正好有对应按钮。网页版插件、浏览器扩展、网站工具和桌面操作也是不同的授权链。

### 7.1 Windows 的实际注意事项

按前台操作安排 Windows 桌面任务。保持目标会话可用，关闭无关的隐私窗口，避免同时抢用鼠标键盘。先用一个可回退的测试文件确认目标程序与焦点。不把 macOS 的锁屏使用说明套用到 Windows，不把操作系统授权和管理员确认交给自动点击。

### 7.2 有网页验证授权时怎么做

只打开故障相关的页面和状态，用最短步骤复现。优先看已知输入和异常结果，必要时才采集网络或控制台数据。记录最小证据，结束后清理测试资源。若项目规则要求单独授权，不能把“修前端问题”当作浏览器操作许可。

同一段视频也能成为证据。2026 年 12 月 11 日发布记录介绍 GPT-6.3 Astra 的音频与视频理解。符合条件的用户可上传脱敏录屏，让它按时间点描述异常前后的可见变化。音频和视频权限会随入口、模型、工作区变化，输出可能不完整，重要细节应对照原始录制核实。

## 8. 语音、持续任务与日常重复工作

**听写、Voice 和上传音频**分别解决输入文字、进行实时对话、分析已有录音。语音下达的任务照常受权限、审批和用量规则控制。适用灵活计费时，连接 Voice 的时间还可能另计。高影响的指令先核对转写内容、目标分支和范围。

**目标、持续模式和计划任务**也有不同用途。一次大改造用目标列明验收项，GPT-6.3 Astra 支持的持续模式可以给复杂请求更长处理时间。每周汇总等重复工作再考虑 Scheduled tasks，先核对该入口的运行位置、可用触发器、账号和组织权限。

| 重复任务需要定义什么 | 低风险例子 |
|---|---|
| 输入和时间范围 | 本周项目里已经完成的提交 |
| 执行环境 | 只读工作树、明确的基准分支和时区 |
| 允许的操作 | 生成本地草稿，不发送消息、不部署 |
| 成功条件 | 每项结论都能回到一个提交及验证记录 |
| 失败处理 | 缺少仓库、登录或权限时记录原因，不猜测结果 |

需要本地文件的任务仍依赖主机、项目目录和执行服务。事件触发、定时频率和共享能力以所在产品为准。旧文章把 ChatGPT Work 的某些事件触发直接当成所有 Codex 本地任务的能力，这类用法需要逐个核对。

## 9. 插件、技能、MCP 和连接器排查

安装目录里出现一个插件，未必代表所有组件已经可以调用。先查安装与启用，再查工具发现、第三方登录、角色授权和目标资源范围。

| 能看到的东西 | 下一项检查 |
|---|---|
| 插件显示 Available | 管理员允许适用角色安装，检查本人是否已装 |
| 插件显示 Installed | 可能由组织按角色安装，关联应用仍需要相应许可 |
| 有 Skill，找不到工具 | 检查是否只提供说明，实际 MCP 或应用是否启用 |
| 服务已 connected，任务却失败 | 看工具名单、资源范围、是否需要 OAuth 或审批 |
| CLI 可以，App 不行 | 比较主机、工作目录、配置根、进程环境和登录账号 |

Record & Replay 在官方最初发布时面向符合条件的 macOS 环境，依赖 Computer Use，可把演示整理成可复用技能。Windows 上有桌面控制不代表也有录制生成技能入口。长期规则仍适合写入 `AGENTS.md`，重复流程按需组织成技能或插件。

## 10. Remote、Cloud 与设备配对

Remote 用来连接获准的目标主机。先确认两端登录身份、工作区、需要控制的设备，以及发现与控制设置。按当前产品给出的配对流程操作，二维码、验证码和授权链接都按敏感信息处理。完成后在目标主机核对允许的设备和实际控制范围。

| 故障 | 先检查 | 不要假定 |
|---|---|---|
| 设备不可见 | 主机是否在线、工作区是否相同、是否允许发现 | 能登录就一定允许远程控制 |
| 只能看进度，无法操作 | 主机控制权限、目标应用、前台和锁屏状态 | 远程会话自动拥有全部系统权限 |
| Cloud 能运行，本机文件没更新 | 任务使用的仓库和环境、差异有没有接回 | 云端文件系统与本地目录自动同步 |
| 手机可以查看，合盖后任务停了 | 任务到底在 Cloud 还是个人主机 | 手机界面就代表云端执行 |
| CLI 的远控帮助写着 experimental | 此处是命令行实现的发布阶段 | 用它判断全部桌面与移动产品的可用性 |

CLI 0.171.0 增加 `/rc` 和 `/remote`。0.180.0 的 `codex remote-control` 与 `codex app-server` 根帮助仍标为实验。日常使用优先走平台提供的连接设置。请勿向公网暴露未认证的本地服务。

## 11. 一份 Windows 实战验收单

1. 在本机 Local 读取目标代码，用 `git status --short --branch` 记下已有差异。核对需求和可写范围。
2. 若要比较另一种实现，创建独立工作树，明确基线和测试资源。需要云端持续执行时，改为检查已授权的 Cloud 环境。
3. 在实际工作目录运行项目要求的测试与构建，记录命令、退出结果和未验证项。不能从原目录测试成功推断另一工作树也成功。
4. 用差异面板和 Git 对照文件。只暂存目标变更，保留其他人的修改。涉及 PR 或外部动作时确认权限与接收方。
5. 进入 Settings → Usage 或对应的用量与计费页面，核对使用上限、重置时间和适用额度。ChatGPT 登录下自动审核安全检查本身不占套餐额度，模型任务仍会产生用量。API Key 的费用另计。
6. 若要归档或关闭任务，先确认结果已保留、没有遗留进程或排队输入、目标机器可以安全离开。

## 12. 官方资料和版本边界

- [Codex 的账户、Windows、Cloud 与自动审核说明](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)、[ChatGPT 发布说明](https://help.openai.com/en/articles/6825453-chatgpt-release-notes)。可按 2026-12-18、12-14、12-11、09-29、08-31、06-18、05-29 和 05-21 查对应产品变化。
- [GPT-6.3 Astra 与持续模式](https://openai.com/index/introducing-gpt-6-3-astra/)、[插件与应用权限](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt-and-codex)、[用量重置](https://help.openai.com/en/articles/20001498-how-resets-work-in-codex)。
- [Microsoft WSL 扩展指南](https://code.visualstudio.com/docs/remote/wsl)、[Git worktree 手册](https://git-scm.com/docs/git-worktree)、[VS Code 官方扩展](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt)。
- OpenAI 发布说明　[0.171.0](https://github.com/openai/codex/releases/tag/rust-v0.171.0)、[0.174.0](https://github.com/openai/codex/releases/tag/rust-v0.174.0)、[0.175.0](https://github.com/openai/codex/releases/tag/rust-v0.175.0)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[终端斜杠命令](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)
- 桌面端个别操作沿用已有工作流说明，当前批次、平台专属按钮和权限需要在相应客户端确认。安装包、帮助页和公开发布记录均不能代替实际界面验收。与 IDE 和终端的衔接见 [第 05 篇：Codex CLI、插件、App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17)，逐版变化见 [第 09 篇：Codex 近期功能雷达与三端快速上手](/console/articles/ai-agent-codex-current-feature-radar-20260913)。
