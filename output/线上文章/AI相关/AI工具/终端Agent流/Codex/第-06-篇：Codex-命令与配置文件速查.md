---
title: "第 06 篇：Codex 命令与配置文件速查"
slug: "ai-agent-codex-codex-9cf3fc01"
summary: "逐级核对 0.180.0 Windows 包的 68 个帮助页与终端斜杠命令，按场景整理 exec、review、Cloud、工作树、会话恢复和 MCP，附参数互斥、退役命令和配置位置。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "AGENTS"
  - "Codex"
  - "命令"
  - "速查"
  - "配置文件"
status: "published"
sortOrder: 60
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf78"
originalSlug: "ai-agent-codex-codex-9cf3fc01"
originalStatus: "published"
publishedAt: "2026-06-04T13:41:34.294Z"
updatedAt: "2026-11-17T15:01:25.248Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 06 篇：Codex 命令与配置文件速查

> 2026-12-23 更新。适合从旧版迁移，也可以直接查第 7 节的会话命令和第 8 节的终端参数。示例中的尖括号是占位符，运行前换成真实值。

[[toc]]

临时查命令时，在本页搜索 `codex exec`、`/resume` 或你看到的参数名。**终端里用 `codex …`，已进入交互界面后用 `/…`，要让设置跨会话保留则查配置文件。** 下表中的命令带引号的任务可能实际请求模型，查语法时只需运行对应的 `--help`。

## 1. 最容易抄错的升级项

| 旧写法或误解 | 0.180.0 该怎么选 |
|---|---|
| `codex cloud`、`codex cloud-tasks` | 0.175.0 移除旧命令。交互用 `codex --cloud`，脚本用 `codex exec --cloud` |
| `codex apply`、`codex a` | 已移除。审阅目标端产生的改动，按所用客户端支持的流程接回工作树 |
| `-c` 可以传任意新键 | 0.175.0 标记弃用并限制为旧配置键。优先使用对应子命令的专用参数或 `config.toml` |
| `--full-auto` 或旧的 `-a untrusted` | 本版根帮助列出的审批策略是 `on-request`、`never`。另选沙箱，按需要指定审核者 |
| `codex --effort high` | 交互入口看 `/model`。本版专用 `--effort` 出现在 `exec` 和 `review` 等对应命令 |
| `codex exec --json` 返回一个 JSON 对象 | 标准输出是多行事件，每行独立解析。只保存最终回复可用 `-o` |
| `--trust --ephemeral` 用完不留信任 | `--trust` 会保存信任，临时会话不会撤销它 |
| `codex exec review --output-schema …` | 即使参数名出现在共享帮助里，运行时也会拒绝。改用普通 `exec --output-schema` 和审查提示 |
| `codex queue --resume` 成功就等于任务完成 | 恢复失败可以只给警告，退出成功可能仅表示已入队，另查线程结果 |
| `/clear`、`/compact`、`/recap` 可以互换 | 依次是清屏并新开聊天、压缩历史、回顾现有聊天 |

## 2. 一分钟查到该用哪条命令

### 2.1 检查本机，避免用错版本

```powershell
Get-Command codex -All | Select-Object CommandType, Source
codex --version
codex --help
codex exec --help
codex exec resume --help
codex review --help
codex login status
codex doctor --summary
codex features list
```

`doctor` 可能做连通性检查。若只需看参数无需登录或运行任务。macOS、Linux 和 WSL 可用 `command -v codex` 查命令位置。以下两个命令可解决不同的问题。

```powershell
codex debug models --bundled
codex doctor --network-only --summary
```

第一条跳过刷新，只输出本包内置目录。第二条检查配置、网络环境、Provider HTTP 和 Responses WebSocket。模型能否实际使用，仍需结合 `/model`、`/status` 和账号授权。

### 2.2 从仓库启动

```powershell
codex
codex -C . --sandbox read-only --ask-for-approval never
codex --profile dev_safe
codex --worktree
```

四种入口择一使用。`-C` 指定工作根，`--profile dev_safe` 读取 `$CODEX_HOME/dev_safe.config.toml`，需先创建。`--worktree` 会建立新的托管 Git 工作树。别把它当成普通的只读查询。工作树能分开代码目录，不能隔离主机凭据、数据库或其他外部资源。

### 2.3 继续、分叉、排队与归档

| 想做什么 | 示例 | 重要区别 |
|---|---|---|
| 找回交互会话 | `codex resume` | 打开选择器。`--all` 可放宽目录筛选 |
| 找回脚本启动的会话 | `codex resume --include-non-interactive` | 将非交互会话纳入候选，不保证存在临时会话记录 |
| 接着最近的线程 | `codex resume --last` | 多仓库或多人协作优先指定明确 ID |
| 保留历史并尝试另一方案 | `codex fork --last` | 生成新线程，文件目录未必隔离 |
| 只投递跟进消息 | `codex queue --thread <ID> --message "请补充验证"` | 目标支持 UUID 或精确名称，先排除重名 |
| 投递后尝试恢复 | `codex queue --thread <ID> --message "复核状态" --resume` | 观察警告和实际运行结果 |
| 隐藏并保留记录 | `codex archive <ID>`、`codex unarchive <ID>` | 归档与永久删除分开，别用删除解决筛选问题 |
| 查后台终端 | 会话内 `/ps` | `/stop` 会停止全部后台终端，先查关联任务 |

