---
title: "第 09 篇：Codex 近期功能雷达与三端快速上手"
slug: "ai-agent-codex-current-feature-radar-20260913"
summary: "逐版追踪 0.170 至 0.180.0，解释旧云端命令移除、自动审核变化、GPT-6.3 Astra、持续模式与 MCP 长任务。附 12 月桌面和 IDE 公告、七天练习与升级核对单。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "Codex"
  - "桌面 App"
  - "VS Code"
  - "CLI"
  - "Cloud"
  - "功能追踪"
status: "published"
sortOrder: 90
cover: ""
originalId: "6aa6a8afeea462382bcdf5a3"
originalSlug: "ai-agent-codex-current-feature-radar-20260913"
originalStatus: "published"
publishedAt: "2026-09-13T13:44:41.251Z"
updatedAt: "2026-11-17T15:01:25.132Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 09 篇：Codex 近期功能雷达与三端快速上手

> 2026-12-23 更新。按 OpenAI 正式发布记录、npm 标签、Windows 独立包及 VS Code 扩展清单核对。版本发布日期使用 UTC，预发布功能单独识别。

[[toc]]

如果从 11 月的 0.169.0 升级，只记住一个版本号还不够。**优先排查旧 Cloud 命令、审批交给谁、默认模型、终端工作区和脚本的输出格式。** 这些会改变日常操作，后面再看终端快捷键和实验功能。

## 1. 现在应该拿哪一版做对照