`codex resume` 是交互恢复，`codex exec resume` 是脚本恢复。需要可复现的流水线时记录原任务 ID，不要让并发任务争用 `--last`。

## 3. 非交互执行和审查

### 3.1 按需要组合参数

```powershell
codex exec --sandbox read-only --web-search disabled --no-read-memories "列出本仓库的测试入口，不改文件"
codex exec --effort high --verbosity low --reasoning-summary concise "检查分页重置逻辑，只报告能定位到文件的问题"
codex exec --json -o result.md "汇总工作区变更，列出未覆盖的测试" > events.jsonl
```

最后一行在本机写 `result.md` 和 `events.jsonl`，已有同名文件可能被覆盖。实际使用时放在独立的结果目录。Windows 旧版 PowerShell 重定向编码有差异，需要按运行环境验证 UTF-8。输出中可能含路径、业务数据或工具结果，上传 CI 日志前检查内容。

| 选项 | 可用值或用途 | 限制 |
|---|---|---|
| `--effort` | 例如 `medium`、`high` | 按模型目录选择。Cloud 可将设置保存在该线程 |
| `--verbosity` | `low`、`medium`、`high` | 本地相应执行与审查，模型需支持。改变回答详略 |
| `--reasoning-summary` | `auto`、`concise`、`detailed`、`none` | 本地执行与审查，恢复时可替换原摘要偏好 |
| `--web-search` | `disabled`、`cached`、`indexed`、`live` | 本地 exec 提示、resume、fork。完全访问可能将 cached 升级为 live |
| `--approvals-reviewer` | `user`、`auto-review` 或 `auto_review` | 本地 exec 提示、resume、fork，恢复时会保存。不能与 `--approve-for-me` 混用 |
| `--read-memories`、`--no-read-memories` | 本次读取或跳过已保存记忆 | 本地新提示或审查。读取仍要求记忆可用，不能借此删除记忆 |
| `--service-tier` | 服务档位，例如 `fast`、`flex` | 本地新提示、fork、审查。不能套在 resume 上，费用按实际服务核对 |
| `--subagents`、`--no-subagents` | 设置新本地线程的子代理工具偏好 | 仅新建本地 exec 提示。V2 与其他约束可能优先 |
| `--output-schema` | 给最终回复指定 JSON Schema 文件 | 普通本地 exec 可用，审查入口和 Cloud 有额外禁止项 |
| `--json` | 逐行输出 JSONL 事件 | 解析标准输出，诊断信息与事件分开保存 |
| `-o`、`--output-last-message` | 指定最终消息文件 | 不包含完整事件，不代表检查已通过 |

`--ignore-user-config` 只跳过主用户配置，认证仍使用 `CODEX_HOME`。`--skip-git-repo-check` 只跳过 Git 仓库检查。`--trust` 会对后续会话保留项目信任，可能涉及沙箱外的项目 MCP 命令。三者都不适合用来修复不明原因的权限失败。

### 3.2 输入、退出码和结果的区别

未提供提示或传入 `-` 时，`exec` 可从 stdin 读入任务。有显式提示又接入管道时，额外内容会作为 `<stdin>` 块附加。脚本要关闭写端，否则进程可能一直等输入。

```powershell
git diff --stat | codex exec --sandbox read-only "仅根据输入的变更统计归纳涉及模块，不推断测试结果"
```

这条命令只发送未暂存变更的统计文本。需要审查暂存区时先换成 `git diff --cached --stat`。有合规限制时，先在本机看清要发出的内容。

`exec --json` 从 0.176.0 开始增加消息阶段和子代理创建事件，0.178.0 又补充工具、Hook、子代理活动及警告分类。建议按 `type` 解析，允许新事件出现，记录 `thread.started` 中的线程标识，区分 `turn.completed` 与 `turn.failed`。脚本还应检查进程退出码、最后一条回复和业务断言。完整示例见 [第 07 篇：Codex 当前常用功能与进阶工作流手册](/console/articles/ai-agent-codex-codex-1c9633e1)。

### 3.3 审查目标一次选一个

```powershell
codex review --uncommitted --effort high
codex review --base main --verbosity low
codex review --commit HEAD --title "核对最近一次提交"
codex review "着重检查取消请求后页码和 loading 是否恢复"
codex exec review --uncommitted --json
```

这些是五个不同的调用示例。`--uncommitted` 包括已暂存、未暂存和未跟踪内容。`--base` 需要本机能解析的比较基准。`--commit` 面向一个提交，`--title` 依赖它。三个目标选项互斥，且都不能和自定义位置提示同时使用。在主分支上与同一主分支比较可能没有差异，先用 Git 核对目标。

### 3.4 脚本恢复与分叉

```text
codex exec resume <SESSION_ID> "按原计划继续，先核对已有差异"
codex exec resume --last "只补充缺失的测试说明"
codex exec fork <SESSION_ID> "独立评估另一种实现，不改文件"
```

分叉需要可识别的原线程。恢复已有线程时检查保留的模型、审核者和权限。`exec` 需要人工审批时会直接拒绝该请求。若要现场决定，请回交互式终端。不要为等待人工输入而给非交互任务设置不受限制的访问。

## 4. 本地、云端与远程服务

| 场景 | 命令形式 | 要求 |
|---|---|---|
| 在 Cloud 中开启对话 | `codex --cloud --env <ENV_ID>` | 有权限使用相应的已保存环境 |
| 找回 Cloud 对话 | `codex resume --cloud` | 核对账号和云端来源，恢复时不另选新环境 |
| 发起一次云端脚本任务 | `codex exec --cloud --env <ENV_ID> --json "任务"` | 验证仓库连接、权限、依赖和云端结果 |
| 脚本接回 Cloud 线程 | `codex exec resume --cloud <SESSION_ID> "继续"` | 使用已有目标线程 |
| 使用现有远端 app-server | `codex exec --remote <ADDR> "任务"` | 需可信服务和相应授权，用受保护的连接 |
| 在终端管理设备连接 | `/rc` 或 `/remote` | 确认主机和配对请求，配对信息不公开 |

在 0.180.0 中，`--cloud` 与 `--remote` 互斥。Cloud 不支持 `exec fork`、`exec review`，也拒绝 `--trust`、`--ephemeral`、`--ignore-rules`、`--thread-source` 和 `--output-schema` 等本地选项。某些标志来自共享参数定义，即使出现在下方表中，语义校验仍会拒绝。不要把整串本地参数直接搬到 Cloud。

`--worktree` 则面向 Git 工作树，可配合根入口、交互 `fork` 或相应的本地 `exec` 入口。CLI 帮助会按层隐藏部分不支持的用法。切换前后用 `git worktree list`、`git status --short --branch` 验证所在目录。

## 5. 认证、MCP、插件、功能开关

```powershell
codex login status
codex mcp list
codex plugin list
codex plugin marketplace list
codex features list
```

| 需求 | 入口 | 注意 |
|---|---|---|
| 登录 CLI | `codex login` 或受支持的 `codex login --device-auth` | 只在自己发起的授权中使用设备码 |
| 看单个 MCP 定义 | `codex mcp get <NAME>` | 对外分享前检查端点和环境变量内容 |
| 按服务授权 | `codex mcp login <NAME>`，或会话中 `/mcp login <NAME>` | 需要支持相应 OAuth。CLI 的 `--no-browser` 要求手工完成回调，别把含授权信息的地址公开 |
| 区分服务环境 | `/mcp login <NAME> --environment <ID>` | 看当前客户端与服务支持，注意这是终端会话语法 |
| 查某个插件的工具 | `/plugins`、`/skills`、`/mcp verbose` | 分别看安装来源、流程和实际工具 |
| 试一次功能 | `codex --enable <FEATURE>` 或 `--disable <FEATURE>` | 临时运行偏好，和 `codex features enable/disable` 的持久设置区分 |
| 查任务型工具 | `/mcp`、活动记录或 `exec --json` | 0.180.0 可跟踪支持的 MCP 长任务，收到进度后仍需核对终态 |

## 6. 配置、项目说明和排错入口

| 位置 | 用途 | 如何检查 |
|---|---|---|
| `$CODEX_HOME/config.toml` | 用户默认值和工具设置 | 未设置目录时通常为 `~/.codex/config.toml` |
| `$CODEX_HOME/<name>.config.toml` | 独立 profile | `codex --profile <name>`，与旧同名内联表避免冲突 |
| 项目内 `.codex/config.toml` | 受信任项目的配置 | `/debug-config`、`/warnings`，部分用户专有键会被过滤 |
| `AGENTS.md` | 长期协作规范和验证方式 | 先核对用户层、仓库根与实际工作子目录 |
| `requirements.toml` 和管理策略 | 组织约束 | 查看限制来源，需要调整由管理员处理 |
| `/config`、`/permissions`、`/status` | 当前偏好、权限、线程状态 | 按当前执行后端核对 |

交互启动可用 `codex --strict-config` 排查未知字段。它会启动 Codex，不能视作纯离线校验器。`--strict-config` 也不是可附加到任何子命令的全局开关。例如 `codex --strict-config features list`、`codex --strict-config debug models --bundled` 和 `codex --strict-config mcp list` 在此版本会被拒绝。配置模板与完整字典见 [第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）](/console/articles/ai-agent-codex-codex-edeadb5e)。

## 7. 终端斜杠命令逐项速查

按 [0.180.0 的 SlashCommand 定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)整理，共 68 个枚举项。下表列出 64 个常规条目，别名同格。另有 `/rollout`、`/test-approval` 两个调试构建入口及源码标明不要使用的 `/debug-m-drop`、`/debug-m-update`，不列作日常操作。

- “行内”说明解析器支持命令后接参数，具体语法看当前输入提示。部分参数可用 Tab 补全。
- “运行中”和“侧聊”分别对应两项独立的源码判断。实际入口还会检查连接状态、活动线程、开关、操作系统和账号。两个条件同时出现时都要满足。
- `/new`、`/resume`、`/fork`、`/review` 等还会检查线程状态。支持在任务中进入不表示能强制中断旧任务。斜杠命令不能直接当作 PowerShell 命令。