| 来源 | 本次查询或读取的结果 | 能证明什么 |
|---|---|---|
| [npm 官方标签](https://registry.npmjs.org/-/package/@openai%2fcodex/dist-tags) | `latest=0.180.0`，`alpha=0.181.0-alpha.9` | 查询时的发布通道。预发布号更大，不代表默认安装该版 |
| [OpenAI GitHub Releases](https://github.com/openai/codex/releases/tag/rust-v0.180.0) | `rust-v0.180.0`，2026-12-23 01:47 UTC 发布 | 可按固定标签对照功能、修复和源码 |
| PowerShell 当前 PATH | `codex-cli 0.177.4` | 此终端原本使用的版本，未为更新文章自动升级 |
| 隔离核对的 Windows x64 包 | `codex-cli 0.180.0` | 逐层读取了 68 份帮助、功能列表和随包模型目录 |
| Windows 安装包 | `OpenAI.Codex 26.1215.9514.0` | 本机安装信息，不能证明所有按钮均开放 |
| [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt) | `openai.chatgpt 26.51218.51550` | 页面值与本机较新包一致，设置声明按该版本检查 |

如果你本机恰好也是 0.177.4，先读 0.178.0 到 0.180.0 三行。运行旧版 CLI 出现 `unexpected argument`，先确认子命令帮助，避免一上来改配置和权限。

## 2. 从 0.169.0 到 0.180.0 的升级路径

下表按 GitHub 的 UTC 发布日排列。每个版本号都可进入对应原始说明。只摘录会改变工作方式的部分，修复也按实际适用的入口说明。

| 版本与发布日期 | 对工作流有影响的内容 | 升级后先做什么 |
|---|---|---|
| [0.170.0](https://github.com/openai/codex/releases/tag/rust-v0.170.0)<br>2026-11-18 | 终端实时语音增加 WebRTC 协商，OTLP HTTP 导出支持刷新认证头。跨环境同名 MCP 属于实验支持。超大 WebSocket 请求可回退到 HTTP | 同名工具先确认环境。排查连接时把 HTTP 与 WebSocket 结果分开 |
| [0.171.0](https://github.com/openai/codex/releases/tag/rust-v0.171.0)<br>2026-11-20 | GPT-6.2 Sol 和 Astra 进入目录，当时默认 Sol。终端工作区默认启用，侧栏可查文档、图片和子代理。加入非 Vim 输入撤销重做、`exec --remote`、`/rc` 和 `/remote` | 旧文要求手动打开终端工作区的步骤可省略。使用远端时先确认目标主机 |
| [0.172.0](https://github.com/openai/codex/releases/tag/rust-v0.172.0)<br>2026-11-24 | 支持按 Tab 补全部分斜杠参数、跳转线程链接，任务中心可用 Shift+上下键切分组。部分可选 STDIO MCP 延后到首次调用启动。`exec resume` 恢复保存的目录、权限和工作区根 | 恢复后先核对目录和权限。工具进程未提前启动不一定是故障 |
| [0.173.0](https://github.com/openai/codex/releases/tag/rust-v0.173.0)<br>2026-12-02 | 符合条件的 MCP 连接默认共享。同步命令或 MCP 工具 Hook 可配置失败阻断。管理员可限制后台更新。状态栏支持多种对齐 | 先验证 Hook 失败时的实际结果。共享服务中不要假设每个线程都有独立状态 |
| [0.174.0](https://github.com/openai/codex/releases/tag/rust-v0.174.0)<br>2026-12-04 | `codex --cloud`、`codex resume --cloud`、新会话 `--env`。本地和 Cloud 任务集中查看。`/status` 分页展示权限、用量及限额。登录引导覆盖 Vertex AI 和兼容网关 | 先区分本地、Cloud 和远程服务。非交互运行遇到人工审批会拒绝 |
| [0.175.0](https://github.com/openai/codex/releases/tag/rust-v0.175.0)<br>2026-12-09 | `codex exec --cloud` 支持云端脚本任务。旧 `codex cloud` 与 `codex apply` 移除。`-c` 和 `--config` 弃用并限于旧键。`/diff` 改为查看整个工作树。新增对话宽度设置和插件 Hooks | 优先迁移脚本，检查从子目录查看差异时是否包含其他人的改动 |
| [0.176.0](https://github.com/openai/codex/releases/tag/rust-v0.176.0)<br>2026-12-10 | 当时默认将审批请求交给本人。可查找并恢复归档对话，支持多图片粘贴。`exec --json` 增加消息阶段、子代理创建等事件。Git 目标无法解析时审查报错退出 | 审批默认值后来又变，见 0.180.0。CI 不要写死事件顺序 |
| [0.177.0](https://github.com/openai/codex/releases/tag/rust-v0.177.0)<br>2026-12-11 | Cloud 可检索已安装的 ChatGPT 插件。切换主聊、侧聊和任务中心时保留活动输出与编辑状态。Vim 支持数字次数。托管网关可导出遥测 | 核对插件安装来源和应用授权。切线程后检查当前输入归属 |
| [0.177.3](https://github.com/openai/codex/releases/tag/rust-v0.177.3)<br>2026-12-11 | GPT-6.3 Astra 成为随包目录默认，并进入 Bedrock 与 Vertex AI 支持范围。对应后端隐藏不支持的 Persistent 等选项 | 目录出现不表示相同强度、速度与持续模式同步开放 |
| [0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)<br>2026-12-15 | 符合条件且未显式配置模型的新会话可默认使用 6.3 Astra。支持 `/persistent` 和先输入 `/goal` 再给任务。Windows 的实验性 `/agents` 集成可打开 Cloud 聊天。`/status` 增加受支持服务的月支出提示 | 要短暂试用，可找 Try in this thread。检查 70% 和 85% 提醒所对应的实际账单范围 |
| [0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0)<br>2026-12-17 | `Ctrl+X` 后按 `o` 可同时隐藏两侧栏，支持展开分组命令、固定 Cloud 任务和 MCP 登录名称补全。脱离沙箱重试需要单独审批 | 切回会话后检查草稿和焦点。原操作的批准不能延伸到扩大权限后的重试 |
| [0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)<br>2026-12-23 | 新增推理强度、详略、摘要及本地执行偏好参数。符合条件的工作区写入会话默认自动审核。支持任务型 MCP 的持续进度。运行中可以切会话或打开设置 | 显式选择审核者。分别验证新任务、恢复、分叉、审查和 Cloud 参数，全面检查脚本退出与结果 |

[0.169.1](https://github.com/openai/codex/releases/tag/rust-v0.169.1)、[0.176.1](https://github.com/openai/codex/releases/tag/rust-v0.176.1)、[0.177.1](https://github.com/openai/codex/releases/tag/rust-v0.177.1) 和 [0.177.4](https://github.com/openai/codex/releases/tag/rust-v0.177.4) 的发布页没有可据以单独归纳的功能摘要。升级排查时看实际差异和本机行为，不按补丁号推测功能。

### 2.1 0.180.0 的修复也会影响判断

- `/export` 修复只加载部分会话时可能遗漏消息的问题。升级后重新核对重要导出，涉及私有内容先脱敏。
- Cloud 断线重开时避免重发已经确认的消息，并保留中断输入供检查。恢复后仍要确认外部写入是否发生。
- 自动压缩在开始回合前考虑即将发送的提示文本。大输入仍需控制大小，特别是构建日志和截图。
- Windows 外部编辑器的 Enter 和 Backspace 恢复问题得到修复。排查同类异常先确认输入位置、终端、实际 CLI 与后台版本。
- Linux 沙箱加强符号链接和绑定挂载的权限一致性，并处理并发运行时仍在使用的挂载点。不要继续依赖旧版本对路径的特殊表现。

## 3. 五项优先迁移

### 3.1 先改已经失效的脚本

在自己的脚本目录查找旧 `codex cloud`、`codex cloud-tasks`、`codex apply`、`codex a` 以及用 `-c` 传入新字段的调用。先辨认用途，再按下表选择。尤其注意原先的“应用变更”不能直接改写成“再发起一次云任务”。

| 原任务目的 | 当前入口 | 迁移注意 |
|---|---|---|
| 云端交互任务 | `codex --cloud --env <ENV_ID>` | 为新任务选择可用环境，工作区要能使用 Cloud |
| 云端非交互任务 | `codex exec --cloud --env <ENV_ID> --json "任务"` | 解析事件并保留线程 ID，另查最终结果 |
| 找回已有云任务 | `codex resume --cloud`、`codex exec resume --cloud <ID> "继续"` | 恢复时核对原线程和权限，不重新建立环境 |
| 把云端改动带回本地 | 在目标任务中查看差异，走支持的接回或分支流程 | 检查源提交、未提交文件和本地验证 |
| 指定本次推理强度 | `codex exec --effort high "任务"` 或 `codex review --effort high --uncommitted` | 不把 `--effort` 放到交互根入口 |
| 单次指定内置搜索 | `codex exec --web-search disabled "任务"` | 本地提示、恢复及附提示的分叉有各自边界 |

`--remote` 连接现有应用服务，不能与 `--cloud` 叠加。0.180.0 的 Cloud 还不支持 `exec fork` 或 `exec review`。准备用 JSON Schema 约束审查结果时，普通本地 `exec` 加审查提示，避免把 `--output-schema` 塞进专用 review 入口。

### 3.2 再核对谁会接到审批请求

按时间看，0.176.0 的说明强调默认直接交给人，0.180.0 调整了符合条件的 `workspace-write` 会话。这就解释了为什么两份教程都曾正确，今天却不能只照抄其中一份。选择人工处理的交互会话可显式配置如下三项。

```toml
sandbox_mode = 'workspace-write'
approval_policy = 'on-request'
approvals_reviewer = 'user'
```

这组配置让需要升级处理的审批交给本人，不保证每次编辑都会弹窗。非交互执行需要人工决定时会拒绝请求。`--approve-for-me` 是自动审核路径，仍受权限规则限制。`--approvals-reviewer` 与它不能同时使用。工作区策略优先于个人选择。

### 3.3 新线程、旧线程和服务目录分开测

在没有固定模型的新会话里查看 `/model` 和 `/status`，再回到旧会话核对 Provider 与模型。试用选项不一定更改保存的默认。模型消失或强度档位不同，优先排查所在组织、服务商支持和旧配置覆盖。随包目录只提供比对数据。

```powershell
codex --version
codex debug models --bundled
codex features list
```

0.180.0 随包目录有 15 个条目，其中 3 个默认隐藏。`gpt-6.3-astra` 的强度列表含 `persistent`，`gpt-6.2-sol` 的目录窗口为 500000，不能把两者的强度与窗口互抄。完整列表和使用场景见 [第 07 篇：Codex 当前常用功能与进阶工作流手册](/console/articles/ai-agent-codex-codex-1c9633e1)。

### 3.4 核对终端布局与历史操作

- 并排工作区在 0.171.0 已默认启用，0.180.0 Windows 独立样本显示 `tui_workspace` 为 stable / true。窗口太窄、终端特性不足、用户设置覆盖和组织策略都会造成界面差异。
- 工作记录很长时，先用折叠、搜索、`/raw`、`/copy`。要了解当前进度用 `/recap`，要缩减上下文才用 `/compact`。
- `/agents` 查看任务中心，`/subagents` 查看当前任务里的子代理。`/side` 或 `/btw` 旁支讨论不应替代主线程的最终确认。
- `/diff` 可能显示整个工作树，含子目录以外的改动。审查要区分已有变更和本次变更，不要直接整库暂存。
- `codex resume --include-non-interactive` 可以把非交互线程纳入候选。归档、目录、账号和连接后端仍会影响可见性，`--all` 只放宽目录过滤。

### 3.5 升级脚本的输出解析

`exec --json` 是事件流，`-o` 保存最后一条消息。0.176.0 和 0.178.0 增补消息阶段、子代理、工具和警告。0.180.0 又能显示支持的 MCP 任务进度。按事件类型解析，遇到新类型先保留记录，不按数组下标判断结论。

如果输出里只有“工具已经启动”或“任务已入队”，仍需核对最终状态。脚本验证至少覆盖正常完成、执行失败、事件流中断和最终回复格式不符。第 07 篇有独立报告示例。

## 4. 桌面 App、IDE 和 Cloud 的近期变动

### 4.1 12 月产品公告

| 日期 | 变化 | 读者应检查的事情 |
|---|---|---|
| 12 月 11 日 | GPT-6.3 Astra 逐步向符合条件的用户开放，介绍持续模式及上传音频、视频的理解能力 | 看具体账号、客户端和工作区。对录屏分析给出时间戳，并回原片核对 |
| 12 月 14 日 | Chat 与 Work 的统一体验分批推出，Codex 在桌面应用中保留独立入口 | 旧版“三个标签必须并排显示”不再通用。适用用户从 Settings → Usage 看共享额度，API Key 仍单独计费 |
| 12 月 18 日 | 宣布 2027 年 1 月 15 日结束 Intel Mac 的 ChatGPT 桌面端、Codex CLI 与 IDE 扩展官方支持 | 公告说明现有安装不会被主动禁用。Apple Silicon 设备检查是否误装 Intel 构建 |

详见 [ChatGPT Release Notes](https://help.openai.com/en/articles/6825453-chatgpt-release-notes)、[GPT-6.3 Astra 介绍](https://openai.com/index/introducing-gpt-6-3-astra/) 与 [Codex 使用说明](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)。共享用量的适用情况按套餐检查。常规刷新、可用的一次性重置和活动自动重置有区别，不能将促销视为固定额度。可查[用量重置说明](https://help.openai.com/en/articles/20001498-how-resets-work-in-codex)。

### 4.2 编辑器与 Windows

`openai.chatgpt 26.51218.51550` 的配置清单把 `chatgpt.runCodexInWindowsSubsystemForLinux` 标为弃用。使用 WSL 时，通过 Microsoft WSL 扩展在目标发行版中重新打开目录。Windows 应用自身可以选择 WSL 发行版。对照执行主机、工作目录和 Git 根，不要只看终端的 shell 名称。

扩展的 `chatgpt.followUpQueueMode` 支持 `queue`、`steer` 和 `interrupt`。`chatgpt.reviewDelivery` 支持 `inline`、`detached`。前者影响跟进消息如何进入任务，后者影响审查呈现方式。它们属于编辑器设置，不应写进终端 TOML。完整示例见 [第 05 篇：Codex CLI、插件、App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17)。

### 4.3 Cloud 与本地能力不等价

当前帮助页说明 Free 和 Go 包含 Codex，但不含 Codex Cloud。Cloud 需符合资格、所在工作区允许并准备好可运行的环境。托管的云任务可以在用户电脑休眠时继续。Remote Control 仍依赖被控制的主机在线。只有 Windows 的 `/agents` 集成明确标为实验时，按该入口处理，不能据此推断整个 Cloud 产品仍处于同一阶段。

### 4.4 桌面上的扩展能力怎么验

| 功能 | 最小验收 | 边界 |
|---|---|---|
| Worktree | 对照两份工作树的根路径、提交和差异 | Git 文件分开，外部端口和数据库可能共享 |
| 窗口上下文与音视频 | 提供脱敏的屏幕区域或短片，核实时间与文字 | 输入能力不能替代操作授权 |
| Browser 与 WebMCP | 有授权时，只查一个受支持页面的公开信息 | Site tools 依赖站点和内置浏览器，浏览器扩展是另一种入口 |
| Computer Use | 在获准的测试应用做可撤回操作 | 系统权限、前台焦点与账号访问分别核实 |
| 插件、Skills 与 MCP | 分别查安装、说明文件、工具发现与授权 | 组织允许安装不表示关联应用已开放 |
| 计划任务与目标 | 先手动验证一次无副作用的输入与结果 | 可用触发器、执行主机和用户权限影响实际行为 |
| 外部项目或规则导入 | 先检查导入内容清单、来源与冲突 | 不把旧机器的绝对路径、私有凭据、自动执行项照搬过来 |

## 5. 旧版本迁移索引

以下是历史发布节点，保留用于定位旧教程中的名词。关于今天的默认值，以前面的版本矩阵及具体客户端为准。

### 5.1 0.166 到 0.169

| 版本 | 当时引入或修复 | 今天怎样看 |
|---|---|---|
| [0.166.0](https://github.com/openai/codex/releases/tag/rust-v0.166.0) | 选择会话记录、`queue --resume`、`doctor --network-only` | 入队与恢复分别核对，网络可达后还要看业务权限 |
| [0.167.0](https://github.com/openai/codex/releases/tag/rust-v0.167.0) | 任务状态、后端切换、GCP 引导、系统代理选项 | 按当前宿主与 Provider 复核，旧补丁开关不要全盘复用 |
| [0.168.0](https://github.com/openai/codex/releases/tag/rust-v0.168.0) | 终端管理 Provider、并排侧聊、旧 multi_agent 弃用 | 普通子代理设置转到 `agents.enabled`，后续工作区默认值已变 |
| [0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0) | 侧聊标签、折叠活动、终端编辑 Provider、显式信任修复 | `--trust` 可能持久化项目信任，`--ephemeral` 不撤销，`workspace-write` 不自动信任 |

### 5.2 0.154 到 0.165

| 稳定版本 | 开发者相关变化 | 使用动作 |
|---|---|---|
| 0.154.0 | Astra，实验 worktree，Windows 共享 server，异步问题，会话内刷新新安装插件工具与更新的 skills/hooks，移除 mcp-server | 不再把“安装后必须新建会话”当固定规则，先检查当前工具与 skill 目录 |
| 0.155.0 / 0.155.1 | 实验语音，Agent 隐藏/归档/删除，daemon update 与恢复，AWS 凭据命令，新本地线程默认关闭 reasoning summaries | 第三方 provider 不支持推理摘要时先查显式 model_reasoning_summary 覆盖 |
| 0.156.0 | `/tui` 全屏 transcript，F8/`/voice settings`，`/usage`，工作树任务和主题，`/daemon`，personality 风格弃用说明 | 学会终端模式、用量与后台服务器诊断 |
| 0.156.1 / 0.157.0 | GPT-6 Sol/Luna，默认全屏，合格会话自动启动共享 server，Agent fork 快捷键，remote /import | 分开确认模型、线程和工作树，安装方式不会保证 server 已更新 |
| 0.158.0 | copy-on-select/right-click-paste，MCP 注册 OAuth client secret，exec-server bearer token，透明图像背景，终端输入审批 | 改配置前查默认值，MCP OAuth 与模型登录分开 |
| 0.159.0 | instant_interrupt opt-in，警告保留，Mermaid 渲染，复制保留 Markdown，移除 tui.prompt_suggestions 和内置 plugin-creator | 清理旧模板与过时 skill 调用 |
| 0.159.1 / 0.161.0 | GPT-6.1 Sol 成为随包/Bedrock 目录默认，`/mcp login`，语音设备/声道，Daybreak 明确 opt-in | 先查 /model 与 provider 列表，按需选择 effort |
| 0.159.2 / 0.160.0 / 0.160.1 | Windows 后台窗口、长路径/沙箱修复，重连消息避免重复，provider catalog 与 MCP Windows 环境变量修复 | 更新客户端后复查旧排障结论，保留未发送消息和原线程权限 |
| 0.162.0 | 受信任项目的托管 worktree 工具，Command Center pin，/copy 和 Ctrl+Insert，滚轮速度，provider capabilities，CRLF 默认保留，Retry-After，签名 PowerShell 安装器 | 更新第三篇配置并练习第六篇命令 |
| 0.162.1 | 修复多行异步问题导致 TUI 崩溃，修复后台 server feature 与 CLI 默认不一致导致启动失败 | 2026-10-28 本机历史验证基线，优先检查显式 --enable/--disable 覆盖 |
| 0.163.0 | `/config` 分类搜索与即时设置、响应中 steer、`/keymap` leader key、`/daemon` 重启、只读工具并行、Windows 图片粘贴、退休 patched zsh | 升级后重新检查 `/config`、`/keymap`、`/daemon` 和 shell flags |
| 0.164.0 | `/presets` 十个可复用槽位，`/model` 与 `/permissions` 行内参数，Kitty/Sixel 图片预览，企业 MCP OAuth 与机密客户端，远程凭据遮蔽，Bedrock setup wizard 默认启用 | 先核对授权方式，再按当前客户端引导配置 |
| 0.165.0 | 内置 Google Cloud Vertex AI provider（`model_provider = "gcp"`），加入 GPT-6.1 Terra，会话选择器支持 repository filter，reasoning effort 可在会话中动态调整，新 profile 默认 memory v2 | 先确认账号/provider 与组织策略，再启用 GCP、Terra 或 memory v2 |

## 6. 七天练习，每天留下一份能检查的结果

| 天数 | 任务 | 通过条件 |
|---|---|---|
| 第 1 天 | 在 CLI、IDE 和 App 核对同一仓库 | 能解释三端的版本、目录、分支和执行主机为何相同或不同 |
| 第 2 天 | 用 IDE 选区解释一个回调并写出反例 | 能从实际代码定位状态来源，不依赖猜测 |
| 第 3 天 | 比较侧聊、队列和分叉 | 能找回原线程，解释哪一条消息会影响当前任务 |
| 第 4 天 | 在独立测试仓库体验 worktree | 明确文件写在哪里、依赖如何准备、如何保留变更 |
| 第 5 天 | 核对插件和 MCP。若有 Cloud 权限，再比较云端输出 | 能区分已安装、已授权、工具可见和实际成功。没有 Cloud 时只练本地即可 |
| 第 6 天 | 给一个较长任务写明验收与停止条件 | 能说明哪些步骤已完成、哪些还需确认，能在换线程后复现 |
| 第 7 天 | 运行一次只读 `exec --json`，并审查一个小差异 | 可区分进程退出、回合完成和业务正确，保留可复核结果 |

## 7. 下一次升级时复用的核对单

```powershell
npm view @openai/codex version --registry=https://registry.npmjs.org
npm view @openai/codex dist-tags.latest dist-tags.alpha --registry=https://registry.npmjs.org
codex --version
codex --help
codex exec --help
codex review --help
codex features list
Get-AppxPackage -Name OpenAI.Codex | Select-Object Name, Version
```

1. 记录查询时间和本机版本。对照 [GitHub 最新稳定发布](https://github.com/openai/codex/releases/latest)，不要拿开发分支或 alpha 号替代正式发布。
2. 对比脚本实际调用的子命令。若新增、移除或改名，查对应版本的实现和测试，尤其是互斥和运行时校验。
3. 对照固定版配置定义及功能阶段，区分旧名兼容、弃用和已移除的开关。
4. 查桌面包和扩展版本，再看官方公告、组织策略和当前账号可用性。只有针对相应入口的证据才能写成已开放。
5. 在测试目录用最小输入验证，记录文件差异与结果。不要为追版本而替换正在运行的开发环境。

## 8. 九篇文章怎么查

- [第 01 篇：Codex CLI 第一日开发实战](/console/articles/ai-agent-codex-codex-cli-10e9408b)
- [第 02 篇：Codex CLI 英文终端界面翻译与排错](/console/articles/ai-agent-codex-codex-cli-64e9fd24)
- [第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）](/console/articles/ai-agent-codex-codex-edeadb5e)
- [第 04 篇：Codex 多线路接入与迁移总手册](/console/articles/ai-agent-codex-codex-94189641)
- [第 05 篇：Codex CLI、插件、App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17)
- [第 06 篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)
- [第 07 篇：Codex 当前常用功能与进阶工作流手册](/console/articles/ai-agent-codex-codex-1c9633e1)
- [第 08 篇：Codex 桌面 App 当前功能与 Windows 实战](/console/articles/ai-agent-codex-desktop-app-windows-workflow-20260726)
- 本篇负责版本变化与迁移优先级。涉及第三方服务时，服务商自己的协议与权限需要独立确认。

### 本版可复核的源码

- 0.180.0 固定版本　[配置字段定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)、[随包模型目录](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/models-manager/models.json)、[功能开关](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/features/src/lib.rs)、[终端斜杠命令](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)、[命令入口](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/main.rs)、[非交互参数](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/cli.rs)
- [运行时限制](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/remote.rs)、[已移除命令测试](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/config_override_args_tests.rs)、[事件类型](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/exec_events.rs)。
- 本轮以实际取得的发布记录、帮助中心、Marketplace 与安装包为依据。部分开发者站点无法直接读取，桌面与扩展的具体界面没有逐项操作，账号差异按实际入口核实。