| 命令与别名 | 主要用途 | 行内 | 运行中 | 侧聊 |
|---|---|---|---|---|
| `/model` | 选择模型与推理强度，按实际账号能力显示 | 是 | 是 | 否 |
| `/presets` | 运行或保存可复用提示和命令 | 否 | 是 | 否 |
| `/daybreak` | 启停 Daybreak 偏好 | 否 | 是 | 否 |
| `/ide` | 带入 IDE 选中内容、打开文件等 | 是 | 是 | 是 |
| `/permissions` | 选择当前允许的操作，仍受管理约束 | 是 | 是 | 否 |
| `/keymap` | 配置 TUI 快捷键 | 是 | 是 | 否 |
| `/vim` | 切换 composer Vim 模式 | 否 | 是 | 否 |
| `/setup-default-sandbox` | 安装提升权限的 Agent 沙箱 | 否 | 否 | 否 |
| `/experimental` | 切换实验菜单功能 | 否 | 是 | 否 |
| `/approve` | 对最近一次自动审核拒绝的动作批准一次重试，先核对影响 | 否 | 是 | 否 |
| `/memories` | 配置记忆使用与生成 | 否 | 是 | 否 |
| `/skills` | 查找和调用 skills | 否 | 是 | 否 |
| `/import` | 导入 Claude Code 设置、项目及近期聊天 | 否 | 否 | 否 |
| `/hooks` | 查看和管理生命周期 Hooks | 否 | 是 | 否 |
| `/review` | 审查当前代码改动 | 是 | 否 | 否 |
| `/rename` | 改当前线程名称 | 是 | 是 | 是 |
| `/new` | 开始新 chat | 是 | 是 | 否 |
| `/archive` | 归档当前会话，可按条件恢复 | 否 | 是 | 是 |
| `/delete` | 永久删除当前会话，先确认目标并考虑归档 | 否 | 否 | 否 |
| `/resume` | 恢复保存的 chat | 是 | 是 | 否 |
| `/fork` | 从当前 chat 分叉 | 是 | 否 | 否 |
| `/worktree` | 在新工作树开始或继续任务 | 否 | 否 | 否 |
| `/app` | 在桌面 App 中接续，限 Windows 与 macOS | 否 | 是 | 否 |
| `/init` | 生成项目 AGENTS.md | 否 | 否 | 否 |
| `/compact` | 压缩会话历史以控制上下文 | 否 | 否 | 否 |
| `/config` | 更改偏好设置，运行中也可打开 | 否 | 是 | 否 |
| `/recap` | 立即总结当前会话 | 否 | 否 | 否 |
| `/plan` | 切换 Plan 模式 | 是 | 否 | 否 |
| `/voice` | 开始/停止语音，或配置设备与 voice | 是 | 是 | 否 |
| `/goal` | 设置/查看长任务目标 | 是 | 是 | 否 |
| `/persistent` | 在支持的会话切换持续工作模式 | 否 | 是 | 否 |
| `/agents` | 打开任务中心，浏览与切换会话 | 否 | 是 | 是 |
| `/dot` | 打开 Dot 会话，受功能开关限制 | 否 | 是 | 是 |
| `/side` | 开始侧聊，重要结论带回主线程 | 是 | 是 | 否 |
| `/btw` | 在旁支对话提问 | 是 | 是 | 否 |
| `/copy` | 复制最近回答或 transcript 中选定部分 | 否 | 是 | 是 |
| `/export` | 导出对话为 Markdown，分享前检查隐私 | 是 | 否 | 是 |
| `/raw` | 切换便于选择复制的原始滚动输出 | 是 | 是 | 是 |
| `/tui` | 选择下次启动使用的 TUI 模式 | 否 | 是 | 否 |
| `/diff` | 查看整个工作树差异，含未跟踪、暂存及未暂存内容 | 否 | 是 | 是 |
| `/mention` | 引用文件作为上下文 | 否 | 是 | 是 |
| `/status` | 会话配置、权限、用量和限额等，视服务而定 | 否 | 是 | 是 |
| `/daemon` | 管理本地后台 server | 否 | 是 | 是 |
| `/rc`、`/remote` | 管理本机后台的远程控制，配对信息需保密 | 是 | 是 | 是 |
| `/warnings` | 查看保留的警告与诊断 | 否 | 是 | 是 |
| `/cd` | 更改当前工作目录 | 是 | 否 | 否 |
| `/pwd`、`/cwd` | 显示当前目录 | 是 | 是 | 是 |
| `/usage` | 受支持账户的用量分析 | 是 | 是 | 是 |
| `/debug-config` | 查看配置层和组织约束来源 | 否 | 是 | 否 |
| `/title` | 设置终端标题显示项，不等同于给会话命名 | 是 | 是 | 否 |
| `/statusline` | 管理状态栏，可选支持的本地 MCP 状态栏来源 | 是 | 是 | 否 |
| `/theme` | 选择语法高亮主题 | 否 | 是 | 否 |
| `/pets`、`/pet` | 选择/隐藏终端宠物 | 是 | 是 | 否 |
| `/mcp` | 查看工具，支持 verbose 和 login 操作 | 是 | 是 | 否 |
| `/apps` | 管理 Apps/连接器 | 否 | 是 | 否 |
| `/plugins` | 浏览插件市场和安装/启用状态 | 否 | 是 | 否 |
| `/logout` | 退出 Codex 登录 | 否 | 否 | 否 |
| `/quit` | 退出当前 CLI | 否 | 是 | 否 |
| `/exit` | 退出当前 CLI | 否 | 是 | 否 |
| `/feedback` | 可保存诊断 ZIP 或发送反馈，提交前检查内容 | 否 | 是 | 否 |
| `/ps` | 列出后台终端 | 否 | 是 | 否 |
| `/stop`、`/clean` | 停止全部后台终端，使用前检查关联任务 | 否 | 是 | 否 |
| `/clear` | 清终端并开始新聊天，不等同于删除记录 | 是 | 否 | 否 |
| `/subagents` | 切换当前线程的子代理视图 | 否 | 是 | 否 |

## 8. Windows x64 命令树与参数索引

本节由 0.180.0 Windows x64 包的根帮助和逐级子命令帮助核对，共 **68 个帮助页**。根帮助列出 25 个业务子命令和 `help`。以下按命令族保留用法与该层选项，避免重复抄录通用帮助。`[OPTIONS]` 代表可选参数，`[PROMPT]` 是可选提示，`<SESSION_ID>` 等必须换成实际值。`--help` 按各层帮助使用。下表的参数属于语法清单，实际执行还要受参数互斥、平台与后端限制。

### 8.1 先读这四个重复项

| 参数 | 说明 |
|---|---|
| `-h, --help` | 查看本层帮助。需要查某一层时把它放在子命令之后 |
| `-c, --config <key=value>` | 已弃用，仅为旧键保留。不要用它传机密或任意新键 |
| `--enable <FEATURE>` | 本次调用请求启用某项功能，可以重复，管理策略仍有效 |
| `--disable <FEATURE>` | 本次调用请求关闭某项功能，与持久修改开关的子命令分开 |

### 8.2 按层查用法与可选项

下方每条按本层实际帮助生成。末列“通用”表示该层列出了上面四项，缺少其中任一项就直接列出该层完整选项。`codex help <子命令>` 也可查帮助。带有危险、删除、覆盖、重启或授权含义的参数只是用于识别，不是执行建议。

#### 根入口

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex [OPTIONS] [PROMPT]`<br>`codex [OPTIONS] <COMMAND> [ARGS]` | 启动交互式终端，支持直接带入第一条提示 | 通用、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`--cloud`、`--env <ENV_ID>`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--worktree`、`--add-dir <DIR>`、`-a, --ask-for-approval <APPROVAL_POLICY>`、`--search`、`--no-alt-screen`、`--no-daemon`、`-V, --version` |

#### agents

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex agents [OPTIONS]` | 打开任务中心，浏览和切换会话 | 通用、`--cloud`、`--env <ENV_ID>`、`--no-daemon`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`-C, --cd <DIR>`、`--no-alt-screen` |

#### exec

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex exec [OPTIONS] [PROMPT]`<br>`codex exec [OPTIONS] <COMMAND> [ARGS]` | 新建一次非交互任务，或选择 resume、fork、review | 通用、`--web-search <MODE>`、`--approvals-reviewer <APPROVALS_REVIEWER>`、`--read-memories`、`--no-read-memories`、`--service-tier <TIER>`、`--subagents`、`--no-subagents`、`--cloud`、`--env <ENV_ID>`、`--reasoning-summary <REASONING_SUMMARY>`、`--verbosity <VERBOSITY>`、`--effort <LEVEL>`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--worktree`、`--add-dir <DIR>`、`--thread-source <SOURCE>`、`--cyber-access-program <PROGRAM>`、`--skip-git-repo-check`、`--trust`、`--ephemeral`、`--ignore-user-config`、`--ignore-rules`、`--output-schema <FILE>`、`--color <COLOR>`、`--json`、`-o, --output-last-message <FILE>`、`-V, --version` |
| `codex exec resume [OPTIONS] [SESSION_ID] [PROMPT]` | 非交互执行任务，续跑 | 通用、`--web-search <MODE>`、`--approvals-reviewer <APPROVALS_REVIEWER>`、`--last`、`--all`、`-i, --image <FILE>`、`--cloud`、`--env <ENV_ID>`、`--reasoning-summary <REASONING_SUMMARY>`、`--verbosity <VERBOSITY>`、`--effort <LEVEL>`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`-m, --model <MODEL>`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`--thread-source <SOURCE>`、`--cyber-access-program <PROGRAM>`、`--skip-git-repo-check`、`--trust`、`--ephemeral`、`--ignore-user-config`、`--ignore-rules`、`--output-schema <FILE>`、`--json`、`-o, --output-last-message <FILE>` |
| `codex exec fork [OPTIONS] <SESSION_ID> [PROMPT]` | 以已有会话为起点创建新线程，可附消息 | 通用、`--web-search <MODE>`、`--approvals-reviewer <APPROVALS_REVIEWER>`、`--service-tier <TIER>`、`-i, --image <FILE>`、`--cloud`、`--env <ENV_ID>`、`--reasoning-summary <REASONING_SUMMARY>`、`--verbosity <VERBOSITY>`、`--effort <LEVEL>`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`-m, --model <MODEL>`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`--worktree`、`--thread-source <SOURCE>`、`--cyber-access-program <PROGRAM>`、`--skip-git-repo-check`、`--trust`、`--ephemeral`、`--ignore-user-config`、`--ignore-rules`、`--output-schema <FILE>`、`--json`、`-o, --output-last-message <FILE>` |
| `codex exec review [OPTIONS] [PROMPT]` | 通过 exec 做代码审查，可使用相应事件输出选项 | 通用、`--read-memories`、`--no-read-memories`、`--service-tier <TIER>`、`--uncommitted`、`--base <BRANCH>`、`--commit <SHA>`、`--title <TITLE>`、`--cloud`、`--env <ENV_ID>`、`--reasoning-summary <REASONING_SUMMARY>`、`--verbosity <VERBOSITY>`、`--effort <LEVEL>`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`-m, --model <MODEL>`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`--thread-source <SOURCE>`、`--cyber-access-program <PROGRAM>`、`--skip-git-repo-check`、`--trust`、`--ephemeral`、`--ignore-user-config`、`--ignore-rules`、`--output-schema <FILE>`、`--json`、`-o, --output-last-message <FILE>` |

#### review

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex review [OPTIONS] [PROMPT]` | 非交互审查，选择工作树、比较基准、提交或自定义提示 | 通用、`--reasoning-summary <REASONING_SUMMARY>`、`--verbosity <VERBOSITY>`、`--effort <LEVEL>`、`--strict-config`、`--trust`、`--read-memories`、`--no-read-memories`、`--service-tier <TIER>`、`--uncommitted`、`--base <BRANCH>`、`--commit <SHA>`、`--title <TITLE>` |

#### 登录

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex login [OPTIONS] [COMMAND]` | 管理登录 | 通用、`--with-api-key`、`--with-access-token`、`--device-auth` |
| `codex login status [OPTIONS]` | 管理登录，查看状态 | 通用 |
| `codex logout [OPTIONS]` | 移除保存的认证 | 通用 |

#### mcp

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex mcp [OPTIONS] <COMMAND>` | 管理外部 MCP 服务 | 通用 |
| `codex mcp list [OPTIONS]` | 管理外部 MCP 服务，列举 | 通用、`--json` |
| `codex mcp get [OPTIONS] <NAME>` | 管理外部 MCP 服务，读取详情 | 通用、`--json` |
| `codex mcp add [OPTIONS] <NAME> (--url <URL> \| -- <COMMAND>...)` | 管理外部 MCP 服务，添加 | 通用、`--env <KEY=VALUE>`、`--url <URL>`、`--bearer-token-env-var <ENV_VAR>`、`--oauth-client-id <CLIENT_ID>`、`--oauth-client-secret <CLIENT_SECRET>`、`--oauth-client-registration <AUTO\|CIMD\|DCR>`、`--oauth-resource <RESOURCE>` |
| `codex mcp remove [OPTIONS] <NAME>` | 管理外部 MCP 服务，移除 | 通用 |
| `codex mcp login [OPTIONS] <NAME>` | 管理外部 MCP 服务，登录 | 通用、`--no-browser`、`--scopes <SCOPE,SCOPE>`、`--oauth-client-registration <AUTO\|CIMD\|DCR>` |
| `codex mcp logout [OPTIONS] <NAME>` | 管理外部 MCP 服务，退出登录 | 通用 |

#### plugin

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex plugin [OPTIONS] <COMMAND>` | 管理插件与市场 | 通用 |
| `codex plugin add [OPTIONS] <PLUGIN[@MARKETPLACE]>` | 管理插件与市场，添加 | 通用、`-m, --marketplace <MARKETPLACE>`、`--json` |
| `codex plugin list [OPTIONS]` | 管理插件与市场，列举 | 通用、`-m, --marketplace <MARKETPLACE>`、`--json`、`--available` |
| `codex plugin marketplace [OPTIONS] <COMMAND>` | 管理插件与市场，插件市场管理 | 通用 |
| `codex plugin marketplace add [OPTIONS] <SOURCE>` | 管理插件与市场，添加 | 通用、`--ref <REF>`、`--sparse <PATH>`、`--json` |
| `codex plugin marketplace list [OPTIONS]` | 管理插件与市场，列举 | 通用、`--json` |
| `codex plugin marketplace upgrade [OPTIONS] [MARKETPLACE_NAME]` | 更新指定市场或按帮助处理全部市场 | 通用、`--json` |
| `codex plugin marketplace remove [OPTIONS] <MARKETPLACE_NAME>` | 管理插件与市场，移除 | 通用、`--json` |
| `codex plugin remove [OPTIONS] <PLUGIN[@MARKETPLACE]>` | 管理插件与市场，移除 | 通用、`-m, --marketplace <MARKETPLACE>`、`--json` |

#### app-server（实验）

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex app-server [OPTIONS] [COMMAND]` | 实验 app-server 与协议工具 | 通用、`--forced-login-method <METHOD>`、`--log-dir <DIR>`、`--startup-sign-out`、`--startup-oauth`、`--print-startup-config`、`--startup-client-info <STARTUP_CLIENT_INFO>`、`--cloud-skills-snapshot <PATH>`、`--code-mode-host <URL>`、`--strict-config`、`--listen <URL>`、`--stdio`、`--analytics-default-enabled`、`--ws-auth <MODE>`、`--ws-token-file <PATH>`、`--ws-token-sha256 <HEX>`、`--ws-shared-secret-file <PATH>`、`--ws-issuer <ISSUER>`、`--ws-audience <AUDIENCE>`、`--ws-max-clock-skew-seconds <SECONDS>` |
| `codex app-server daemon [OPTIONS] <COMMAND>` | 实验 app-server 与协议工具，后台服务器管理 | 通用 |
| `codex app-server daemon bootstrap [OPTIONS]` | 实验 app-server 与协议工具，引导安装 | 通用、`--remote-control` |
| `codex app-server daemon start [OPTIONS]` | 实验 app-server 与协议工具，启动 | 通用 |
| `codex app-server daemon restart [OPTIONS]` | 实验 app-server 与协议工具，重启 | 通用 |
| `codex app-server daemon update [OPTIONS]` | 更新受管后台，可能打断任务 | 通用、`--from-cli`、`-y, --yes` |
| `codex app-server daemon enable-remote-control [OPTIONS]` | 实验 app-server 与协议工具，启用远程控制 | 通用 |
| `codex app-server daemon disable-remote-control [OPTIONS]` | 实验 app-server 与协议工具，关闭远程控制 | 通用 |
| `codex app-server daemon stop [OPTIONS]` | 实验 app-server 与协议工具，停止 | 通用 |
| `codex app-server daemon version [OPTIONS]` | 实验 app-server 与协议工具，查看版本 | 通用 |
| `codex app-server proxy [OPTIONS]` | 实验 app-server 与协议工具，协议转发 | 通用、`--sock <SOCKET_PATH>` |
| `codex app-server generate-ts [OPTIONS] --out <DIR>` | 实验 app-server 与协议工具，生成 TypeScript 类型 | 通用、`-o, --out <DIR>`、`-p, --prettier <PRETTIER_BIN>`、`--experimental` |
| `codex app-server generate-json-schema [OPTIONS] --out <DIR>` | 实验 app-server 与协议工具，生成 JSON schema | 通用、`-o, --out <DIR>`、`--experimental` |

#### remote-control（实验）

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex remote-control [OPTIONS] [COMMAND]` | 管理启用了远程控制的后台服务，按实验入口对待 | 通用、`--json`、`--no-daemon` |
| `codex remote-control start [OPTIONS]` | 实验远程控制 daemon 管理，启动 | 通用、`--json` |
| `codex remote-control stop [OPTIONS]` | 实验远程控制 daemon 管理，停止 | 通用、`--json` |
| `codex remote-control pair [OPTIONS]` | 实验远程控制 daemon 管理，配对 | 通用、`--json` |

#### 桌面启动、升级与诊断

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex app [OPTIONS] [PATH]` | 打开桌面端或安装入口。路径默认当前目录 | 通用、`--download-url <DOWNLOAD_URL_OVERRIDE>` |
| `codex completion [OPTIONS] [SHELL]` | 生成 shell 自动补全 | 通用 |
| `codex update [OPTIONS]` | 升级 CLI，可能同步更新托管后台并中断运行中或排队任务 | 通用 |
| `codex doctor [OPTIONS]` | 检查安装/配置/认证/运行环境健康 | 通用、`--json`、`--network-only`、`--summary`、`--all`、`--no-color`、`--ascii` |

#### sandbox

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex sandbox [OPTIONS] [COMMAND]... [COMMAND]` | 在平台提供的沙箱内运行命令，具体子命令依系统而异 | 通用、`--sandbox-state-json <JSON>`、`--sandbox-state-readable-root <SANDBOX_STATE_READABLE_ROOT>`、`--sandbox-state-disable-network`、`-P, --permission-profile <NAME>`、`-p, --profile <CONFIG_PROFILE>`、`-C, --cd <DIR>`、`--include-managed-config` |
| `codex sandbox uninstall [OPTIONS]` | 在当前平台沙箱中执行命令，卸载 | 通用 |

#### debug

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex debug [OPTIONS] <COMMAND>` | 模型目录、输入上下文和协议诊断 | 通用 |
| `codex debug models [OPTIONS]` | 输出模型目录 JSON，可选择只读随包版本 | 通用、`--bundled` |
| `codex debug app-server [OPTIONS] <COMMAND>` | 模型目录、输入上下文和协议诊断，app-server 诊断 | 通用 |
| `codex debug app-server send-message-v2 [OPTIONS] <USER_MESSAGE>` | 模型目录、输入上下文和协议诊断，发送协议 V2 调试消息 | 通用 |
| `codex debug prompt-input [OPTIONS] [PROMPT]` | 模型目录、输入上下文和协议诊断，打印模型可见输入 | 通用、`-i, --image <FILE>...` |

#### 会话管理

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex resume [OPTIONS] [SESSION_ID] [PROMPT]` | 恢复保存会话 | 通用、`--last`、`--all`、`--include-non-interactive`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`--cloud`、`--env <ENV_ID>`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--add-dir <DIR>`、`-a, --ask-for-approval <APPROVAL_POLICY>`、`--search`、`--no-alt-screen`、`--no-daemon`、`-V, --version` |
| `codex queue [OPTIONS] --thread <THREAD> --message <TEXT>` | 投递一条消息。可尝试恢复目标线程，需再查运行结果 | 通用、`--thread <THREAD>`、`--message <TEXT>`、`--resume`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`-p, --profile <CONFIG_PROFILE_V2>`、`--strict-config`、`-C, --cd <DIR>` |
| `codex archive [OPTIONS] <SESSION>` | 归档会话 | 通用、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--add-dir <DIR>`、`--strict-config` |
| `codex delete [OPTIONS] <SESSION>` | 永久删除指定会话，先核对 ID，优先考虑归档 | 通用、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--add-dir <DIR>`、`--strict-config`、`--force` |

#### 数据迁移

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex migrate-rollouts [OPTIONS]` | 默认预览旧会话迁移范围，仅显式 apply 才发布迁移 | 通用、`--apply`、`--thread <THREAD_ID>`、`--max-mib-per-second <MIB>`、`--json`、`--verbose` |
| `codex migrate-nfs-db [OPTIONS]` | 实验性操作，会原地改变 SQLite 日志模式。不要当健康检查运行 | 通用、`--staging-dir <STAGING_DIR>` |

#### 会话管理

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex unarchive [OPTIONS] <SESSION>` | 恢复归档 | 通用、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--add-dir <DIR>`、`--strict-config` |
| `codex fork [OPTIONS] [SESSION_ID] [PROMPT]` | 分叉保存会话 | 通用、`--last`、`--all`、`--remote <ADDR>`、`--remote-auth-token-env <ENV_VAR>`、`--strict-config`、`--cloud`、`--env <ENV_ID>`、`-i, --image <FILE>...`、`-m, --model <MODEL>`、`--oss`、`--local-provider <OSS_PROVIDER>`、`-p, --profile <CONFIG_PROFILE_V2>`、`-s, --sandbox <SANDBOX_MODE>`、`--approve-for-me`、`--dangerously-bypass-approvals-and-sandbox`、`--dangerously-bypass-hook-trust`、`-C, --cd <DIR>`、`--worktree`、`--add-dir <DIR>`、`-a, --ask-for-approval <APPROVAL_POLICY>`、`--search`、`--no-alt-screen`、`--no-daemon`、`-V, --version` |

#### exec-server（实验）

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex exec-server [OPTIONS] [COMMAND]` | 实验远端执行服务 | 通用、`--strict-config`、`--linux-sandbox-pid-namespace <MODE>`、`--linux-sandbox-transparent-tcp`、`--tcp-upstream-proxy <HOST:PORT>`、`--proxy-private-ips-via-upstream`、`--concurrent-requests <COUNT>`、`--listen <URL>`、`--ws-auth <MODE>`、`--ws-token-file <PATH>`、`--ws-token-sha256 <HEX>`、`--ws-shared-secret-file <PATH>`、`--ws-issuer <ISSUER>`、`--ws-audience <AUDIENCE>`、`--ws-max-clock-skew-seconds <SECONDS>`、`--remote <URL>`、`--remote-transport <REMOTE_TRANSPORT>`、`--environment-id <ID>`、`--name <NAME>`、`--use-agent-identity-auth`、`--registration-bearer-stdin`、`--executor-credential-stdin`、`--chatgpt-token-stdin`、`--chatgpt-account-id <ID>`、`--aws-sigv4`、`--aws-profile <PROFILE>`、`--aws-region <REGION>`、`--aws-service <SERVICE>`、`--exit-on-stdin-close` |
| `codex exec-server forward [OPTIONS] --remote <URL> --environment-id <ID> --connect <URL>` | 实验远端执行服务，执行服务转发 | 通用、`--connect <URL>`、`--strict-config`、`--linux-sandbox-pid-namespace <MODE>`、`--linux-sandbox-transparent-tcp`、`--tcp-upstream-proxy <HOST:PORT>`、`--proxy-private-ips-via-upstream`、`--remote <URL>`、`--remote-transport <REMOTE_TRANSPORT>`、`--environment-id <ID>`、`--name <NAME>`、`--use-agent-identity-auth`、`--registration-bearer-stdin`、`--executor-credential-stdin`、`--aws-sigv4`、`--aws-profile <PROFILE>`、`--aws-region <REGION>`、`--aws-service <SERVICE>`、`--exit-on-stdin-close` |

#### features

| 用法 | 操作含义 | 帮助列出的选项 |
|---|---|---|
| `codex features [OPTIONS] <COMMAND>` | 查询/启停功能开关 | 通用 |
| `codex features list [OPTIONS]` | 查询/启停功能开关，列举 | 通用 |
| `codex features enable [OPTIONS] <FEATURE>` | 查询/启停功能开关，启用 | 通用 |
| `codex features disable [OPTIONS] <FEATURE>` | 查询/启停功能开关，禁用 | 通用 |

## 9. 取一条命令复核本页

例如想知道“审查能否使用指定模型和 JSON 事件”，不要只看根命令。对照下面的输出，再看上面的运行时约束。

```powershell
codex --version
codex review --help
codex exec review --help
codex exec --help
```

独立 `review` 帮助没有列出 `--json`，`exec review` 有。若还需要匹配一份严格的业务 JSON Schema，就选普通 `exec` 配审查提示和 `--output-schema`。遇到本机版本低于本文时，以实际帮助和该标签下的实现为准。

### 资料与边界

- OpenAI 发布说明　[0.171.0](https://github.com/openai/codex/releases/tag/rust-v0.171.0)、[0.174.0](https://github.com/openai/codex/releases/tag/rust-v0.174.0)、[0.175.0](https://github.com/openai/codex/releases/tag/rust-v0.175.0)、[0.176.0](https://github.com/openai/codex/releases/tag/rust-v0.176.0)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[命令入口](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/main.rs)、[非交互参数](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/cli.rs)、[终端斜杠命令](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)、[非交互执行逻辑](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/lib.rs)
- [旧命令退休测试](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/config_override_args_tests.rs)、[执行参数作用范围](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/conversation_options.rs)、[审批与搜索限制](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/launch_flags.rs)、[Cloud 与 Remote 校验](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/remote.rs)。
- 本页命令树以 0.180.0 Windows x64 官方 npm 包为样本，其他系统的沙箱、桌面集成与条件编译选项可能不同。帮助核对不代表执行过删除、迁移、身份变更或云端任务。
