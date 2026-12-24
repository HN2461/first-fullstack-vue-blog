---
title: "第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）"
slug: "ai-agent-codex-codex-edeadb5e"
summary: "按 CLI 0.180.0 重整 106 个顶层键、嵌套字段、255 项功能状态和管理员约束。提供 Windows 脱敏模板、独立 profile、MCP 超时、审批、模型与网关的迁移实例。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "CCSwitch"
  - "Codex"
  - "Windows"
  - "config.toml"
  - "配置字段"
status: "published"
sortOrder: 30
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf5a"
originalSlug: "ai-agent-codex-codex-edeadb5e"
originalStatus: "published"
publishedAt: "2026-06-04T13:38:33.777Z"
updatedAt: "2026-11-17T15:01:25.278Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）

> 2026-12-23 更新。基于官方 0.180.0 的配置定义、加载代码及 Windows x64 版命令输出。保留 HN246 的目录示例，示例值与本机真实凭据分开。

[[toc]]

查一个问题时，先找下面对应的入口。第一次使用只需读第 1 到 7 节。第 18 节用于检索键名、类型和功能阶段，第 19 节核对迁移，第 20 节供组织管理员区分约束来源。

## 1. 从 0.169.0 升级到 0.180.0，先处理这几项

对比 [0.169.0](https://github.com/openai/codex/blob/rust-v0.169.0/codex-rs/core/config.schema.json) 和 [0.180.0](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json) 两份配置定义，顶层从 103 个键增至 106 个。没有删除顶层键，原来的子字段、默认行为和命令入口仍会变。

| 检查项 | 0.180.0 的具体变化或限制 | 实际处理 |
|---|---|---|
| `code_mode.heartbeat_interval_s` | 新顶层表，设置空闲 gRPC 流心跳间隔，单位秒，0 关闭 | 没有相关连接问题时无需填写，不能靠它启用 Code Mode |
| `responses.process_mode` | 新顶层表。默认 `streaming` 允许边接收边处理，`after_complete_response` 在响应完成、同步后置钩子结束并计入预算后按序处理 | 排查工具开始时间时才比较，不决定请求协议 |
| `rollout_trace` | 新顶层表。`max_bytes` 默认 256 MiB，`max_payload_bytes` 默认 64 MiB | 一个限制总量，另一个按单份未压缩负载计，均为字节。只影响已开启的记录 |
| `approval_policy` / `approvals_reviewer` | 符合条件的工作区写入会话可默认自动审核 | 需要人工决策时明确写 `user`，已有组织策略仍生效 |
| `model_providers.<键>.usage_url` | 可配置当前用户的完整支出查询端点，读取会携带该 Provider 凭据 | 无明确契约就省略，不能填任意统计页面 |
| `features.multi_agent` | 旧开关已弃用，普通偏好改查 `agents.enabled` | `features.multi_agent_v2` 启用时有更高优先级 |
| `features.tui_workspace` | 本次独立 Windows 包读到 stable / true | 旧版“必须手动开启”已过时，先检查 `codex features list` |
| `tui.copy_on_select` | 新模板用 `"auto"`、`"always"`、`"never"` | 老模板中的布尔写法不要继续复制。默认随终端决定 |
| `tools.image_generation.storage` | 支持 `"codex_home"` 与 `"workspace"`，前者为默认 | 后者由默认执行端按文件权限写入，记得检查 Git 状态 |
| `realtime.voice` / `tools.client_search_provider` | 两个旧子键都不在 0.180.0 的对应表内 | 删除过期覆盖，语音选项从当前客户端核对 |
| `otel.resource_attributes` | 给显式 OTLP 日志、追踪、指标共用字符串属性，Codex 自有同名属性优先 | 不包含用户密钥、原文或个人标识，不改变内置分析设置 |
| `-c` / `--config` | 帮助已标记弃用，只为旧覆盖保留 | 有专用参数先用专用参数，长期设置写文件 |

### 读者最容易混淆的三个结果

- TOML 能解析，只表示写法成立。键可能落进了上一个表。
- 配置定义接受，表示这个版本认识它。旧兼容字段可能已经没有行为，项目层还会过滤部分用户设置。
- 客户端显示启用，只说明该环境报告了这个值。账户、模型、MCP 服务、管理员和平台仍可限制使用。

## 2. 从现象找到配置归属

| 问题 | 从哪里开始 | 能核对的证据 |
|---|---|---|
| 请求发给谁，登录是否有效 | 用户配置、独立 profile、服务方后台 | `codex login status`、`/status`、新建会话结果 |
| 文件为什么不能改 | 沙箱、权限配置、审批规则、系统访问控制 | `/permissions`、实际报错路径、`/warnings` |
| 哪个规则让任务按这个流程跑 | 用户或项目 `AGENTS.md`、技能、当前请求 | 让模型列出实际采用的约束和出处，人工对照文件 |
| 工具看不见或调用失败 | `mcp_servers`、插件、授权、宿主 | `codex mcp list`、`/mcp verbose` 和单次调用结果 |
| 终端主题、桌面外观或编辑器快捷键 | `[tui]`、桌面设置或 VS Code 设置 | 分别看各端，别用一个端的版本推断其他端 |

## 3. 在 Windows、macOS 和 WSL 找到正确文件

默认用户目录是 `~/.codex`。如果已设置 `CODEX_HOME`，先检查实际进程使用的目录。下面的命令只打印路径和存在性。

```powershell
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$configPath = Join-Path $codexHome 'config.toml'
$configPath
Test-Path -LiteralPath $configPath -PathType Leaf
Get-Command codex -All | Select-Object Source
```

在 macOS、Linux 或 WSL 终端中可用以下命令。WSL 中的 `$HOME` 与 Windows 用户目录通常不同。

```bash
printf '%s\n' "${CODEX_HOME:-$HOME/.codex}/config.toml"
command -v codex
```

| 所在位置 | 适合放什么 |
|---|---|
| `$CODEX_HOME/config.toml` | 用户通用偏好、可信 Provider、本机工具定义 |
| `$CODEX_HOME/readonly_audit.config.toml` | `--profile readonly_audit` 显式选用的配置层 |
| 仓库内 `.codex/config.toml` | 通过信任检查后，团队共享的普通项目偏好 |
| 用户或项目 `AGENTS.md` | 验证步骤、边界和协作规范，避免存密钥 |
| `requirements.toml`、设备或云端策略 | 组织允许的登录、模型、网络、审批和工具范围 |

## 4. 同一个键出现多次时怎么查

按普通文件覆盖关系，先看系统设置，再看用户主文件、独立 profile、受信任的项目层和显式会话参数。项目层从根目录走到当前目录，靠近当前目录的配置可以覆盖上层。最后还要看受管配置和约束，命令行无法保证覆盖受管要求。对恢复的旧会话，要单独核实该线程保存的模型、服务商和权限。

举例说，用户文件把 `model_verbosity` 设为 `"low"`，独立配置设为 `"medium"`，受信任的项目配置设为 `"high"`。先用同一目录、同一登录的新会话查看 `/debug-config`。再换一个没有项目覆盖的目录验证，避免把目录变化误判为 profile 失效。若模型不支持调整输出详略，即便键值读对了，回答长度也可能相近。

`/debug-config` 关注配置层和约束来源，`/status` 关注会话状态，`/permissions` 关注操作范围，`/warnings` 用来查被忽略的字段。确定是哪一层在生效后，再改那一处。

## 5. HN246 机器上的路径示例

默认路径写作 `C:\Users\HN246\.codex\config.toml`。以前保存到桌面的 `config.toml`、`codex.config.hn246.toml` 和 CCSwitch 说明可以当作迁移材料。桌面副本不会只因文件名相似就参与加载。下文是便于复现的脱敏配置，不包含本人的私有凭据、可访问网关或批量信任目录。

| 环境 | 2026-12-23 核对结果 | 判断依据 |
|---|---|---|
| PowerShell 当前命令 | `codex-cli 0.177.4` | PATH 解析到的 `codex --version` |
| 独立核对的 Windows x64 包 | `codex-cli 0.180.0` | 官方 npm 完整性校验、版本和子命令帮助 |
| 桌面应用包 | `OpenAI.Codex 26.1215.9514.0` | Windows 包信息，不表示其后台等于 PATH 版本 |
| VS Code 扩展样本 | `openai.chatgpt 26.51218.51550` | 已安装包中的设置声明，多份版本并存时仍需确认实际运行版本 |

## 6. HN246 脱敏配置，从最小文件开始

下面是希望在日常本地编码中由本人处理审批请求的示例。认证已经通过正常入口完成。先保持默认 Provider 和账号可用模型，不加网关、外部 MCP 或全盘信任。仓库不允许使用搜索时可先保持 `disabled`。

```toml
# 所有根键放在第一个表头前，避免意外嵌入子表。
sandbox_mode = 'workspace-write'
approval_policy = 'on-request'
approvals_reviewer = 'user'
web_search = 'disabled'

[sandbox_workspace_write]
# 只控制该沙箱内命令的网络，不等同于关闭模型服务或外部连接器。
network_access = false

[tui]
copy_on_select = 'auto'
collapse_turn_details = true
sidebar_width_percent = 35
max_conversation_width = 110
close_command_center_on_chat_switch = false
```

这里的 35% 和 110 列是排版偏好，非内置默认。侧栏为 1–99%，对话宽度为 20–65535 列。窄终端可先删宽度覆盖。要新增根键，应回到 `[sandbox_workspace_write]` 之前。已经存在的节直接合并字段，同名表不要重复声明。

## 7. 高频字段的取舍

### 7.1 模型、推理强度、输出详略

```toml
# 可选的根级示例，仅在当前服务明确提供这个模型时使用。
model = 'gpt-6.2-sol'
model_reasoning_effort = 'medium'
model_verbosity = 'low'
model_reasoning_summary = 'auto'
```

这个组合希望投入适中、回答简短。它是演示值。0.180.0 包内 `gpt-6.3-astra`、`gpt-6.2-sol` 的默认强度均为 `low`。前者列出 `persistent`，后者最高列到 `ultra`。强度在配置定义中是非空字符串，模型仍会校验是否支持。`model_verbosity` 调整输出详略，`model_reasoning_summary` 只请求可用摘要。临时改动可以在本地 `exec` 上使用 `--effort`、`--verbosity`、`--reasoning-summary`，不必反复改主文件。

### 7.2 上下文窗口与压缩

0.180.0 随包目录中 Astra 6.3 的 `context_window` 为 272000，Sol 6.2 为 500000，二者 `max_context_window` 都是 872000。账号、服务端元数据、预留空间、实际输入和工具输出共同影响可用预算。不要用旧模板 `1050000 / 900000` 强行声明能力。

| 字段或动作 | 能改变什么 |
|---|---|
| `model_context_window` | 覆盖客户端计算的窗口，可能让预算判断偏离服务实际值 |
| `model_auto_compact_token_limit` | 设置自动压缩触发阈值。没有测量依据时保留默认 |
| `model_post_turn_compact_threshold_percent` | 最终回复后另按占比检查，0 或未设关闭这项触发 |
| `tool_output_token_limit` | 限制进入上下文的工具输出预算 |
| `/compact` | 对长会话历史做摘要 |
| `tui.collapse_turn_details` | 把已完成的活动折叠起来，阅读更方便，不释放上下文 |

0.180.0 在回合前自动压缩时也计入待发送的用户文本。遇到大日志仍应先截取错误附近的段落和复现命令，避免一次灌入整个构建目录。

### 7.3 沙箱、审批策略和审核者

`sandbox_mode` 约束本地命令可做什么，`approval_policy` 决定何时请求，`approvals_reviewer` 决定交给谁。工作区内普通编辑可以无需审批。`never` 关闭请求，遇到需要授权的动作可能直接失败。`on-request` 也不保证每步都问人。符合条件的工作区写入会话默认可能使用自动审核，显式偏好和组织策略优先。

精细控制时可把下面这一整行作为第 6 节的 `approval_policy` 替换项。选项表达是否允许出现这类请求。`false` 会自动拒绝对应的请求，`true` 也不会预先批准操作。

```toml
approval_policy = { granular = { sandbox_approval = true, rules = true, mcp_elicitations = false, request_permissions = false, skill_approval = false } }
```

前三项是该结构要求的字段。`untrusted` 是项目信任值，不能填在这个位置。非交互 `exec` 收到需要人工处理的审批请求会立即拒绝，要自己审查就回交互终端。不要因为 CI 等不到输入而改成无沙箱运行。

### 7.4 搜索、网络和工具授权

`web_search` 支持 `disabled`、`cached`、`indexed`、`live`。本地 `exec --web-search disabled` 可以关闭内置搜索，`codex --search` 请求实时搜索。Full Access 下缓存模式可能升级为实时。内置搜索、命令网络、工具进程和远端服务授权分别控制，想限制外发数据要按实际路径逐一核对。

## 8. 认证与隐私边界

1. 登录状态通过 `codex login status` 查看。使用系统凭据库时不能以有无 `auth.json` 判断登录成败。
2. 自建网关用独立服务凭据，配置文件只保留环境变量名。不能把官方登录态交给第三方接口。网关 OAuth、MCP OAuth 和 CLI 登录分开处理。
3. `disable_response_storage` 不在本版配置定义中。`--ephemeral` 关注本地会话文件，`--no-read-memories` 关注本次记忆读取，两者都不能代替服务提供方的数据保留政策。
4. 文件备份、诊断 ZIP、命令历史和编辑器同步都可能保留内容。分享之前逐项检查，只保留必要字段。发现泄露应由对应服务撤销或轮换凭据。

## 9. MCP 工具配置和超时

可选工具先单独接入，确认启动来源、业务权限和版本。下例为两个互不依赖的配置片段，默认停用。路径和域名都是占位值，替换成已核准、固定版本的本机程序或服务后再按需启用。

```toml
[mcp_servers.docs_local]
enabled = false
command = 'node'
args = ['C:\Tools\approved-docs\server.mjs']
startup_timeout_sec = 20
tool_timeout_sec = 60
enabled_tools = ['search_docs', 'read_page']

[mcp_servers.docs_remote]
enabled = false
url = 'https://docs.example.com/mcp'
bearer_token_env_var = 'DOCS_MCP_TOKEN'
required = false
```

| 现象 | 核查方法 |
|---|---|
| Windows 独立终端能启动，App 找不到程序 | 看运行宿主和 PATH，改用已验证的可执行文件绝对路径，核对工作目录与引号 |
| 刚打开会话没看到某个服务 | 先查 `enabled`、`startup_readiness`、`mcp_optional_startup_grace_ms`。可选服务可能延迟启动 |
| 连接成功，调用太慢 | `startup_timeout_sec` 控制启动，`tool_timeout_sec` 控制调用。不要填 `tool_timeout_ms`，旧 `startup_timeout_ms` 与秒写法择一 |
| 连接成功，找不到某个工具 | 对照服务公开名称、`enabled_tools`、`disabled_tools`、当前用户授权及组织政策 |
| 已收到任务编号 | 对支持的任务型 MCP，0.180.0 可继续跟踪进度。区分成功、失败、取消和超时，别重复提交写操作 |

旧机器曾用 Context7 查库文档，用 Chrome DevTools MCP 做受许可的浏览器检查。两者都需要先审查安装包、固定版本和启动参数。不要照搬其他用户的缓存目录、默认允许浏览器访问或把动态下载的最新包当受控依赖。`required = true` 适合服务不可用就应中止的工作流。

## 10. 项目信任与持久状态

```toml
# 示例仅表示暂不加载该项目的本地配置。真实路径按本机实际仓库替换。
[projects.'C:\Users\HN246\Desktop\example-project']
trust_level = 'untrusted'
```

可信选择适用于具体项目。不要一次信任整个桌面、下载目录或所有克隆仓库。`--trust` 会保存信任，`--ephemeral` 不撤销它，也不能强制覆盖显式不信任。即使项目可信，用户专有字段仍会被过滤，见第 19 节。

## 11. 桌面端、终端和 Windows 沙箱

| 设置位置 | 实际作用 |
|---|---|
| `[desktop]` | 宿主透传桌面偏好。旧样本有 `integratedTerminalShell`、`localeOverride`、`show-context-window-usage` 等，不能从 CLI 定义证明仍支持或接受任意值 |
| `[tui]` | 终端的复制、折叠、键位、侧栏和状态栏。`/statusline` 可在支持的本地会话选择内置项或 MCP 来源 |
| `[windows]` 下的 `sandbox` | Windows 沙箱实现，配置列出 `elevated`、`unelevated`、`mxc`，取决于客户端、系统和策略 |
| 根键 `sandbox_mode` 或 `default_permissions` | 任务的访问范围，不等同于上面三项 |

WSL 里运行的 CLI 要按 Linux 工具链和家目录排查。扩展中的旧开关已在本文核对的 VS Code 包中标为弃用，新工作流见 [第 05 篇：Codex CLI、插件、App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17)。

## 12. 用 CCSwitch 或其他同步工具时，先比对这几类值

- 模型名、Provider ID、网关地址和认证方式需要成组核对。不要把旧机器的完整主配置直接覆盖新机器。
- 拆开可共享的偏好和本机路径。`C:\Users\Administrator`、旧 npm 缓存、WSL 目录、程序绝对路径和自动信任记录都要单独审阅。
- 区分切换工具的编辑对象、实际 `CODEX_HOME`、独立 profile 和项目层。改对了文件也可能被旧线程保留的设置影响。
- 不同步凭据库、认证文件、运行日志、会话数据库或工具生成的临时状态。迁移后从目标设备重新完成登录。

## 13. 先备份，再改一组

在第 3 节已经计算出 `$configPath` 的 PowerShell 中执行。备份含有原配置中的全部内容，只保存在受保护的本机目录。下面只检查文件存在性和长度，避免把原始配置值打到日志里。

```powershell
if (Test-Path -LiteralPath $configPath -PathType Leaf) {
  $backup = "$configPath.$(Get-Date -Format 'yyyyMMdd-HHmmss-fff').bak"
  Copy-Item -LiteralPath $configPath -Destination $backup -ErrorAction Stop
  Get-Item -LiteralPath $backup | Select-Object Name, Length, LastWriteTime
}
```

使用 UTF-8 无 BOM 的编辑器。每次只改一个问题涉及的设置，退出正在编辑的配置工具，避免互相覆盖。需要回退时先保存这次失败的差异，确认备份对应机器和时间，再恢复自己改过的字段。

## 14. 验证加载、版本和实际行为

```powershell
codex --version
codex doctor --summary
codex features list
codex debug models --bundled
```

`doctor` 可检查网络及服务状态，离线时网络失败与语法错误分开判断。严格检查可用 `codex --strict-config` 启动交互会话。诊断摘要有时只显示 config 警告，不能当成所有字段都已通过的证明。`features list`、`debug models` 单独执行，0.180.0 拒绝把根级严格模式附在这两个命令上。`--bundled` 只读内置目录，不能验证账号授权。随后用新会话检查 `/debug-config`、`/status`、`/warnings` 和 `/mcp`。只有实际完成预期动作，才算环境可用。

## 15. 常见故障快速定位

| 现象 | 最有用的下一步 |
|---|---|
| 配置正常但还是旧模型 | 新建会话，检查服务商、线程绑定和显式启动参数 |
| `Ignored unsupported project-local config keys` | 对照第 19 节，只把经本人核验的用户专属配置放到用户层 |
| 想看人工审批，命令却直接失败 | 确认是不是非交互运行，再核对 `approval_policy`、`approvals_reviewer` 与策略 |
| 复制行为不一致 | 先试 `auto`，再核对终端原生复制、tmux、选择区和按键冲突 |
| 外部工具突然失去之前状态 | 检查后台服务重启、线程卸载及 MCP 连接是否关闭，服务端临时状态可能消失 |
| 模型和界面症状混在一起 | 将模型强度、回答详略、上下文预算和 UI 折叠分开测试 |

## 16. 独立 profile，按工作场景切换

`$CODEX_HOME/dev_safe.config.toml` 用于人工参与的日常开发。

```toml
sandbox_mode = 'workspace-write'
approval_policy = 'on-request'
approvals_reviewer = 'user'
```

`$CODEX_HOME/readonly_audit.config.toml` 用于只读排查。

```toml
sandbox_mode = 'read-only'
approval_policy = 'never'
web_search = 'disabled'
```

`$CODEX_HOME/deep_refactor.config.toml` 在模型支持时提高推理强度。

```toml
sandbox_mode = 'workspace-write'
approval_policy = 'on-request'
approvals_reviewer = 'user'
model_reasoning_effort = 'high'
```

```powershell
codex --profile dev_safe
codex exec --profile readonly_audit "只读列出入口文件和相关测试"
codex --profile deep_refactor
```

独立文件叠加在用户主配置之上，未覆盖的值仍可能继承。它不会清空原有 MCP、工具或账号。旧式内联 `[profiles.dev_safe]` 与同名独立文件会冲突。先换一个未占用的名字验证，确认无误再迁移旧表。

## 17. 一组适合复现差异的检查

保持同一目录和同一登录，分别启动默认、开发、只读会话。每次记录目录、配置层、模型、审核者和写入范围。只让它读取一个已知文件，写权限通过 `/permissions` 核对，无需真的写入。然后只切一次目录或 Provider 作对照。这样可以区分继承问题、隐藏的项目覆盖和旧线程状态。

## 18. 0.180.0 配置字段字典

本节依据 [OpenAI 的 0.180.0 配置定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)。查找时先搜完整键名，例如 `tui.max_conversation_width`。动态表用 `<键>` 表示一个真实名称，`[]` 表示数组元素。竖列中的斜线或“或”表示值择一。若不同分支存在同名字段，表中合并其类型，实际对象须满足选定分支。`—` 表示没有单独的简短说明，保留的英文来自该版本字段或功能说明。

仅列出有明确声明的默认值。服务端下发、组织策略、平台、账号、项目和启动参数会改变最终取值。`desktop` 等开放对象不能从 CLI 定义推断出所有子字段。不要把整张表粘进配置。

### 18.1 全部 106 个顶层键

| 顶层键 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `agents` | 表 | Agent 角色、并发、深度和子代理默认模型，按任务开启。 |
| `allow_login_shell` | 布尔 | 允许 shell 工具请求 login shell，未设时默认允许。 |
| `allow_symlinked_codex_home` | 布尔 | macOS 下是否信任 Codex home 的符号链接目标，仅宿主用户启动配置读取。 |
| `analytics` | 表 | 机器上的产品分析开关，enabled 默认 true。 |
| `approval_policy` | `"on-request"` 或 表 或 `"never"` | 何时发起审批。交互支持 on-request 和 never，TOML 还可设 granular。 |
| `approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | 已发出的审批请求交给谁。人工用 user，自动用 auto_review，末项只为旧版兼容。 |
| `apps` | 表 | Apps/连接器的默认策略、单应用和单工具策略。 |
| `apps_mcp_product_sku` | 字符串 | 产品拥有的 Apps MCP SKU 标记，通常由产品管理。 |
| `audio` | 表 | 机器上的语音输入输出设备与输入声道偏好。 |
| `auto_review` | 表 | 自动审批审核器的 policy、extra_policy 和熔断策略。 |
| `background_terminal_max_timeout` | 整数 ≥ 0 | 后台终端单次轮询上限，毫秒，默认 300000。 |
| `browser_use` | 表 | 按 origin 控制浏览器访问、上传下载及 CDP 权限。 |
| `chatgpt_base_url` | 字符串 | ChatGPT 请求基址，与 OpenAI API provider 基址分开。 |
| `check_for_update_on_startup` | 布尔 | 启动检查升级，默认 true，集中管理升级时可关闭。 |
| `cli_auth_credentials_store` | `"file"` 或 `"keyring"` 或 `"auto"` 或 `"ephemeral"` | CLI 登录凭据后端。默认 file，keyring 使用系统凭据库，auto 允许回退文件。 |
| `cloud` | 表 | 云端拥有的设置，含 bundled skills。 |
| `code_mode` | 表 | Code Mode 会话选项，心跳设置与功能开关分开。 |
| `compact_prompt` | 字符串 | 压缩会话历史的提示词覆盖，通常保持默认。 |
| `computer_use` | 表 | 按 macOS bundle ID、Windows AUMID/EXE 控制桌面应用访问。 |
| `daybreak` | 布尔 | 限定访问计划的偏好，仍需账户和模型符合条件。 |
| `default_permissions` | 字符串 | 选择内置 :workspace/:read-only 等或命名权限 profile。 |
| `desktop` | 动态表 | 桌面设置透传对象，CLI schema 不枚举其任意键，具体由桌面版本决定。 |
| `developer_instructions` | 字符串 | 作为 developer 消息提供的额外指令。 |
| `disable_paste_burst` | 布尔 | 旧兼容键，优先使用 tui.disable_paste_burst。 |
| `experimental_compact_prompt_file` | 字符串 | 实验性的压缩提示词文件覆盖。 |
| `experimental_realtime_start_instructions` | 字符串 | 实验语音传输/模型/提示上下文覆盖，源码标注不要作为日常配置。 |
| `experimental_realtime_webrtc_call_base_url` | 字符串 | 实验语音传输/模型/提示上下文覆盖，源码标注不要作为日常配置。 |
| `experimental_realtime_ws_backend_prompt` | 字符串 | 实验语音传输/模型/提示上下文覆盖，源码标注不要作为日常配置。 |
| `experimental_realtime_ws_base_url` | 字符串 | 实验语音传输/模型/提示上下文覆盖，源码标注不要作为日常配置。 |
| `experimental_realtime_ws_model` | 字符串 | 实验语音传输/模型/提示上下文覆盖，源码标注不要作为日常配置。 |
| `experimental_realtime_ws_startup_context` | 字符串 | 实验语音传输/模型/提示上下文覆盖，源码标注不要作为日常配置。 |
| `experimental_thread_store` | 表 | 实验线程存储实现，不要作为日常配置。 |
| `experimental_use_unified_exec_tool` | 布尔 | 旧实验执行工具开关，优先查 features.unified_exec。 |
| `features` | 表 | 功能开关与部分结构化选项，先查 18.3 的阶段和当前值。 |
| `feedback` | 表 | 反馈收集开关，默认启用。 |
| `file_opener` | `"vscode"` / `"vscode-insiders"` / `"windsurf"` / `"cursor"` 或 `"none"` | 本地文件引用的链接协议/编辑器。 |
| `forced_chatgpt_workspace_id` | 字符串 或 数组（字符串） | 限定可登录的 ChatGPT workspace。 |
| `forced_login_method` | `"chatgpt"` / `"api"` | 限定允许的登录方式。 |
| `ghost_snapshot` | 表 | 仅为历史配置兼容保留，不代表恢复旧 undo 功能。 |
| `goals` | 表 | 持续目标的 token 预算上限。 |
| `hide_agent_reasoning` | 布尔，默认 `false` | 控制界面中可用推理事件的显示，不改变计算强度。 |
| `history` | 表，默认 `{"max_bytes":null,"persistence":"save-all"}` | history.jsonl 的持久化与大小上限，不等于完整线程存储。 |
| `hooks` | 表 | 生命周期 Hook 和信任状态，执行需符合来源信任规则。 |
| `include_apps_instructions` | 布尔 | 控制注入 Apps 指令块。 |
| `include_collaboration_mode_instructions` | 布尔 | 控制注入协作模式指令块。 |
| `include_environment_context` | 布尔 | 控制注入环境上下文。 |
| `include_environment_context_time` | 布尔 | 控制环境说明中是否提供日期和时区，不调整操作系统时间。 |
| `include_permissions_instructions` | 布尔 | 控制注入权限指令块。 |
| `instructions` | 字符串 | 系统指令覆盖，通常保持产品默认。 |
| `log_dir` | 字符串 | 文本日志目录，默认 $CODEX_HOME/log。显式设置还会影响 SQLite 日志位置，已有数据不自动迁移。 |
| `marketplaces` | 动态表，默认 `{}` | 插件市场来源与同步元数据，通常通过 plugin marketplace 管理。 |
| `mcp_enterprise_managed_auth` | 表 | 企业 IdP 管理的 MCP/插件共享认证。 |
| `mcp_oauth_callback_port` | 整数 ≥ 0 | MCP OAuth 本地回调端口，未设时随机可用端口。 |
| `mcp_oauth_callback_url` | 字符串 | OAuth 重定向 URI，本地监听仍绑定 loopback。 |
| `mcp_oauth_credentials_store` | `"auto"` 或 `"file"` 或 `"keyring"` 或 `"disabled"` | MCP OAuth 本地存储。auto 尝试系统凭据库并可回退文件，disabled 同时关闭本地凭据读写、删除和 OAuth 登录。 |
| `mcp_optional_startup_grace_ms` | 整数 ≥ 0 | 初始工具目录等待可选 MCP 的共享时间，默认 1000ms，0 改为逐服务超时。 |
| `mcp_servers` | 动态表，默认 `{}` | 外部 MCP 服务、OAuth、工具白名单、超时与工具审批。 |
| `memories` | 表 | 记忆使用、生成、提取、合并与清理策略。 |
| `model` | 字符串 | 默认模型覆盖，未设时允许服务端/目录选择默认模型。 |
| `model_auto_compact_token_limit` | 整数 | 触发自动压缩的 token 阈值，不能扩大模型实际窗口。 |
| `model_auto_compact_token_limit_scope` | `"total"` 或 `"body_after_prefix"` | 压缩阈值计入完整上下文或 carried prefix 后的 token。 |
| `model_catalog_json` | 字符串 | 启动时加载模型目录 JSON，线程内覆盖不会重新加载。 |
| `model_context_window` | 整数 | 客户端管理上下文的预算覆盖，实际支持仍由模型和服务端决定。 |
| `model_instructions_file` | 字符串 | 覆盖模型内置指令，源码强烈不建议普通用户使用。 |
| `model_post_turn_compact_threshold_percent` | 整数 ≥ 0 ≤ 100 | 回合结束时按可用窗口占比触发压缩，未设或为 0 时关闭此触发器。 |
| `model_provider` | 字符串 | 选择服务商 ID，放在用户配置或独立 profile 中，项目层会过滤。 |
| `model_providers` | 动态表，默认 `{}` | Provider 定义，新建时避开保留 ID。特殊内置 Provider 仅允许指定配置。 |
| `model_reasoning_effort` | 字符串（最短 1） | 模型声明的非空强度名，需与实际目录匹配。 |
| `model_reasoning_summary` | `"auto"` / `"concise"` / `"detailed"` 或 `"none"` | 推理摘要方式，与 reasoning effort 分开。 |
| `model_verbosity` | `"low"` / `"medium"` / `"high"` | 模型文本详细度，须模型支持。 |
| `notice` | 表 | 已读通知和迁移提示状态，通常由界面写入。 |
| `notify` | 数组（字符串） | 通知外部命令，不是工具权限开关。 |
| `openai_base_url` | 字符串 | 内置 openai provider 的 API 基址覆盖。 |
| `orchestrator` | 表 | 环境编排层拥有的 MCP/skills 开关。 |
| `oss_provider` | 字符串 | 本地模型默认 provider，例如 ollama/lmstudio。 |
| `otel` | 表 | 遥测导出、trace、metrics、TLS 与日志数据范围。 |
| `permissions` | 动态表 | 命名权限的定义。具体子项参见 PermissionProfileToml 和加载器。 |
| `personality` | `"none"` / `"friendly"` / `"pragmatic"` | 旧值兼容字段。请用明确的输出要求控制回复风格。 |
| `plan_mode_reasoning_effort` | 字符串（最短 1） | Plan 模式单独的推理强度。 |
| `plugins` | 表，默认 `{}` | 单插件及其 MCP 服务启用和工具策略。 |
| `profile` | 字符串 | 旧内联表的选择器。新命令行 --profile 读取独立文件。 |
| `profiles` | 动态表，默认 `{}` | 历史 [profiles.*] 表兼容结构，与新同名 --profile 冲突。 |
| `project_doc_fallback_filenames` | 数组（字符串），默认 `[]` | 找不到 AGENTS.md 时按顺序尝试的文件名。 |
| `project_doc_max_bytes` | 整数 ≥ 0 | 项目说明的累计读取预算，按字节计算，默认 32768。 |
| `project_root_markers` | 数组（字符串） | 发现项目根的标记，默认 .git。 |
| `projects` | 动态表 | 按项目路径保存 trusted/untrusted 信任状态。 |
| `realtime` | 表 | 实时会话版本及传输等设置，旧 voice 子键已离开本表。 |
| `responses` | 表 | 响应内容的处理时机，与传输协议、回答长度分开。 |
| `responses_api_metadata` | 动态表 | 产品拥有的 Responses metadata，不是任意无限制业务字段。 |
| `review_model` | 字符串 | 审查模型覆盖，未设沿用当前会话模型。 |
| `rollout_trace` | 表 | 已开启本地轨迹记录时的容量上限，填数值不会自动启用记录。 |
| `sandbox_mode` | `"read-only"` / `"workspace-write"` / `"danger-full-access"` | 命令的沙箱模式，避免混用相互冲突的命名权限设置。 |
| `sandbox_workspace_write` | 表 | workspace-write 的附加可写目录、网络和临时目录策略。 |
| `service_tier` | 字符串 | 请求服务档位，如 default、priority、flex。fast 作为兼容值，计费与支持情况看模型及服务。 |
| `shell_environment_policy` | 表 | 子进程环境变量继承、过滤、白名单和显式设置。 |
| `show_raw_agent_reasoning` | 布尔 | 适用于客户端能接收的事件，不会提供服务端未返回的内部推理。 |
| `skills` | 表 | Skills 开关、单 skill 配置及指令上下文预算。 |
| `sqlite_home` | 字符串 | SQLite 状态位置，默认 CODEX_SQLITE_HOME 或 CODEX_HOME。 |
| `suppress_unstable_features_warning` | 布尔 | 隐藏开发中开关提示，不会让功能变稳定。 |
| `thread_unload_delay_secs` | 整数 ≥ 0 | 最后一个观察者离开后，空闲线程卸载前等待的秒数。默认 60，0 立即卸载，可能释放 MCP 连接。 |
| `tool_output_token_limit` | 整数 ≥ 0 | 上下文保存工具输出的 token 预算。 |
| `tool_suggest` | 表 | 工具安装建议的可发现项及禁用项。 |
| `tools` | 表 | 工具设置，如搜索、计划及生成图片的存放位置。 |
| `tui` | 表 | 终端显示、快捷键、复制、渲染、通知、会话选择等。 |
| `web_search` | `"disabled"` / `"cached"` / `"indexed"` / `"live"` | 内置搜索模式，需服务支持。无沙箱限制时 cached 可能升级为 live。 |
| `windows` | 表 | Windows 沙箱实现选择，与任务 sandbox_mode 分开。 |

### 18.2 嵌套字段与动态名称

表中保留数组本身及其对象子字段，省略单独的数组元素类型重复行。`[profiles.<键>]` 是旧内联结构，它的 `features` 定义与根层一致，只列一次。功能开关的名字、阶段和值集中到 18.3，本节只展开需要子字段的结构。`permissions` 顶层允许动态名称，另按同一份定义中的 `PermissionProfileToml` 展开命名权限。路径匹配和继承仍需由加载器判定。

#### `agents`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `agents.default_subagent_model` | 字符串 | Default model for spawned subagents when the spawn call does not select one. |
| `agents.default_subagent_reasoning_effort` | 字符串（最短 1） | Default reasoning effort for spawned subagents when the spawn call does not select one. |
| `agents.enabled` | 布尔 | 常规子代理工具默认启用，启用 multi_agent_v2 时以后者为准。 |
| `agents.interrupt_message` | 布尔 | Whether to record a model-visible message when an agent turn is interrupted. Defaults to true. |
| `agents.max_concurrent_threads_per_session` | 整数 ≥ 1 | 每个会话可同时打开的子代理线程数。省略时由后端决定。 |
| `agents.max_depth` | 整数 | 旧版多代理嵌套深度限制，V2 忽略此值。 |
| `agents.<键>` | 表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `agents.<键>.config_file` | 字符串 | 角色配置文件。 |
| `agents.<键>.description` | 字符串 | 说明。 |
| `agents.<键>.nickname_candidates` | 数组（字符串） | 子代理昵称候选。 |

#### `analytics`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `analytics.enabled` | 布尔 | 是否启用。 |

#### `approval_policy`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `approval_policy.granular` | 表 | — |
| `approval_policy.granular.mcp_elicitations` | 布尔 | 此 schema 分支必填。 |
| `approval_policy.granular.request_permissions` | 布尔，默认 `false` | Whether to allow prompts triggered by the `request_permissions` tool. |
| `approval_policy.granular.rules` | 布尔 | 此 schema 分支必填。 |
| `approval_policy.granular.sandbox_approval` | 布尔 | 此 schema 分支必填。 |
| `approval_policy.granular.skill_approval` | 布尔，默认 `false` | Whether to allow approval prompts triggered by skill script execution. |

#### `apps`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `apps._default` | 表 | Default settings for all apps. |
| `apps._default.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | 审批审核者。 |
| `apps._default.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for tools unless overridden by per-app or per-tool settings. |
| `apps._default.destructive_enabled` | 布尔 | Whether tools with `destructive_hint = true` are allowed by default. |
| `apps._default.enabled` | 布尔，默认 `true` | 是否启用。 |
| `apps._default.open_world_enabled` | 布尔 | Whether tools with `open_world_hint = true` are allowed by default. |
| `apps.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `apps.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | 审批审核者。 |
| `apps.<键>.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for tools in this app unless a tool override exists. |
| `apps.<键>.default_tools_enabled` | 布尔 | Whether tools are enabled by default for this app. |
| `apps.<键>.destructive_enabled` | 布尔 | Whether tools with `destructive_hint = true` are allowed for this app. |
| `apps.<键>.enabled` | 布尔，默认 `true` | 是否启用。 |
| `apps.<键>.links` | 动态表 | Per-account approval settings keyed by link ID. |
| `apps.<键>.links.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `apps.<键>.links.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | 审批审核者。 |
| `apps.<键>.links.<键>.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for this account unless a tool override exists. |
| `apps.<键>.omit_tools_from` | 数组（`"code_mode"` 或 `"deferred"` 或 `"direct"`） | Model-facing surfaces from which this connector's tools must be omitted, in addition to any server-level omissions. |
| `apps.<键>.open_world_enabled` | 布尔 | Whether tools with `open_world_hint = true` are allowed for this app. |
| `apps.<键>.tools` | 动态表 | Per-tool settings for this app. |
| `apps.<键>.tools.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `apps.<键>.tools.<键>.approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | 单工具审批方式。 |
| `apps.<键>.tools.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | Reviewer for this tool's approval prompts, overriding link-level and app-level settings. |
| `apps.<键>.tools.<键>.enabled` | 布尔 | 是否启用。 |

#### `audio`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `audio.microphone` | 字符串 | — |
| `audio.microphone_channel` | 整数 ≥ 1 或 数组（整数 ≥ 1） | One-based microphone channels to mix; unset mixes all input channels. |
| `audio.speaker` | 字符串 | — |

#### `auto_review`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `auto_review.circuit_break_action` | `"default"` 或 `"strict"` | Controls whether circuit-breaker interruptions include a structured error. Strict mode writes structured errors that older clients may not recognize when reading shared history. Defaults to `default`. |
| `auto_review.conversation_history_max_output_tokens` | 整数 ≥ 1 | Maximum estimated tokens per Guardian history-tool response, before the standard serialization allowance. Defaults to 4,000; stricter parent tool limits still apply. |
| `auto_review.experimental_conversation_history_prompt` | 字符串 | Experimental replacement for the history-retrieval instructions when history tools and Apps are enabled. Omitted or blank values use the built-in prompt. |
| `auto_review.policy` | 字符串 | Additional policy instructions inserted into the guardian prompt. |
| `auto_review.timeout_ms` | 整数 ≥ 0 | Overall Guardian review budget in milliseconds, including setup and retries. Defaults to 90,000. Set to 0 to wait without a review deadline; cancellation and independent transport timeouts still apply. |

#### `browser_use`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `browser_use.allow_history_access` | 布尔 | — |
| `browser_use.default_origin_policy` | 表 | — |
| `browser_use.default_origin_policy.access` | `"allow"` / `"deny"` | — |
| `browser_use.default_origin_policy.downloads` | `"allow"` / `"deny"` | — |
| `browser_use.default_origin_policy.full_cdp_access` | `"allow"` / `"deny"` | — |
| `browser_use.default_origin_policy.uploads` | `"allow"` / `"deny"` | — |
| `browser_use.origins` | 动态表 | — |
| `browser_use.origins.<键>` | 表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `browser_use.origins.<键>.access` | `"allow"` / `"deny"` | — |
| `browser_use.origins.<键>.downloads` | `"allow"` / `"deny"` | — |
| `browser_use.origins.<键>.full_cdp_access` | `"allow"` / `"deny"` | — |
| `browser_use.origins.<键>.uploads` | `"allow"` / `"deny"` | — |

#### `cloud`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `cloud.skills` | 表 | Cloud skills are permitted by default; the host must supply a cloud provider. |
| `cloud.skills.enabled` | 布尔 | — |

#### `code_mode`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `code_mode.heartbeat_interval_s` | 整数 ≥ 0 | gRPC 流空闲心跳间隔，单位秒，默认 0 表示关闭。 |

#### `computer_use`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `computer_use.default_app_access` | `"allow"` / `"deny"` | — |
| `computer_use.macos` | 表 | — |
| `computer_use.macos.bundle_ids` | 动态表 | — |
| `computer_use.macos.bundle_ids.<键>` | `"allow"` / `"deny"` | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `computer_use.windows` | 表 | — |
| `computer_use.windows.aumids` | 动态表 | — |
| `computer_use.windows.aumids.<键>` | `"allow"` / `"deny"` | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `computer_use.windows.exes` | 数组（表） | — |
| `computer_use.windows.exes[].access` | `"allow"` / `"deny"` | — |
| `computer_use.windows.exes[].binary_name` | 字符串 | — |
| `computer_use.windows.exes[].product_name` | 字符串 | — |
| `computer_use.windows.exes[].publisher_name` | 字符串 | — |

#### `experimental_thread_store`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `experimental_thread_store.type` | `"local"` | — |

#### `features`

包含带子表的开关和仅在配置定义中保留的旧名。不要把同一项同时写成布尔值和表。

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `features.apps_mcp_path_override` | 布尔 或 表 | — |
| `features.apps_mcp_path_override.enabled` | 布尔 | — |
| `features.apps_mcp_path_override.path` | 字符串 | — |
| `features.async_compaction` | 布尔 或 表 | Background compaction settings. A threshold alone does not enable the feature. |
| `features.async_compaction.enabled` | 布尔 | — |
| `features.async_compaction.model_async_compact_threshold_percent` | 整数 ≥ 1 ≤ 100 | Percentage of the model's full context window that starts background compaction. Defaults to 65; valid values are 1–100, including when disabled. |
| `features.code_mode` | 布尔 或 表 | — |
| `features.code_mode.default_exec_yield_time_ms` | 整数 ≥ 0 | Default yield timeout for code-mode exec calls, in milliseconds. |
| `features.code_mode.direct_only_tool_namespaces` | 数组（字符串） | Exact tool namespaces to expose only as direct model tools. These tools bypass deferral, remain top-level in code-mode-only sessions, and are omitted from the nested code-mode tool surface. |
| `features.code_mode.enabled` | 布尔 | — |
| `features.code_mode.excluded_tool_namespaces` | 数组（字符串） | Exact tool namespaces to omit from the code-mode nested tool surface. |
| `features.code_mode.experimental_show_cell_overhead` | 布尔 | Show handler duration, code-mode host duration, and harness overhead in each code-mode cell response. Experimental: this option and the response format may change or be removed. |
| `features.code_mode.tool_input_schema_max_bytes` | 整数 ≥ 1 | 工具输入 schema 字节预算。 |
| `features.code_mode_host` | 布尔 或 表 | — |
| `features.code_mode_host.disable_in_process_fallback` | 布尔 | Keep code mode fail-closed when the standalone host is unavailable. |
| `features.code_mode_host.enabled` | 布尔 | — |
| `features.codex_hooks` | 布尔 | — |
| `features.collab` | 布尔 | — |
| `features.connectors` | 布尔 | — |
| `features.context_management` | 布尔 或 表 | — |
| `features.context_management.experimental_mode` | 布尔 | Enables experimental context management. |
| `features.current_time_reminder` | 布尔 或 表 | — |
| `features.current_time_reminder.clock_source` | `"system"` / `"external"` | — |
| `features.current_time_reminder.delivery_mode` | `"any_inference"` 或 `"after_user_or_tool_output"` | Allow a reminder before any inference request once the interval is due. |
| `features.current_time_reminder.enabled` | 布尔 | — |
| `features.current_time_reminder.reminder_interval_seconds` | 整数 ≥ 0 | — |
| `features.current_time_reminder.sleep_tool` | 布尔 | Expose the input-interruptible `clock.sleep` tool. |
| `features.enable_experimental_windows_sandbox` | 布尔 | — |
| `features.experimental_use_unified_exec_tool` | 布尔 | — |
| `features.guardianv2` | 布尔 或 表 | User-configurable prompt, approval, and context settings for Guardian v2. |
| `features.guardianv2.async_classifier_conversation_token_limit` | 整数 ≥ 1 | Soft reset limit for retained async history. |
| `features.guardianv2.async_classifier_mode` | `"snapshot"` / `"conversation"` | Deprecated and ignored; asynchronous classification always uses conversations. |
| `features.guardianv2.async_elastic_budgeting` | 布尔 | Asynchronous scoring follows synchronous budgeting by default. Set false to use fixed limits. |
| `features.guardianv2.async_elastic_sections` | 动态表 | Deprecated and ignored. Use `sync_elastic_sections` with an explicit `sync_elastic_budgeting` setting. |
| `features.guardianv2.async_elastic_sections.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `features.guardianv2.async_elastic_sections.<键>.max_section_entry_tokens` | 整数 ≥ 0 | — |
| `features.guardianv2.async_elastic_sections.<键>.max_total_section_tokens` | 整数 ≥ 0 | Upper bound for the section's allocation. Omit to use the global request budget as the upper bound. |
| `features.guardianv2.async_elastic_sections.<键>.min_total_section_tokens` | 整数 ≥ 0 | — |
| `features.guardianv2.async_elastic_sections.<键>.nested_tool_names` | 数组（字符串） | Exact Code Mode tool names for the transcript_selected_exec_results section. |
| `features.guardianv2.classifier_instructions` | 字符串 | — |
| `features.guardianv2.enabled` | 布尔 | — |
| `features.guardianv2.free_guardian` | 布尔 | Legacy setting retained for config compatibility; the backend now controls Guardian billing. |
| `features.guardianv2.max_action_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.max_classifier_instruction_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.max_parent_compaction_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.max_tool_call_lag` | 整数 ≥ 0 | — |
| `features.guardianv2.persist_scores` | 布尔 | Persist reviewed actions and risk scores to rollout files for debugging. |
| `features.guardianv2.reasoning_effort` | 字符串（最短 1） | A non-empty reasoning effort value advertised by the model. |
| `features.guardianv2.reuse_parent_compaction` | 布尔 | — |
| `features.guardianv2.review_scope` | 表 | Optional tool-call categories available to the Guardian v2 classifier. |
| `features.guardianv2.review_scope.computer_use_only` | 布尔 | Restrict asynchronous classification and fast approvals to browser and computer-use tools. |
| `features.guardianv2.review_scope.sandboxed_exec_commands` | 布尔 | Include sandboxed shell command calls in Guardian v2 classification. |
| `features.guardianv2.review_threshold` | 数值 ≥ 0 ≤ 1 | — |
| `features.guardianv2.sync_elastic_budgeting` | 布尔 | Synchronous Guardian requests use the built-in elastic budget by default. Set false for fixed budgeting or true to use `sync_elastic_sections`. |
| `features.guardianv2.sync_elastic_sections` | 动态表 | Section limits shared by synchronous review and asynchronous scoring. |
| `features.guardianv2.sync_elastic_sections.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `features.guardianv2.sync_elastic_sections.<键>.max_section_entry_tokens` | 整数 ≥ 0 | — |
| `features.guardianv2.sync_elastic_sections.<键>.max_total_section_tokens` | 整数 ≥ 0 | Upper bound for the section's allocation. Omit to use the global request budget as the upper bound. |
| `features.guardianv2.sync_elastic_sections.<键>.min_total_section_tokens` | 整数 ≥ 0 | — |
| `features.guardianv2.sync_elastic_sections.<键>.nested_tool_names` | 数组（字符串） | Exact Code Mode tool names for the transcript_selected_exec_results section. |
| `features.guardianv2.thread_context` | 布尔 | Deprecated and ignored; thread-owned Guardian context is always enabled. |
| `features.guardianv2.transcript` | 表 | Bounds and optional sources for the Guardian v2 conversation transcript. |
| `features.guardianv2.transcript.include_images` | 布尔 | Include recent screenshots from messages and configured tool outputs. |
| `features.guardianv2.transcript.max_message_entry_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.transcript.max_message_transcript_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.transcript.max_recent_non_user_entries` | 整数 ≥ 1 | — |
| `features.guardianv2.transcript.max_tool_entry_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.transcript.max_tool_transcript_tokens` | 整数 ≥ 100 ≤ 100000 | — |
| `features.guardianv2.transcript.sources` | 数组（`"tool_calls"` / `"tool_outputs"` / `"reasoning"`） | — |
| `features.guardianv2.transcript_mode` | `"line"` 或 `"json"` | Transcript encoding for synchronous Guardian review and asynchronous scoring. Defaults to line. |
| `features.guardianv3` | 布尔 或 表 | User-configurable settings for Guardian V3. |
| `features.guardianv3.enabled` | 布尔 | — |
| `features.guardianv3.housekeeper` | 表 | — |
| `features.guardianv3.housekeeper.batch_limit` | 表 | Size limit for one routing batch. Defaults to 100,000 estimated tokens. |
| `features.guardianv3.housekeeper.batch_limit.limit` | 整数 ≥ 1 | — |
| `features.guardianv3.housekeeper.batch_limit.mode` | `"tokens"` 或 `"messages"` | — |
| `features.guardianv3.housekeeper.batch_timeout_ms` | 整数 ≥ 1 | Time budget for routing one batch, in milliseconds. Defaults to 90,000. |
| `features.guardianv3.housekeeper.routing_instructions` | 字符串 | Guidance for grouping originals into channels and describing their topics. Ignored in project config. |
| `features.guardianv3.max_instruction_tokens` | 整数 ≥ 0 | Maximum estimated tokens per custom routing or retrieval prompt. Unset means uncapped. Ignored in project config. |
| `features.guardianv3.message_board_in_memory` | 布尔 | Defaults to true for shadow boards and false for live boards. False disables shadow reviews. |
| `features.guardianv3.reviewer` | 表 | — |
| `features.guardianv3.reviewer.retrieval_instructions` | 字符串 | Guidance for searching the Guardian board and managing channel subscriptions. Ignored in project config. |
| `features.guardianv3.shadow_board_limit_mib` | 整数 ≥ 1 | Maximum evidence per root shadow board in MiB. Defaults to 32. Ignored in project config. |
| `features.guardianv3.shadow_enabled` | 布尔 | Run shadow reviews alongside Guardian V2 without changing approval decisions. Ignored in project config. |
| `features.guardianv3.shadow_variant_split` | 表 | Percentages of eligible shadow roots. Must total 100. Defaults to all dedicated turns. Ignored in project config. Does not enable shadow reviews. |
| `features.guardianv3.shadow_variant_split.dedicated_turn` | 整数 ≥ 0 ≤ 100 | — |
| `features.guardianv3.shadow_variant_split.persistent` | 整数 ≥ 0 ≤ 100 | — |
| `features.imagegenext` | 布尔 | — |
| `features.memory_tool` | 布尔 | — |
| `features.multi_agent_v2` | 布尔 或 表 | — |
| `features.multi_agent_v2.default_wait_timeout_ms` | 整数 ≥ 0 ≤ 3.6e+06 | — |
| `features.multi_agent_v2.disable_direct_message` | 布尔 | Disable direct messages. V2 still delivers child results automatically. V3 workers need `post` to report results. |
| `features.multi_agent_v2.disable_native_tools` | 布尔 | Hide native multi-agent tools while retaining the V2 runtime for host-provided tools. |
| `features.multi_agent_v2.enabled` | 布尔 | V2 调度开关。 |
| `features.multi_agent_v2.expose_spawn_agent_environment_ids` | 布尔 | Adds an optional `environment_ids` argument to `spawn_agent` so the parent can choose which of its execution environments the child inherits. Defaults to false. |
| `features.multi_agent_v2.expose_spawn_agent_model_overrides` | 布尔 | Exposes `model` and `reasoning_effort` on the multi-agent v2 spawn tool and adds corresponding guidance to root and subagent usage hints. |
| `features.multi_agent_v2.expose_spawn_agent_service_tier` | 布尔 | Allow V1 and V2 `spawn_agent` to select a `service_tier` for one child. Defaults to false. |
| `features.multi_agent_v2.hide_spawn_agent_metadata` | 布尔 | — |
| `features.multi_agent_v2.interrupt_at_item_boundary` | 布尔 | Let a subagent finish its current output item while cancelling tools immediately. |
| `features.multi_agent_v2.max_concurrent_threads_per_session` | 整数 ≥ 1 | — |
| `features.multi_agent_v2.max_wait_timeout_ms` | 整数 ≥ 0 ≤ 3.6e+06 | — |
| `features.multi_agent_v2.message_board_in_memory` | 布尔 | Keep the message board in memory for a training session, including ephemeral sessions. |
| `features.multi_agent_v2.message_board_remote` | 表 | Use a session-scoped remote board instead of local storage. |
| `features.multi_agent_v2.message_board_remote.bearer_token` | 字符串 | Board credential supplied directly by a runtime config override. |
| `features.multi_agent_v2.message_board_remote.bearer_token_env_var` | 字符串 | Read the credential from this environment variable instead of bearer_token. |
| `features.multi_agent_v2.message_board_remote.url` | 字符串 | — |
| `features.multi_agent_v2.min_wait_timeout_ms` | 整数 ≥ 0 ≤ 3.6e+06 | — |
| `features.multi_agent_v2.multi_agent_mode_hint_text` | 字符串 | — |
| `features.multi_agent_v2.non_code_mode_only` | 布尔 | — |
| `features.multi_agent_v2.preserve_fork_prefix` | 布尔 | Preserve the parent's model-visible history on full forks and append child instructions. Defaults to true. Legacy compaction without a reusable context baseline still rebuilds. |
| `features.multi_agent_v2.root_agent_usage_hint_text` | 字符串 | — |
| `features.multi_agent_v2.subagent_developer_instructions` | 字符串 | Overrides inherited developer instructions for subagents without role-specific instructions. |
| `features.multi_agent_v2.subagent_usage_hint_text` | 字符串 | — |
| `features.multi_agent_v2.tool_namespace` | 字符串（最短 1） | — |
| `features.multi_agent_v2.usage_hint_enabled` | 布尔 | Deprecated compatibility field. Its value is ignored. |
| `features.multi_agent_v2.usage_hint_text` | 字符串 | — |
| `features.multi_agent_v2.wait_agent_enabled` | 布尔 | Expose the multi-agent v2 `wait_agent` tool. |
| `features.network_proxy` | 布尔 或 表 | — |
| `features.network_proxy.allow_local_binding` | 布尔 | 本地监听与 loopback/私网目的地控制。 |
| `features.network_proxy.allow_upstream_proxy` | 布尔 | — |
| `features.network_proxy.credential_broker` | 布尔 | — |
| `features.network_proxy.credentials` | 动态表 | — |
| `features.network_proxy.credentials.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `features.network_proxy.credentials.<键>.auth` | 数组（`"bearer"` / `"token"` / `"basic"` / `"header"`），默认 `[]` | — |
| `features.network_proxy.credentials.<键>.env` | 数组（字符串），默认 `[]` | — |
| `features.network_proxy.credentials.<键>.header` | 字符串 | — |
| `features.network_proxy.credentials.<键>.patterns` | 数组（字符串），默认 `[]` | — |
| `features.network_proxy.credentials.<键>.prefix` | 字符串 | — |
| `features.network_proxy.credentials.<键>.url_prefix_from_env` | 字符串 | Environment variable containing an additional URL prefix or hostname. |
| `features.network_proxy.credentials.<键>.url_prefixes` | 数组（字符串），默认 `[]` | URL prefixes authorized for injection. Bare loopback hosts imply HTTP; other bare hosts imply HTTPS. |
| `features.network_proxy.dangerously_allow_all_unix_sockets` | 布尔 | — |
| `features.network_proxy.dangerously_allow_non_loopback_proxy` | 布尔 | — |
| `features.network_proxy.domains` | 动态表 | — |
| `features.network_proxy.domains.<键>` | `"allow"` / `"deny"` | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `features.network_proxy.enable_socks5` | 布尔 | — |
| `features.network_proxy.enable_socks5_udp` | 布尔 | — |
| `features.network_proxy.enabled` | 布尔 | — |
| `features.network_proxy.mode` | `"limited"` / `"full"` | — |
| `features.network_proxy.proxy_url` | 字符串 | — |
| `features.network_proxy.socks_url` | 字符串 | — |
| `features.network_proxy.transparent_tcp` | 布尔 | Route outbound TCP from managed Linux sandbox commands through the managed SOCKS5 proxy. |
| `features.network_proxy.unix_sockets` | 动态表 | — |
| `features.network_proxy.unix_sockets.<键>` | `"allow"` / `"deny"` | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `features.non_prefixed_mcp_tool_names` | 布尔 或 表 | — |
| `features.non_prefixed_mcp_tool_names.enabled` | 布尔 | — |
| `features.non_prefixed_mcp_tool_names.server_names` | 数组（字符串） | MCP servers whose tools should omit the legacy `mcp__` namespace prefix. |
| `features.request_permissions` | 布尔 | — |
| `features.rollout_budget` | 布尔 或 表 | — |
| `features.rollout_budget.enabled` | 布尔 | — |
| `features.rollout_budget.enforce_limit` | 布尔 | Stop when the shared budget is exhausted. Defaults to true. |
| `features.rollout_budget.limit_budget` | 数值 | Positive, finite allowance in budget units. Set either limit_tokens or limit_budget. Spending exactly this amount is allowed. |
| `features.rollout_budget.limit_tokens` | 整数 ≥ 1 | Positive whole-token allowance. Set either limit_tokens or limit_budget. |
| `features.rollout_budget.prefill_token_weight` | 数值 ≥ 0 | — |
| `features.rollout_budget.reminder_at_context_start` | 布尔 | Restate the balance when a thread starts or its context is compacted. Defaults to true. Set false with an empty threshold list for no budget reminders. |
| `features.rollout_budget.reminder_at_remaining_tokens` | 数组（整数） | Remaining weighted-token values that trigger reminders when crossed. |
| `features.rollout_budget.sampling_token_weight` | 数值 ≥ 0 | — |
| `features.runtime_agent_instances` | 布尔 或 表 | — |
| `features.runtime_agent_instances.enabled` | 布尔 | — |
| `features.runtime_agent_instances.mode` | `"dual_header"` 或 `"assertion_only"` | Send the actor credential and a runtime assertion together during migration. |
| `features.send_message_to_user_async` | 布尔 或 表 | Controls which agents can send async user messages and how they call the tool. |
| `features.send_message_to_user_async.direct_only` | 布尔 | Keep async user messages top-level only (default). Set to false to follow the session's tool mode. |
| `features.send_message_to_user_async.root_agent` | 布尔 | Sets the root agent's feature flag, just like the plain boolean shorthand. The model catalog can still enable the tool for the root when this is false. |
| `features.send_message_to_user_async.subagents` | 布尔 | Allow spawned subagents to use the tool independently of `root_agent` and the model catalog. Defaults to false. |
| `features.sleep_tool` | 布尔 或 表 | — |
| `features.sleep_tool.enabled` | 布尔 | — |
| `features.sleep_tool.mode` | `"model_driven"` 或 `"always_on"` | Preserve the existing model and legacy clock configuration defaults. |
| `features.telepathy` | 布尔 | — |
| `features.token_budget` | 布尔 或 表 | — |
| `features.token_budget.auto_compact_fallback_buffer_tokens` | 整数 ≥ 1 | Additional tokens available after the compaction threshold for fallback note-taking. |
| `features.token_budget.auto_compact_fallback_prompt` | 字符串 | Developer message sampled before an automatic context-window rollover. |
| `features.token_budget.context_window_as_tool_output` | 布尔 | Render the context window and its hints as an agent.thread_hint tool output. |
| `features.token_budget.enabled` | 布尔 | — |
| `features.token_budget.guidance_message` | 字符串 | Guidance appended to the context-window metadata in a developer message. |
| `features.token_budget.reminder_message_template` | 字符串（最短 1） | Reminder template. `{n_remaining}` is replaced with the tokens remaining before auto-compaction. |
| `features.token_budget.reminder_threshold_tokens` | 整数 ≥ 1 | Number of tokens remaining before auto-compaction when the wrap-up reminder is emitted. |
| `features.token_budget.use_history_notes_extension` | 布尔 | Whether to expose the built-in history and notes extension. |
| `features.tool_registry` | 表 | — |
| `features.tool_registry.error_on_tool_collisions` | 布尔 | Fail the turn when multiple tools share the same effective name. |
| `features.tool_registry.turn_metadata_includes_tool_info` | 布尔 | Include authoritative tool information in per-turn request metadata. |
| `features.web_search` | 布尔 | — |

#### `feedback`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `feedback.enabled` | 布尔 | 是否启用。 |

#### `ghost_snapshot`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `ghost_snapshot.disable_warnings` | 布尔 | Legacy no-op setting retained for compatibility. |
| `ghost_snapshot.ignore_large_untracked_dirs` | 整数 | Legacy no-op setting retained for compatibility. |
| `ghost_snapshot.ignore_large_untracked_files` | 整数 | Legacy no-op setting retained for compatibility. |

#### `goals`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `goals.max_goal_token_budget` | 整数 ≥ 1 | Maximum token budget allowed for a goal and default budget for new goals. |

#### `history`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `history.max_bytes` | 整数 ≥ 0 | 字节上限。 |
| `history.persistence` | `"save-all"` 或 `"none"`，默认 `"save-all"` | 历史持久化策略。 |

#### `hooks`

事件按字段名区分大小写。各事件可用的动作各有约束，`type`、必填字段和失败行为要配套阅读。`state` 保存状态，不能当事件触发。

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `hooks.Interrupt` | 数组（表），默认 `[]` | — |
| `hooks.Interrupt[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.Interrupt[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.Interrupt[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.Interrupt[].hooks[].command` | 字符串 | — |
| `hooks.Interrupt[].hooks[].commandWindows` | 字符串 | — |
| `hooks.Interrupt[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.Interrupt[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.Interrupt[].hooks[].statusMessage` | 字符串 | — |
| `hooks.Interrupt[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.Interrupt[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.Interrupt[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.Interrupt[].hooks[].server` | 字符串 | — |
| `hooks.Interrupt[].hooks[].tool` | 字符串 | — |
| `hooks.Interrupt[].matcher` | 字符串 | — |
| `hooks.PermissionRequest` | 数组（表），默认 `[]` | — |
| `hooks.PermissionRequest[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PermissionRequest[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PermissionRequest[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PermissionRequest[].hooks[].command` | 字符串 | — |
| `hooks.PermissionRequest[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PermissionRequest[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PermissionRequest[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PermissionRequest[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PermissionRequest[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PermissionRequest[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PermissionRequest[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PermissionRequest[].hooks[].server` | 字符串 | — |
| `hooks.PermissionRequest[].hooks[].tool` | 字符串 | — |
| `hooks.PermissionRequest[].matcher` | 字符串 | — |
| `hooks.PostCompact` | 数组（表），默认 `[]` | — |
| `hooks.PostCompact[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PostCompact[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PostCompact[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PostCompact[].hooks[].command` | 字符串 | — |
| `hooks.PostCompact[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PostCompact[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PostCompact[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PostCompact[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PostCompact[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PostCompact[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PostCompact[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PostCompact[].hooks[].server` | 字符串 | — |
| `hooks.PostCompact[].hooks[].tool` | 字符串 | — |
| `hooks.PostCompact[].matcher` | 字符串 | — |
| `hooks.PostModelRequest` | 数组（表），默认 `[]` | — |
| `hooks.PostModelRequest[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PostModelRequest[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PostModelRequest[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PostModelRequest[].hooks[].command` | 字符串 | — |
| `hooks.PostModelRequest[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PostModelRequest[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PostModelRequest[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PostModelRequest[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PostModelRequest[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PostModelRequest[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PostModelRequest[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PostModelRequest[].hooks[].server` | 字符串 | — |
| `hooks.PostModelRequest[].hooks[].tool` | 字符串 | — |
| `hooks.PostModelRequest[].matcher` | 字符串 | — |
| `hooks.PostToolUse` | 数组（表），默认 `[]` | — |
| `hooks.PostToolUse[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PostToolUse[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PostToolUse[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PostToolUse[].hooks[].command` | 字符串 | — |
| `hooks.PostToolUse[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PostToolUse[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PostToolUse[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PostToolUse[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PostToolUse[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PostToolUse[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PostToolUse[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PostToolUse[].hooks[].server` | 字符串 | — |
| `hooks.PostToolUse[].hooks[].tool` | 字符串 | — |
| `hooks.PostToolUse[].matcher` | 字符串 | — |
| `hooks.PreCompact` | 数组（表），默认 `[]` | — |
| `hooks.PreCompact[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PreCompact[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PreCompact[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PreCompact[].hooks[].command` | 字符串 | — |
| `hooks.PreCompact[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PreCompact[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PreCompact[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PreCompact[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PreCompact[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PreCompact[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PreCompact[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PreCompact[].hooks[].server` | 字符串 | — |
| `hooks.PreCompact[].hooks[].tool` | 字符串 | — |
| `hooks.PreCompact[].matcher` | 字符串 | — |
| `hooks.PreModelRequest` | 数组（表），默认 `[]` | — |
| `hooks.PreModelRequest[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PreModelRequest[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PreModelRequest[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PreModelRequest[].hooks[].command` | 字符串 | — |
| `hooks.PreModelRequest[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PreModelRequest[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PreModelRequest[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PreModelRequest[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PreModelRequest[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PreModelRequest[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PreModelRequest[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PreModelRequest[].hooks[].server` | 字符串 | — |
| `hooks.PreModelRequest[].hooks[].tool` | 字符串 | — |
| `hooks.PreModelRequest[].matcher` | 字符串 | — |
| `hooks.PreToolUse` | 数组（表），默认 `[]` | — |
| `hooks.PreToolUse[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.PreToolUse[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.PreToolUse[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.PreToolUse[].hooks[].command` | 字符串 | — |
| `hooks.PreToolUse[].hooks[].commandWindows` | 字符串 | — |
| `hooks.PreToolUse[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.PreToolUse[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.PreToolUse[].hooks[].statusMessage` | 字符串 | — |
| `hooks.PreToolUse[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.PreToolUse[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.PreToolUse[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.PreToolUse[].hooks[].server` | 字符串 | — |
| `hooks.PreToolUse[].hooks[].tool` | 字符串 | — |
| `hooks.PreToolUse[].matcher` | 字符串 | — |
| `hooks.SessionEnd` | 数组（表），默认 `[]` | — |
| `hooks.SessionEnd[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.SessionEnd[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.SessionEnd[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.SessionEnd[].hooks[].command` | 字符串 | — |
| `hooks.SessionEnd[].hooks[].commandWindows` | 字符串 | — |
| `hooks.SessionEnd[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.SessionEnd[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.SessionEnd[].hooks[].statusMessage` | 字符串 | — |
| `hooks.SessionEnd[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.SessionEnd[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.SessionEnd[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.SessionEnd[].hooks[].server` | 字符串 | — |
| `hooks.SessionEnd[].hooks[].tool` | 字符串 | — |
| `hooks.SessionEnd[].matcher` | 字符串 | — |
| `hooks.SessionStart` | 数组（表），默认 `[]` | — |
| `hooks.SessionStart[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.SessionStart[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.SessionStart[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.SessionStart[].hooks[].command` | 字符串 | — |
| `hooks.SessionStart[].hooks[].commandWindows` | 字符串 | — |
| `hooks.SessionStart[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.SessionStart[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.SessionStart[].hooks[].statusMessage` | 字符串 | — |
| `hooks.SessionStart[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.SessionStart[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.SessionStart[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.SessionStart[].hooks[].server` | 字符串 | — |
| `hooks.SessionStart[].hooks[].tool` | 字符串 | — |
| `hooks.SessionStart[].matcher` | 字符串 | — |
| `hooks.Stop` | 数组（表），默认 `[]` | — |
| `hooks.Stop[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.Stop[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.Stop[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.Stop[].hooks[].command` | 字符串 | — |
| `hooks.Stop[].hooks[].commandWindows` | 字符串 | — |
| `hooks.Stop[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.Stop[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.Stop[].hooks[].statusMessage` | 字符串 | — |
| `hooks.Stop[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.Stop[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.Stop[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.Stop[].hooks[].server` | 字符串 | — |
| `hooks.Stop[].hooks[].tool` | 字符串 | — |
| `hooks.Stop[].matcher` | 字符串 | — |
| `hooks.SubagentStart` | 数组（表），默认 `[]` | — |
| `hooks.SubagentStart[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.SubagentStart[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.SubagentStart[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.SubagentStart[].hooks[].command` | 字符串 | — |
| `hooks.SubagentStart[].hooks[].commandWindows` | 字符串 | — |
| `hooks.SubagentStart[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.SubagentStart[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.SubagentStart[].hooks[].statusMessage` | 字符串 | — |
| `hooks.SubagentStart[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.SubagentStart[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.SubagentStart[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.SubagentStart[].hooks[].server` | 字符串 | — |
| `hooks.SubagentStart[].hooks[].tool` | 字符串 | — |
| `hooks.SubagentStart[].matcher` | 字符串 | — |
| `hooks.SubagentStop` | 数组（表），默认 `[]` | — |
| `hooks.SubagentStop[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.SubagentStop[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.SubagentStop[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.SubagentStop[].hooks[].command` | 字符串 | — |
| `hooks.SubagentStop[].hooks[].commandWindows` | 字符串 | — |
| `hooks.SubagentStop[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.SubagentStop[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.SubagentStop[].hooks[].statusMessage` | 字符串 | — |
| `hooks.SubagentStop[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.SubagentStop[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.SubagentStop[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.SubagentStop[].hooks[].server` | 字符串 | — |
| `hooks.SubagentStop[].hooks[].tool` | 字符串 | — |
| `hooks.SubagentStop[].matcher` | 字符串 | — |
| `hooks.UserPromptSubmit` | 数组（表），默认 `[]` | — |
| `hooks.UserPromptSubmit[].hooks` | 数组（表），默认 `[]` | — |
| `hooks.UserPromptSubmit[].hooks[].additionalContextLimit` | 整数 ≥ 0 或 整数 ≥ 1 ≤ 10000 | Approximate token threshold for spilling this hook's `additionalContext` to disk. |
| `hooks.UserPromptSubmit[].hooks[].async` | 布尔，默认 `false` | — |
| `hooks.UserPromptSubmit[].hooks[].command` | 字符串 | — |
| `hooks.UserPromptSubmit[].hooks[].commandWindows` | 字符串 | — |
| `hooks.UserPromptSubmit[].hooks[].includeWorkspaceRoots` | 布尔 | Include `workspace_roots` in PreToolUse, PostToolUse, Stop and SubagentStop input. |
| `hooks.UserPromptSubmit[].hooks[].onFailure` | `"continue"` / `"block"` | Failure policy for synchronous hooks that support blocking. Defaults to continue; block applies the event's blocking behavior on failure. |
| `hooks.UserPromptSubmit[].hooks[].statusMessage` | 字符串 | — |
| `hooks.UserPromptSubmit[].hooks[].timeout` | 整数 ≥ 0 | — |
| `hooks.UserPromptSubmit[].hooks[].type` | `"command"` 或 `"mcp_tool"` 或 `"prompt"` 或 `"agent"` | — |
| `hooks.UserPromptSubmit[].hooks[].input` | 动态表，默认 `{}` | — |
| `hooks.UserPromptSubmit[].hooks[].server` | 字符串 | — |
| `hooks.UserPromptSubmit[].hooks[].tool` | 字符串 | — |
| `hooks.UserPromptSubmit[].matcher` | 字符串 | — |
| `hooks.state` | 动态表 | — |
| `hooks.state.<键>` | 表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `hooks.state.<键>.enabled` | 布尔 | — |
| `hooks.state.<键>.trusted_content_hash` | 字符串 | Approved plugin contents; kept separate for declaration-only clients. |
| `hooks.state.<键>.trusted_hash` | 字符串 | — |

#### `marketplaces`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `marketplaces.<键>` | 表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `marketplaces.<键>.auto_update` | 布尔，默认 `false` | Check for updates to installed Git plugins from this marketplace when plugins are listed. |
| `marketplaces.<键>.last_revision` | 字符串 | Git revision Codex last successfully activated for this marketplace. |
| `marketplaces.<键>.last_updated` | 字符串 | Last time Codex successfully added or refreshed this marketplace. |
| `marketplaces.<键>.ref` | 字符串 | Git ref to check out when `source_type` is `git`. |
| `marketplaces.<键>.source` | 字符串 | Source location used when the marketplace was added. |
| `marketplaces.<键>.source_type` | `"git"` / `"local"` | Source kind used to install this marketplace. |
| `marketplaces.<键>.sparse_paths` | 数组（字符串） | Sparse checkout paths used when `source_type` is `git`. |

#### `mcp_enterprise_managed_auth`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `mcp_enterprise_managed_auth.idp` | 表 | 此 schema 分支必填。 |
| `mcp_enterprise_managed_auth.idp.client_id` | 字符串 | 此 schema 分支必填。 |
| `mcp_enterprise_managed_auth.idp.client_secret` | 字符串 | Provisioned client secret for confidential IdP login and token exchange. Omitted for a public client. |
| `mcp_enterprise_managed_auth.idp.issuer` | 字符串 | 此 schema 分支必填。 |
| `mcp_enterprise_managed_auth.idp.token_endpoint_auth_method` | `"client_secret_basic"` / `"client_secret_post"` | Registered EMA client authentication method. Defaults to client_secret_basic when a secret is configured; requires a client secret. |

#### `mcp_servers`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `mcp_servers.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `mcp_servers.<键>.args` | 数组（字符串） | — |
| `mcp_servers.<键>.auth` | `"oauth"` 或 `"chatgpt"` 或 `"ema_auth"` | Use stored MCP OAuth credentials when available. Starting an OAuth login is a separate operation. |
| `mcp_servers.<键>.bearer_token_env_var` | 字符串 | — |
| `mcp_servers.<键>.command` | 字符串 | — |
| `mcp_servers.<键>.cwd` | 字符串 | — |
| `mcp_servers.<键>.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | — |
| `mcp_servers.<键>.disabled_tools` | 数组（字符串） | 从可用工具中排除指定名称。 |
| `mcp_servers.<键>.enabled` | 布尔 | — |
| `mcp_servers.<键>.enabled_tools` | 数组（字符串） | — |
| `mcp_servers.<键>.env` | 动态表 | — |
| `mcp_servers.<键>.env.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `mcp_servers.<键>.env_http_headers` | 动态表 | — |
| `mcp_servers.<键>.env_http_headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `mcp_servers.<键>.env_vars` | 数组（字符串 或 表） | — |
| `mcp_servers.<键>.env_vars[].name` | 字符串 | — |
| `mcp_servers.<键>.env_vars[].source` | 字符串 | — |
| `mcp_servers.<键>.environment_id` | 字符串 | — |
| `mcp_servers.<键>.http_headers` | 动态表 | — |
| `mcp_servers.<键>.http_headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `mcp_servers.<键>.http_headers_helper` | 字符串 | Local shell command that prints a JSON object of HTTP headers. If the same entry sets http_headers_helper_env_vars (even to []), use an unquoted absolute executable path instead (ending in .exe on Windows). |
| `mcp_servers.<键>.http_headers_helper_env_vars` | 数组（字符串） | 传给 HTTP 头辅助程序的环境变量名，按最小需要指定。 |
| `mcp_servers.<键>.name` | 字符串 | 名称。 |
| `mcp_servers.<键>.oauth` | 表 | Client settings for MCP OAuth login or enterprise token exchange. |
| `mcp_servers.<键>.oauth.authorization_server_issuer` | 字符串 | Expected resource authorization server issuer for EMA token exchange. |
| `mcp_servers.<键>.oauth.callback_port` | 整数 ≥ 0 | Fixed callback port that takes precedence over Codex's global OAuth callback port. |
| `mcp_servers.<键>.oauth.callback_url` | 字符串 | Registered callback URL associated with this OAuth client. |
| `mcp_servers.<键>.oauth.client_id` | 字符串 | Explicit OAuth client identifier to present during authorization and token exchange. |
| `mcp_servers.<键>.oauth.client_secret` | 字符串 | OAuth client secret used for token exchange with a pre-registered client. |
| `mcp_servers.<键>.oauth.token_endpoint_auth_method` | `"client_secret_basic"` / `"client_secret_post"` | Registered EMA client authentication method. Defaults to client_secret_basic when a secret is configured; requires a client secret. |
| `mcp_servers.<键>.oauth_resource` | 字符串 | — |
| `mcp_servers.<键>.omit_tools_from` | 数组（`"code_mode"` 或 `"deferred"` 或 `"direct"`） | — |
| `mcp_servers.<键>.required` | 布尔 | 连接失败时是否阻止启动，只给不可缺的服务设置。 |
| `mcp_servers.<键>.scopes` | 数组（字符串） | — |
| `mcp_servers.<键>.startup_readiness` | `"connection"` 或 `"catalog"` | 何时要求服务已准备好，与请求执行超时分开。 |
| `mcp_servers.<键>.startup_timeout_ms` | 整数 ≥ 0 | 旧写法，毫秒。换算后迁到 startup_timeout_sec。 |
| `mcp_servers.<键>.startup_timeout_sec` | 数值 | 启动等待时间，单位秒。不要与旧毫秒键同时设置。 |
| `mcp_servers.<键>.supports_parallel_tool_calls` | 布尔 | — |
| `mcp_servers.<键>.tool_input_schema_max_bytes` | 整数 ≥ 1 | 工具输入 schema 字节预算。 |
| `mcp_servers.<键>.tool_timeout_sec` | 数值 | 单次调用超时秒数。排查长任务还要区分服务启动与任务进度。 |
| `mcp_servers.<键>.tools` | 动态表 | — |
| `mcp_servers.<键>.tools.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `mcp_servers.<键>.tools.<键>.approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | 单工具审批方式。 |
| `mcp_servers.<键>.tools.<键>.output_token_limit` | 整数 ≥ 1 | 工具输出 token 预算。 |
| `mcp_servers.<键>.url` | 字符串 | — |

#### `memories`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `memories.consolidation_model` | 字符串 | 记忆合并模型。 |
| `memories.consolidation_service_tier` | 字符串 | Service tier for memory consolidation. Defaults to Standard (`"default"`). |
| `memories.dedicated_tools` | 布尔 | When `true`, expose dedicated memory tools through the extension tool surface. |
| `memories.disable_on_external_context` | 布尔 | When `true`, external context sources mark the thread `memory_mode` as `"polluted"`. |
| `memories.dual_write` | 布尔 | Generate both versions while v1 is selected; v2 runs alone after cutover. |
| `memories.extract_model` | 字符串 | 记忆提取模型。 |
| `memories.generate_memories` | 布尔 | 生成记忆。 |
| `memories.max_raw_memories_for_consolidation` | 整数 ≥ 1 ≤ 4096 | Maximum number of recent raw memories retained for global consolidation. |
| `memories.max_rollout_age_days` | 整数 | Maximum age of the threads used for memories. |
| `memories.max_rollouts_per_startup` | 整数 ≥ 1 ≤ 128 | Maximum number of rollout candidates processed per pass. |
| `memories.max_unused_days` | 整数 | Maximum number of days since a memory was last used before it becomes ineligible for phase 2 selection. |
| `memories.min_rate_limit_remaining_percent` | 整数 ≥ 0 ≤ 100 | Minimum remaining percentage required in Codex rate-limit windows before memory startup runs. |
| `memories.min_rollout_idle_hours` | 整数 | Minimum idle time between last thread activity and memory creation (hours). > 12h recommended. |
| `memories.use_memories` | 布尔 | 读取并使用记忆。 |
| `memories.version` | `"v1"` / `"v2"` | Selects the memory pipeline. Fresh profiles default to v2 when memories are enabled, unless dual-write is explicitly disabled; existing v1 profiles default to v1. |

#### `model_providers`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `model_providers.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `model_providers.<键>.auth` | 表 | Command-backed bearer-token configuration for this provider. |
| `model_providers.<键>.auth.args` | 数组（字符串），默认 `[]` | 参数数组。 |
| `model_providers.<键>.auth.command` | 字符串 | 此 schema 分支必填。 |
| `model_providers.<键>.auth.cwd` | 字符串 | 子进程工作目录。 |
| `model_providers.<键>.auth.refresh_interval_ms` | 整数 ≥ 0，默认 `300000` | Maximum age for the cached token before rerunning the command. Set to `0` to disable proactive refresh and only rerun after a 401 retry path. |
| `model_providers.<键>.auth.timeout_ms` | 整数 ≥ 1，默认 `5000` | Maximum time to wait for the token command to exit successfully. |
| `model_providers.<键>.aws` | 表 | AWS SigV4 auth configuration for this provider. |
| `model_providers.<键>.aws.auth_refresh` | 表 | Optional command used to reauthenticate after a refreshable AWS auth failure. |
| `model_providers.<键>.aws.auth_refresh.args` | 数组（字符串），默认 `[]` | 参数数组。 |
| `model_providers.<键>.aws.auth_refresh.command` | 字符串 | 此 schema 分支必填。 |
| `model_providers.<键>.aws.auth_refresh.timeout_ms` | 整数 ≥ 1，默认 `300000` | Maximum time to wait for the refresh command to complete. |
| `model_providers.<键>.aws.credential_export` | 表 | Optional command whose exported credentials replace the AWS SDK credential chain. |
| `model_providers.<键>.aws.credential_export.args` | 数组（字符串），默认 `[]` | 参数数组。 |
| `model_providers.<键>.aws.credential_export.command` | 字符串 | 此 schema 分支必填。 |
| `model_providers.<键>.aws.credential_export.timeout_ms` | 整数 ≥ 1，默认 `30000` | Maximum time to wait for the credential export command to complete. |
| `model_providers.<键>.aws.profile` | 字符串 | AWS profile name to use. When unset, the AWS SDK default chain decides. |
| `model_providers.<键>.aws.region` | 字符串 | 地区。 |
| `model_providers.<键>.base_url` | 字符串 | 请求基址。 |
| `model_providers.<键>.capabilities` | 表 | Optional API capability overrides for a custom Responses-compatible provider. Unspecified capabilities retain their existing provider defaults. |
| `model_providers.<键>.capabilities.cyber_access_programs` | 布尔 | Whether the provider accepts explicit `access_programs.cyber` selections. |
| `model_providers.<键>.capabilities.external_web_access` | 布尔 | Whether hosted web search may access the live web. |
| `model_providers.<键>.capabilities.remote_compaction` | `"unsupported"` 或 `"v2"` | 托管压缩协议能力，须按服务方真实实现填写。 |
| `model_providers.<键>.credential_file` | 字符串 | GCP 应用默认凭据文件的绝对路径，仅存于受信任的本机。 |
| `model_providers.<键>.env_http_headers` | 动态表 | 从环境变量获取 HTTP 头。 |
| `model_providers.<键>.env_http_headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `model_providers.<键>.env_key` | 字符串 | API key 环境变量名。 |
| `model_providers.<键>.env_key_instructions` | 字符串 | Optional instructions to help the user get a valid value for the variable and set it. |
| `model_providers.<键>.experimental_bearer_token` | 字符串 | Value to use with `Authorization: Bearer <token>` header. Use of this config is discouraged in favor of `env_key` for security reasons, but this may be necessary when using this programmatically. |
| `model_providers.<键>.gateway_oauth` | 表 | Gateway access token from OAuth or a credential export command. |
| `model_providers.<键>.gateway_oauth.authorization_url` | 字符串 | — |
| `model_providers.<键>.gateway_oauth.client_id` | 字符串 | — |
| `model_providers.<键>.gateway_oauth.credentials_store` | `"keyring"` 或 `"file"` | Where Codex stores this gateway's OAuth credentials. Defaults to the keyring-backed store. |
| `model_providers.<键>.gateway_oauth.delivery` | 表 | Omit to send the gateway token via the Authorization header |
| `model_providers.<键>.gateway_oauth.delivery.kind` | `"header"` 或 `"cookie"` | — |
| `model_providers.<键>.gateway_oauth.delivery.name` | 字符串 | — |
| `model_providers.<键>.gateway_oauth.delivery.scheme` | 字符串，默认 `"Bearer"` | — |
| `model_providers.<键>.gateway_oauth.device_authorization_url` | 字符串 | Optional device endpoint used when the terminal cannot open a browser for gateway sign-in. |
| `model_providers.<键>.gateway_oauth.openai_delivery` | 表 | 网关同时要求 OpenAI 身份时的投递设置。 |
| `model_providers.<键>.gateway_oauth.openai_delivery.kind` | `"header"` | — |
| `model_providers.<键>.gateway_oauth.openai_delivery.name` | 字符串 | — |
| `model_providers.<键>.gateway_oauth.redirect_port` | 整数 ≥ 0 | — |
| `model_providers.<键>.gateway_oauth.resource` | 字符串 | — |
| `model_providers.<键>.gateway_oauth.scopes` | 数组（字符串），默认 `[]` | — |
| `model_providers.<键>.gateway_oauth.token_url` | 字符串 | — |
| `model_providers.<键>.gateway_oauth.credential_export` | 表 | Command that prints a gateway access token. |
| `model_providers.<键>.gateway_oauth.credential_export.args` | 数组（字符串），默认 `[]` | Arguments passed to the credential export command. |
| `model_providers.<键>.gateway_oauth.credential_export.command` | 字符串 | Executable to invoke directly, without a shell. |
| `model_providers.<键>.gateway_oauth.credential_export.timeout_ms` | 整数 ≥ 1，默认 `30000` | Maximum time to wait for the credential export command to complete. |
| `model_providers.<键>.http_headers` | 动态表 | 固定 HTTP 头。 |
| `model_providers.<键>.http_headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `model_providers.<键>.location` | 字符串 | Vertex AI 地区。未显式指定时继续按环境和服务配置判断。 |
| `model_providers.<键>.model_catalog_url` | 字符串 | Codex 原生模型目录端点，须可信。与普通模型列表结构可能不同。 |
| `model_providers.<键>.name` | 字符串，默认 `""` | 名称。 |
| `model_providers.<键>.project_id` | 字符串 | Vertex AI 项目标识，在 GCP 配置中优先于环境变量。 |
| `model_providers.<键>.query_params` | 动态表 | Optional query parameters to append to the base URL. |
| `model_providers.<键>.query_params.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `model_providers.<键>.request_max_retries` | 整数 ≥ 0 | HTTP 请求重试上限。 |
| `model_providers.<键>.requires_openai_auth` | 布尔，默认 `false` | 声明是否要求 OpenAI 身份认证。 |
| `model_providers.<键>.stream_idle_timeout_ms` | 整数 ≥ 0 | 流空闲超时毫秒。 |
| `model_providers.<键>.stream_max_retries` | 整数 ≥ 0 | 流中断重试上限。 |
| `model_providers.<键>.supports_standalone_web_search` | 布尔，默认 `false` | Whether this provider supports the standalone web-search endpoint. |
| `model_providers.<键>.supports_websockets` | 布尔，默认 `false` | Whether this provider supports the Responses API WebSocket transport. |
| `model_providers.<键>.usage_url` | 字符串 | 完整用量端点，使用该 Provider 凭据。只填写已核验的可信地址。 |
| `model_providers.<键>.websocket_connect_timeout_ms` | 整数 ≥ 0 | Maximum time (in milliseconds) to wait for a websocket connection attempt before treating it as failed. |
| `model_providers.<键>.wire_api` | `"responses"`，默认 `"responses"` | Which wire protocol this provider expects. |

#### `notice`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `notice.external_config_migration_prompts` | 表 | Tracks scopes where external config migration prompts should be suppressed. |
| `notice.external_config_migration_prompts.home` | 布尔 | Tracks whether home-level external config migration prompts are hidden. |
| `notice.external_config_migration_prompts.home_last_prompted_at` | 整数 | Tracks the last time the home-level external config migration prompt was shown. |
| `notice.external_config_migration_prompts.project_last_prompted_at` | 动态表，默认 `{}` | Tracks the last time a project-level external config migration prompt was shown. |
| `notice.external_config_migration_prompts.project_last_prompted_at.<键>` | 整数 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `notice.external_config_migration_prompts.projects` | 动态表，默认 `{}` | Tracks which project paths have opted out of external config migration prompts. |
| `notice.external_config_migration_prompts.projects.<键>` | 布尔 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `notice.fast_default_opt_out` | 布尔 | Tracks whether the user opted out of Codex-managed fast defaults. |
| `notice.hide_full_access_warning` | 布尔 | Tracks whether the user has acknowledged the full access warning prompt. |
| `notice.hide_gov_cloud_guidance` | 布尔 | Tracks whether the user has acknowledged the AWS GovCloud guidance. |
| `notice.hide_gpt-5.1-codex-max_migration_prompt` | 布尔 | Tracks whether the user has seen the gpt-5.1-codex-max migration prompt |
| `notice.hide_gpt5_1_migration_prompt` | 布尔 | Tracks whether the user has seen the model migration prompt |
| `notice.hide_rate_limit_model_nudge` | 布尔 | Tracks whether the user opted out of the rate limit model switch reminder. |
| `notice.hide_world_writable_warning` | 布尔 | Tracks whether the user has acknowledged the Windows world-writable directories warning. |
| `notice.model_migrations` | 动态表，默认 `{}` | Tracks acknowledged model migrations as old->new model slug mappings. |
| `notice.model_migrations.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |

#### `orchestrator`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `orchestrator.mcp` | 表 | Optional enablement of a configured feature. |
| `orchestrator.mcp.enabled` | 布尔 | — |
| `orchestrator.skills` | 表 | Legacy no-op setting retained for compatibility. Use `cloud.skills` to configure cloud skills. |
| `orchestrator.skills.enabled` | 布尔 | — |

#### `otel`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `otel.environment` | 字符串 | Mark traces with environment (dev, staging, prod, test). Defaults to dev. |
| `otel.exporter` | `"none"` / `"statsig"` 或 `"gateway"` 或 表 | Optional log exporter |
| `otel.exporter.otlp-http` | 表 | — |
| `otel.exporter.otlp-http.endpoint` | 字符串 | — |
| `otel.exporter.otlp-http.headers` | 动态表，默认 `{}` | — |
| `otel.exporter.otlp-http.headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.exporter.otlp-http.protocol` | `"binary"` 或 `"json"` | Binary payload |
| `otel.exporter.otlp-http.tls` | 表 | — |
| `otel.exporter.otlp-http.tls.ca-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.exporter.otlp-http.tls.client-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.exporter.otlp-http.tls.client-private-key` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.exporter.otlp-grpc` | 表 | — |
| `otel.exporter.otlp-grpc.endpoint` | 字符串 | — |
| `otel.exporter.otlp-grpc.headers` | 动态表，默认 `{}` | — |
| `otel.exporter.otlp-grpc.headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.exporter.otlp-grpc.tls` | 表 | — |
| `otel.exporter.otlp-grpc.tls.ca-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.exporter.otlp-grpc.tls.client-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.exporter.otlp-grpc.tls.client-private-key` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.headers_helper` | 字符串 | Command that prints a JSON object of HTTP headers for explicit OTLP HTTP exporters. Runs from CODEX_HOME. Repository-local configuration cannot set OTel options. |
| `otel.headers_helper_refresh_interval_ms` | 整数 ≥ 1 | Interval between helper executions in milliseconds. Defaults to 29 minutes. |
| `otel.log_agent_responses` | 布尔 | Opt in to logging final main-agent and spawned-subagent responses to an OTLP log exporter. Defaults to false. Response text can be sensitive and is capped at 64 KiB. |
| `otel.log_guardian_assessments` | 布尔 | Opt in to logging completed Guardian assessments to an OTLP log exporter. Defaults to false. Rationales can be sensitive and are capped at 64 KiB. |
| `otel.log_sse_deltas` | 布尔 | Log successful SSE events whose kind ends in `.delta`. Defaults to true. Disabling this preserves errors, completion events, and metrics. |
| `otel.log_user_prompt` | 布尔 | Log user prompt in traces |
| `otel.metrics_exporter` | `"none"` / `"statsig"` 或 `"gateway"` 或 表 | Metrics exporter. Defaults to `statsig`, which follows `analytics.enabled`. Custom OTLP exporters are independent of `analytics.enabled`; `none` disables metrics export. |
| `otel.metrics_exporter.otlp-http` | 表 | — |
| `otel.metrics_exporter.otlp-http.endpoint` | 字符串 | — |
| `otel.metrics_exporter.otlp-http.headers` | 动态表，默认 `{}` | — |
| `otel.metrics_exporter.otlp-http.headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.metrics_exporter.otlp-http.protocol` | `"binary"` 或 `"json"` | Binary payload |
| `otel.metrics_exporter.otlp-http.tls` | 表 | — |
| `otel.metrics_exporter.otlp-http.tls.ca-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.metrics_exporter.otlp-http.tls.client-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.metrics_exporter.otlp-http.tls.client-private-key` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.metrics_exporter.otlp-grpc` | 表 | — |
| `otel.metrics_exporter.otlp-grpc.endpoint` | 字符串 | — |
| `otel.metrics_exporter.otlp-grpc.headers` | 动态表，默认 `{}` | — |
| `otel.metrics_exporter.otlp-grpc.headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.metrics_exporter.otlp-grpc.tls` | 表 | — |
| `otel.metrics_exporter.otlp-grpc.tls.ca-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.metrics_exporter.otlp-grpc.tls.client-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.metrics_exporter.otlp-grpc.tls.client-private-key` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.resource_attributes` | 动态表 | 显式 OTLP 导出的共享字符串属性。内置同名属性优先，不发给内置分析。 |
| `otel.resource_attributes.<键>` | 字符串 | 用实际名称或 ID 替换占位符。 |
| `otel.span_attributes` | 动态表 | Attributes to add to every exported trace span. |
| `otel.span_attributes.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.tool_result` | 表 | Byte limit for tool-result log output; independent of model-visible output. |
| `otel.tool_result.max_bytes` | 整数 ≥ 0，默认 `2048` | 字节上限。 |
| `otel.trace_exporter` | `"none"` / `"statsig"` 或 `"gateway"` 或 表 | Optional trace exporter |
| `otel.trace_exporter.otlp-http` | 表 | — |
| `otel.trace_exporter.otlp-http.endpoint` | 字符串 | — |
| `otel.trace_exporter.otlp-http.headers` | 动态表，默认 `{}` | — |
| `otel.trace_exporter.otlp-http.headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.trace_exporter.otlp-http.protocol` | `"binary"` 或 `"json"` | Binary payload |
| `otel.trace_exporter.otlp-http.tls` | 表 | — |
| `otel.trace_exporter.otlp-http.tls.ca-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.trace_exporter.otlp-http.tls.client-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.trace_exporter.otlp-http.tls.client-private-key` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.trace_exporter.otlp-grpc` | 表 | — |
| `otel.trace_exporter.otlp-grpc.endpoint` | 字符串 | — |
| `otel.trace_exporter.otlp-grpc.headers` | 动态表，默认 `{}` | — |
| `otel.trace_exporter.otlp-grpc.headers.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.trace_exporter.otlp-grpc.tls` | 表 | — |
| `otel.trace_exporter.otlp-grpc.tls.ca-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.trace_exporter.otlp-grpc.tls.client-certificate` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.trace_exporter.otlp-grpc.tls.client-private-key` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `otel.tracestate` | 动态表 | Semicolon-separated `key:value` fields to upsert into W3C tracestate members. |
| `otel.tracestate.<键>` | 动态表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `otel.tracestate.<键>.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |

#### `permissions`

`filesystem` 的动态路径和通配符依赖实际权限规则。`credentials` 需要可信层和相应实现，仓库本身不能获得额外凭据访问。

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `permissions.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `permissions.<键>.credentials` | 表 | In `requirements.toml`, `[permissions.credentials]` sets shared credential policy and `[permissions.<profile>.credentials]` sets policy for a named profile. |
| `permissions.<键>.credentials.files` | 数组（表） | File rules applied when file masking is enabled. |
| `permissions.<键>.credentials.files[].extract` | 字符串 | Mask capture group 1 of this regular expression, or the whole file if omitted. |
| `permissions.<键>.credentials.files[].path` | 字符串 | Absolute literal path to the credential file. |
| `permissions.<键>.credentials.files[].url_prefixes` | 数组（字符串） | HTTPS destinations where the broker can restore the credential. |
| `permissions.<键>.credentials.mask_files` | 布尔 | Mask credential files for standalone Linux sandbox commands. Managed settings take precedence. Defaults to false. |
| `permissions.<键>.description` | 字符串 | — |
| `permissions.<键>.extends` | 字符串 | — |
| `permissions.<键>.filesystem` | 表 | — |
| `permissions.<键>.filesystem.glob_scan_max_depth` | 整数 ≥ 1 | Optional maximum depth for expanding unreadable glob patterns on platforms that snapshot glob matches before sandbox startup. |
| `permissions.<键>.network` | 表 | — |
| `permissions.<键>.network.allow_local_binding` | 布尔 | Permits local servers and direct host-loopback connections and skips the proxy's additional private-network destination checks. |
| `permissions.<键>.network.allow_upstream_proxy` | 布尔 | — |
| `permissions.<键>.network.dangerously_allow_all_unix_sockets` | 布尔 | — |
| `permissions.<键>.network.dangerously_allow_non_loopback_proxy` | 布尔 | — |
| `permissions.<键>.network.domains` | 动态表 | — |
| `permissions.<键>.network.enable_socks5` | 布尔 | — |
| `permissions.<键>.network.enable_socks5_udp` | 布尔 | — |
| `permissions.<键>.network.enabled` | 布尔 | — |
| `permissions.<键>.network.mitm` | 表 | — |
| `permissions.<键>.network.mitm.actions` | 动态表 | — |
| `permissions.<键>.network.mitm.actions.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4` | 表 | AWS SigV4 action selected by an exact-host, method, and path MITM hook. |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.access_key_id` | 表 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.access_key_id.env_var` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.access_key_id.file` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.max_body_bytes` | 整数 ≥ 0，默认 `8388608` | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.placeholder_access_key_id` | 字符串 | Nonsecret access key ID installed in the guest AWS profile. |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.port` | 整数 ≥ 0，默认 `443` | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.region` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.secret_access_key` | 表 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.secret_access_key.env_var` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.secret_access_key.file` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.service` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.session_token` | 表 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.session_token.env_var` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.aws_sigv4.session_token.file` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution` | 表 | Exact opaque placeholders scoped by their enclosing host/method/path MITM hook. |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.max_body_bytes` | 整数 ≥ 0，默认 `8388608` | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.port` | 整数 ≥ 0，默认 `443` | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.replacements` | 数组（表） | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.replacements[].placeholder` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.replacements[].secret` | 表 | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.replacements[].secret.env_var` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.body_secret_substitution.replacements[].secret.file` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.inject_request_headers` | 数组（表），默认 `[]` | — |
| `permissions.<键>.network.mitm.actions.<键>.inject_request_headers[].name` | 字符串，默认 `""` | — |
| `permissions.<键>.network.mitm.actions.<键>.inject_request_headers[].placeholder` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.inject_request_headers[].prefix` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.inject_request_headers[].secret_env_var` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.inject_request_headers[].secret_file` | 字符串 | — |
| `permissions.<键>.network.mitm.actions.<键>.strip_request_headers` | 数组（字符串），默认 `[]` | — |
| `permissions.<键>.network.mitm.hooks` | 动态表 | — |
| `permissions.<键>.network.mitm.hooks.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `permissions.<键>.network.mitm.hooks.<键>.action` | 数组（字符串） | — |
| `permissions.<键>.network.mitm.hooks.<键>.body` | 未限定 | — |
| `permissions.<键>.network.mitm.hooks.<键>.headers` | 动态表，默认 `{}` | — |
| `permissions.<键>.network.mitm.hooks.<键>.headers.<键>` | 数组（字符串） | 用实际名称或 ID 替换占位符。 |
| `permissions.<键>.network.mitm.hooks.<键>.host` | 字符串 | — |
| `permissions.<键>.network.mitm.hooks.<键>.methods` | 数组（字符串） | — |
| `permissions.<键>.network.mitm.hooks.<键>.path_prefixes` | 数组（字符串） | — |
| `permissions.<键>.network.mitm.hooks.<键>.ports` | 数组（整数 ≥ 0），默认 `[]` | — |
| `permissions.<键>.network.mitm.hooks.<键>.query` | 动态表，默认 `{}` | — |
| `permissions.<键>.network.mitm.hooks.<键>.query.<键>` | 数组（字符串） | 用实际名称或 ID 替换占位符。 |
| `permissions.<键>.network.mitm.hooks.<键>.schemes` | 数组（字符串），默认 `[]` | — |
| `permissions.<键>.network.mitm.version` | 整数 ≥ 2 ≤ 2 | Set to 2 when using origin-scoped hooks or credential substitution. |
| `permissions.<键>.network.mode` | `"limited"` / `"full"` | — |
| `permissions.<键>.network.proxy_url` | 字符串 | — |
| `permissions.<键>.network.socks_url` | 字符串 | — |
| `permissions.<键>.network.transparent_tcp` | 布尔 | Route outbound TCP from managed Linux sandbox commands through the managed SOCKS5 proxy. |
| `permissions.<键>.network.unix_sockets` | 动态表 | — |
| `permissions.<键>.workspace_roots` | 动态表 | — |

#### `plugins`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `plugins._default` | 表 | Defaults for installed plugin activation. Omission preserves source enablement. Explicit plugin enablement settings override this default, but cannot enable an installation disabled by its source. |
| `plugins._default.enabled` | 布尔，默认 `true` | — |
| `plugins.<键>` | 表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `plugins.<键>.apps` | 动态表 | Connector-wide app settings keyed by connector ID. Ignored when this plugin is disabled by configuration. Explicit top-level app fields win. |
| `plugins.<键>.apps.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `plugins.<键>.apps.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | Reviewer for approval prompts from this app, overriding the thread default. |
| `plugins.<键>.apps.<键>.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for tools in this app unless a tool override exists. |
| `plugins.<键>.apps.<键>.default_tools_enabled` | 布尔 | Whether tools are enabled by default for this app. |
| `plugins.<键>.apps.<键>.destructive_enabled` | 布尔 | Whether tools with `destructive_hint = true` are allowed for this app. |
| `plugins.<键>.apps.<键>.enabled` | 布尔，默认 `true` | When `false`, Codex does not surface this app. |
| `plugins.<键>.apps.<键>.links` | 动态表 | Per-account approval settings keyed by link ID. |
| `plugins.<键>.apps.<键>.links.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `plugins.<键>.apps.<键>.links.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | Reviewer for approval prompts from this account, overriding the app default. |
| `plugins.<键>.apps.<键>.links.<键>.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for this account unless a tool override exists. |
| `plugins.<键>.apps.<键>.omit_tools_from` | 数组（`"code_mode"` 或 `"deferred"` 或 `"direct"`） | Model-facing surfaces from which this connector's tools must be omitted, in addition to any server-level omissions. |
| `plugins.<键>.apps.<键>.open_world_enabled` | 布尔 | Whether tools with `open_world_hint = true` are allowed for this app. |
| `plugins.<键>.apps.<键>.tools` | 动态表 | Per-tool settings for this app. |
| `plugins.<键>.apps.<键>.tools.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `plugins.<键>.apps.<键>.tools.<键>.approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for this tool. |
| `plugins.<键>.apps.<键>.tools.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | Reviewer for this tool's approval prompts, overriding link-level and app-level settings. |
| `plugins.<键>.apps.<键>.tools.<键>.enabled` | 布尔 | Whether this tool is enabled. `Some(true)` explicitly allows this tool. |
| `plugins.<键>.auto_provision` | 布尔 | Provisioning metadata. |
| `plugins.<键>.enabled` | 布尔 | Explicit activation override. Omission inherits the installed-plugin default. |
| `plugins.<键>.mcp_servers` | 动态表 | Per-MCP-server policy overlays for MCP servers contributed by this plugin. |
| `plugins.<键>.mcp_servers.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `plugins.<键>.mcp_servers.<键>.default_tools_approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | Approval mode for tools in this server unless a tool override exists. |
| `plugins.<键>.mcp_servers.<键>.disabled_tools` | 数组（字符串） | 工具黑名单。 |
| `plugins.<键>.mcp_servers.<键>.enabled` | 布尔 | 是否启用。 |
| `plugins.<键>.mcp_servers.<键>.enabled_tools` | 数组（字符串） | 工具白名单。 |
| `plugins.<键>.mcp_servers.<键>.tools` | 动态表 | Per-tool policy settings keyed by tool name. |
| `plugins.<键>.mcp_servers.<键>.tools.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `plugins.<键>.mcp_servers.<键>.tools.<键>.approval_mode` | `"auto"` / `"prompt"` / `"writes"` / `"approve"` | 单工具审批方式。 |
| `plugins.<键>.mcp_servers.<键>.tools.<键>.output_token_limit` | 整数 ≥ 1 | 工具输出 token 预算。 |
| `plugins.<键>.release_id` | 字符串 | Release identifier used to pin the remote plugin to a specific release. Omission leaves release selection unchanged. Core stores this metadata without selecting or fetching a release. |
| `plugins.<键>.remote_plugin_id` | 字符串 | Stable, unique identifier of a ChatGPT-hosted remote plugin. Availability to the requesting user is determined by Plugin Service at provisioning time. |

#### `profiles`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `profiles.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `profiles.<键>.analytics` | 表 | Analytics settings loaded from config.toml. Fields are optional so we can apply defaults. |
| `profiles.<键>.analytics.enabled` | 布尔 | 是否启用。 |
| `profiles.<键>.approval_policy` | `"on-request"` 或 表 或 `"never"` | The model decides when to ask the user for approval. |
| `profiles.<键>.approval_policy.granular` | 表 | — |
| `profiles.<键>.approval_policy.granular.mcp_elicitations` | 布尔 | 此 schema 分支必填。 |
| `profiles.<键>.approval_policy.granular.request_permissions` | 布尔，默认 `false` | Whether to allow prompts triggered by the `request_permissions` tool. |
| `profiles.<键>.approval_policy.granular.rules` | 布尔 | 此 schema 分支必填。 |
| `profiles.<键>.approval_policy.granular.sandbox_approval` | 布尔 | 此 schema 分支必填。 |
| `profiles.<键>.approval_policy.granular.skill_approval` | 布尔，默认 `false` | Whether to allow approval prompts triggered by skill script execution. |
| `profiles.<键>.approvals_reviewer` | `"user"` / `"auto_review"` / `"guardian_subagent"` | 审批审核者。 |
| `profiles.<键>.chatgpt_base_url` | 字符串 | — |
| `profiles.<键>.experimental_compact_prompt_file` | 字符串 | A path that is guaranteed to be absolute and normalized (though it is not guaranteed to be canonicalized or exist on the filesystem). |
| `profiles.<键>.experimental_use_unified_exec_tool` | 布尔 | — |
| `profiles.<键>.features` | 表 | Optional feature toggles scoped to this profile. |
| `profiles.<键>.include_apps_instructions` | 布尔 | — |
| `profiles.<键>.include_collaboration_mode_instructions` | 布尔 | — |
| `profiles.<键>.include_environment_context` | 布尔 | — |
| `profiles.<键>.include_environment_context_time` | 布尔 | — |
| `profiles.<键>.include_permissions_instructions` | 布尔 | — |
| `profiles.<键>.model` | 字符串 | — |
| `profiles.<键>.model_catalog_json` | 字符串 | Optional path to a JSON model catalog (applied on startup only). |
| `profiles.<键>.model_instructions_file` | 字符串 | Optional path to a file containing model instructions. |
| `profiles.<键>.model_provider` | 字符串 | The key in the `model_providers` map identifying the [`ModelProviderInfo`] to use. |
| `profiles.<键>.model_reasoning_effort` | 字符串（最短 1） | A non-empty reasoning effort value advertised by the model. |
| `profiles.<键>.model_reasoning_summary` | `"auto"` / `"concise"` / `"detailed"` 或 `"none"` | Option to disable reasoning summaries. |
| `profiles.<键>.model_verbosity` | `"low"` / `"medium"` / `"high"` | Controls output length/detail on GPT-5 models via the Responses API. Serialized with lowercase values to match the OpenAI API. |
| `profiles.<键>.oss_provider` | 字符串 | — |
| `profiles.<键>.personality` | `"none"` / `"friendly"` / `"pragmatic"` | Deprecated: `friendly` and `pragmatic` no longer select a style. |
| `profiles.<键>.plan_mode_reasoning_effort` | 字符串（最短 1） | A non-empty reasoning effort value advertised by the model. |
| `profiles.<键>.sandbox_mode` | `"read-only"` / `"workspace-write"` / `"danger-full-access"` | — |
| `profiles.<键>.service_tier` | 字符串 | Optional explicit service tier request id for new turns (for example `default`, `priority`, or `flex`; legacy `fast` also works). |
| `profiles.<键>.tools` | 表 | — |
| `profiles.<键>.tools.experimental_request_user_input` | 表 | — |
| `profiles.<键>.tools.experimental_request_user_input.enabled` | 布尔，默认 `true` | — |
| `profiles.<键>.tools.image_generation` | 表 | Storage settings for the native image generation tool. |
| `profiles.<键>.tools.image_generation.storage` | `"codex_home"` 或 `"workspace"`，默认 `"codex_home"` | Save on the app server under CODEX_HOME. |
| `profiles.<键>.tools.update_plan` | 表 | — |
| `profiles.<键>.tools.update_plan.enabled` | 布尔，默认 `false` | — |
| `profiles.<键>.tools.web_search` | 表 | — |
| `profiles.<键>.tools.web_search.allowed_domains` | 数组（字符串） | — |
| `profiles.<键>.tools.web_search.context_size` | `"low"` / `"medium"` / `"high"` | — |
| `profiles.<键>.tools.web_search.location` | 表 | — |
| `profiles.<键>.tools.web_search.location.city` | 字符串 | — |
| `profiles.<键>.tools.web_search.location.country` | 字符串 | — |
| `profiles.<键>.tools.web_search.location.region` | 字符串 | — |
| `profiles.<键>.tools.web_search.location.timezone` | 字符串 | — |
| `profiles.<键>.tui` | 表 | TUI settings scoped to this profile. |
| `profiles.<键>.tui.session_picker_view` | `"comfortable"` / `"dense"` | Preferred layout for resume/fork session picker results. |
| `profiles.<键>.web_search` | `"disabled"` / `"cached"` / `"indexed"` / `"live"` | — |
| `profiles.<键>.windows` | 表 | — |
| `profiles.<键>.windows.allow_mxc` | 布尔 | False blocks both explicit MXC configuration and automatic selection. |
| `profiles.<键>.windows.sandbox` | `"elevated"` / `"unelevated"` / `"mxc"` | — |

#### `projects`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `projects.<键>` | 表 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `projects.<键>.trust_level` | `"trusted"` / `"untrusted"` | Represents the trust level for a project directory. This determines the approval policy and sandbox mode applied. |

#### `realtime`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `realtime.transport` | `"webrtc"` / `"websocket"` | — |
| `realtime.type` | `"conversational"` / `"transcription"` | — |
| `realtime.version` | `"v1"` / `"v2"` / `"v3"` | — |

#### `responses`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `responses.process_mode` | `"streaming"` 或 `"after_complete_response"` | streaming 到一项就处理，after_complete_response 等整段完成再按顺序处理。 |

#### `responses_api_metadata`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `responses_api_metadata.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |

#### `rollout_trace`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `rollout_trace.max_bytes` | 整数 ≥ 0 | 清单、事件日志和压缩负载分片的总字节上限。默认 256 MiB。 |
| `rollout_trace.max_payload_bytes` | 整数 ≥ 0 | 每个新正文或分离值按未压缩字节计，默认 64 MiB。 |

#### `sandbox_workspace_write`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `sandbox_workspace_write.exclude_slash_tmp` | 布尔，默认 `false` | — |
| `sandbox_workspace_write.exclude_tmpdir_env_var` | 布尔，默认 `false` | — |
| `sandbox_workspace_write.network_access` | 布尔，默认 `false` | — |
| `sandbox_workspace_write.writable_roots` | 数组（字符串），默认 `[]` | — |

#### `shell_environment_policy`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `shell_environment_policy.exclude` | 数组（字符串） | 排除变量。 |
| `shell_environment_policy.experimental_use_profile` | 布尔 | — |
| `shell_environment_policy.filters` | 动态表 | Pattern actions used by the canonical table representation. |
| `shell_environment_policy.filters.<键>` | `"include"` / `"exclude"` | 用实际名称或 ID 替换占位符。 |
| `shell_environment_policy.ignore_default_excludes` | 布尔 | — |
| `shell_environment_policy.include_only` | 数组（字符串） | 变量白名单。 |
| `shell_environment_policy.inherit` | `"core"` 或 `"all"` 或 `"none"` | "Core" environment variables for the platform. On UNIX, this would include HOME, LOGNAME, PATH, SHELL, and USER, among others. |
| `shell_environment_policy.set` | 动态表 | — |
| `shell_environment_policy.set.<键>` | 字符串 | 动态键映射，用实际 ID、路径或名称替换占位符。 |

#### `skills`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `skills.bundled` | 表 | — |
| `skills.bundled.enabled` | 布尔，默认 `true` | — |
| `skills.catalog_layout` | `"legacy"` / `"descriptions"` / `"descriptions_and_names"` | 调整提供给模型的技能目录布局，和技能是否安装、授权无关。 |
| `skills.config` | 数组（表） | — |
| `skills.config[].enabled` | 布尔 | — |
| `skills.config[].name` | 字符串 | 名称。 |
| `skills.config[].path` | 字符串 | 路径。 |
| `skills.include_instructions` | 布尔 | Whether turns receive the automatic skills instructions block. |
| `skills.max_context_tokens` | 整数 ≥ 1 | Maximum tokens used by the available-skills catalog. Defaults to 2% of the model context window and is capped at 10,000 tokens when set. |

#### `tool_suggest`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `tool_suggest.disabled_tools` | 数组（表），默认 `[]` | — |
| `tool_suggest.disabled_tools[].id` | 字符串 | — |
| `tool_suggest.disabled_tools[].type` | `"connector"` / `"plugin"` | — |
| `tool_suggest.discoverables` | 数组（表），默认 `[]` | — |
| `tool_suggest.discoverables[].id` | 字符串 | — |
| `tool_suggest.discoverables[].type` | `"connector"` / `"plugin"` | — |

#### `tools`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `tools.experimental_request_user_input` | 表 | — |
| `tools.experimental_request_user_input.enabled` | 布尔，默认 `true` | — |
| `tools.image_generation` | 表 | Storage settings for the native image generation tool. |
| `tools.image_generation.storage` | `"codex_home"` 或 `"workspace"` | 生成结果成功写入时的目标位置。默认 codex_home，workspace 需执行端有写权限。 |
| `tools.update_plan` | 表 | — |
| `tools.update_plan.enabled` | 布尔，默认 `false` | — |
| `tools.web_search` | 表 | — |
| `tools.web_search.allowed_domains` | 数组（字符串） | — |
| `tools.web_search.context_size` | `"low"` / `"medium"` / `"high"` | — |
| `tools.web_search.location` | 表 | — |
| `tools.web_search.location.city` | 字符串 | — |
| `tools.web_search.location.country` | 字符串 | — |
| `tools.web_search.location.region` | 字符串 | — |
| `tools.web_search.location.timezone` | 字符串 | — |

#### `tui`

键位按使用场景分组，同名动作在聊天区、输入区和选择区的行为可能不同。`/keymap` 可检查本机实际按键。

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `tui.agents_overview_grouping` | `"project"` / `"status"` / `"model"`，默认 `"project"` | Last selected grouping in Agent Command Center. |
| `tui.alternate_screen` | `"auto"` 或 `"always"` 或 `"never"`，默认 `"auto"` | Controls whether the TUI uses the terminal's alternate screen buffer. |
| `tui.animations` | 布尔，默认 `true` | 终端动画。 |
| `tui.auto_recap` | 布尔，默认 `true` | 自动显示会话回顾。 |
| `tui.close_command_center_on_chat_switch` | 布尔 | 从任务中心切换后是否收起侧栏，默认 false。 |
| `tui.collapse_turn_details` | 布尔，默认 `true` | 折叠完成的活动。只影响显示，不节约上下文。 |
| `tui.copy_on_select` | `"auto"` 或 `"always"` 或 `"never"`，默认 `"auto"` | 终端相关的自动判断、总是复制或必须手动复制。新模板用字符串。 |
| `tui.copy_on_select_clear_selection` | 布尔，默认 `false` | 复制确认后是否清除只读区选中内容。 |
| `tui.default_cloud_environments` | 动态表，默认 `{}` | 按项目和本地身份索引的首选 Cloud 环境 ID，仅从用户配置读取。 |
| `tui.default_cloud_environments.<键>` | 动态表 | 用实际名称或 ID 替换占位符。 |
| `tui.default_cloud_environments.<键>.<键>` | 字符串 | 用实际名称或 ID 替换占位符。 |
| `tui.default_hosts` | 动态表，默认 `{}` | Preferred hosts for new conversations, indexed by project and local user identity. Read from the user configuration only; values are never endpoints or credentials. |
| `tui.default_hosts.<键>` | 动态表 | 用实际名称或 ID 替换占位符。 |
| `tui.default_hosts.<键>.<键>` | 字符串 | 用实际名称或 ID 替换占位符。 |
| `tui.disable_paste_burst` | 布尔 | When true, disables burst-paste detection for typed input entirely. |
| `tui.effects` | 表 | 终端效果。 |
| `tui.effects.effort` | 布尔，默认 `true` | Animate reasoning-effort changes in the composer and footer. |
| `tui.effects.progress` | 布尔，默认 `true` | Animate activity bullets and loading spinners. |
| `tui.effects.shimmer` | 布尔，默认 `true` | Shimmer status and loading text. |
| `tui.effects.starfield` | 布尔，默认 `true` | Animate the composer starfield. |
| `tui.effects.title` | 布尔，默认 `true` | Blink the terminal-title indicator when user action is required. |
| `tui.effects.welcome` | 布尔，默认 `true` | Animate the welcome artwork. |
| `tui.fullscreen_transcript` | 布尔，默认 `true` | 是否使用全屏会话记录界面，按终端适配。 |
| `tui.keymap` | 表 | 快捷键映射。 |
| `tui.keymap.agents` | 表 | Shortcuts specific to the shared agents overview. |
| `tui.keymap.agents.archive` | 字符串 或 数组（字符串） | Archive the selected task and its child agents after confirmation. |
| `tui.keymap.agents.delete` | 字符串 或 数组（字符串） | Permanently delete the selected task and its child agents after confirmation. |
| `tui.keymap.agents.fork` | 字符串 或 数组（字符串） | Fork the selected conversation and open the new session. |
| `tui.keymap.agents.hide` | 字符串 或 数组（字符串） | Hide the selected task until explicitly resumed or the TUI restarts. |
| `tui.keymap.agents.new_task` | 字符串 或 数组（字符串） | Open a new session in the selected checkout. |
| `tui.keymap.agents.new_worktree` | 字符串 或 数组（字符串） | Open a new session in a worktree from the project default branch. |
| `tui.keymap.agents.next_group` | 字符串 或 数组（字符串） | Select the first task in the next group. |
| `tui.keymap.agents.previous_group` | 字符串 或 数组（字符串） | Select the first task in the previous group. |
| `tui.keymap.agents.rename` | 字符串 或 数组（字符串） | Rename the selected task. |
| `tui.keymap.agents.resume` | 字符串 或 数组（字符串） | Open the session resume picker. |
| `tui.keymap.agents.search` | 字符串 或 数组（字符串） | Search the available agent tasks. |
| `tui.keymap.agents.stop` | 字符串 或 数组（字符串） | Stop the selected running task. |
| `tui.keymap.agents.toggle_grouping` | 字符串 或 数组（字符串） | Toggle grouping tasks by status or project. |
| `tui.keymap.agents.toggle_pin` | 字符串 或 数组（字符串） | Pin or unpin the selected task in the shared sidebar section. |
| `tui.keymap.approval` | 表 | Approval overlay keybindings. |
| `tui.keymap.approval.approve` | 字符串 或 数组（字符串） | Approve the primary option. |
| `tui.keymap.approval.approve_for_prefix` | 字符串 或 数组（字符串） | Approve with exec-policy prefix when that option exists. |
| `tui.keymap.approval.approve_for_session` | 字符串 或 数组（字符串） | Approve for session when that option exists. |
| `tui.keymap.approval.cancel` | 字符串 或 数组（字符串） | Cancel an elicitation request. |
| `tui.keymap.approval.decline` | 字符串 或 数组（字符串） | Decline and provide corrective guidance. |
| `tui.keymap.approval.deny` | 字符串 或 数组（字符串） | Deny without providing follow-up guidance. |
| `tui.keymap.approval.open_fullscreen` | 字符串 或 数组（字符串） | Open the full-screen approval details view. |
| `tui.keymap.approval.open_thread` | 字符串 或 数组（字符串） | Open the thread that requested approval when shown from another thread. |
| `tui.keymap.chat` | 表 | Chat context keybindings. |
| `tui.keymap.chat.decrease_reasoning_effort` | 字符串 或 数组（字符串） | Decrease the active reasoning effort. |
| `tui.keymap.chat.edit_queued_message` | 字符串 或 数组（字符串） | Move up through pending async questions, then edit the most recently queued message. |
| `tui.keymap.chat.increase_reasoning_effort` | 字符串 或 数组（字符串） | Increase the active reasoning effort. |
| `tui.keymap.chat.interrupt_turn` | 字符串 或 数组（字符串） | Interrupt the active turn. |
| `tui.keymap.chat.next_permission_mode` | 字符串 或 数组（字符串） | Switch to the next available permission mode. |
| `tui.keymap.chat.open_presets` | 字符串 或 数组（字符串） | Open saved prompts and slash commands. |
| `tui.keymap.chat.previous_permission_mode` | 字符串 或 数组（字符串） | Switch to the previous available permission mode. |
| `tui.keymap.chat.prompt_stack_back` | 字符串 或 数组（字符串） | Move back through pending async questions toward the composer. |
| `tui.keymap.chat.scroll_down` | 字符串 或 数组（字符串） | Scroll the fullscreen chat down by one row. |
| `tui.keymap.chat.scroll_up` | 字符串 或 数组（字符串） | Scroll the fullscreen chat up by one row. |
| `tui.keymap.chat.skip_question` | 字符串 或 数组（字符串） | Skip the focused question. |
| `tui.keymap.chat.toggle_voice` | 字符串 或 数组（字符串） | Start or stop a voice conversation. |
| `tui.keymap.chat.toggle_voice_mute` | 字符串 或 数组（字符串） | Toggle the microphone in an active voice conversation. |
| `tui.keymap.composer` | 表 | Composer context keybindings. These override corresponding `global` actions. |
| `tui.keymap.composer.history_search_next` | 字符串 或 数组（字符串） | Move to the next match in reverse history search. |
| `tui.keymap.composer.history_search_previous` | 字符串 或 数组（字符串） | Open reverse history search or move to the previous match. |
| `tui.keymap.composer.queue` | 字符串 或 数组（字符串） | Queue the current composer draft while a task is running. |
| `tui.keymap.composer.redo` | 字符串 或 数组（字符串） | Redo an undone composer edit. |
| `tui.keymap.composer.submit` | 字符串 或 数组（字符串） | Submit the current composer draft. |
| `tui.keymap.composer.toggle_shortcuts` | 字符串 或 数组（字符串） | Toggle the composer shortcut overlay. |
| `tui.keymap.composer.undo` | 字符串 或 数组（字符串） | Undo the last edit to the composer draft. |
| `tui.keymap.editor` | 表 | Editor context keybindings for text editing inside text areas. |
| `tui.keymap.editor.delete_backward` | 字符串 或 数组（字符串） | Delete one grapheme to the left. |
| `tui.keymap.editor.delete_backward_word` | 字符串 或 数组（字符串） | Delete the previous word. |
| `tui.keymap.editor.delete_forward` | 字符串 或 数组（字符串） | Delete one grapheme to the right. |
| `tui.keymap.editor.delete_forward_word` | 字符串 或 数组（字符串） | Delete the next word. |
| `tui.keymap.editor.insert_newline` | 字符串 或 数组（字符串） | Insert a newline in the editor. |
| `tui.keymap.editor.kill_line_end` | 字符串 或 数组（字符串） | Kill text from cursor to line end. |
| `tui.keymap.editor.kill_line_start` | 字符串 或 数组（字符串） | Kill text from cursor to line start. |
| `tui.keymap.editor.kill_whole_line` | 字符串 或 数组（字符串） | Kill the current line. |
| `tui.keymap.editor.move_down` | 字符串 或 数组（字符串） | Move cursor down one visual line. |
| `tui.keymap.editor.move_left` | 字符串 或 数组（字符串） | Move cursor left by one grapheme. |
| `tui.keymap.editor.move_line_end` | 字符串 或 数组（字符串） | Move cursor to end of line. |
| `tui.keymap.editor.move_line_start` | 字符串 或 数组（字符串） | Move cursor to beginning of line. |
| `tui.keymap.editor.move_right` | 字符串 或 数组（字符串） | Move cursor right by one grapheme. |
| `tui.keymap.editor.move_up` | 字符串 或 数组（字符串） | Move cursor up one visual line. |
| `tui.keymap.editor.move_word_left` | 字符串 或 数组（字符串） | Move cursor to beginning of previous word. |
| `tui.keymap.editor.move_word_right` | 字符串 或 数组（字符串） | Move cursor to end of next word. |
| `tui.keymap.editor.yank` | 字符串 或 数组（字符串） | Yank the kill buffer. |
| `tui.keymap.global` | 表 | Global keybindings. These are used when a context does not define an override. |
| `tui.keymap.global.change_host` | 字符串 或 数组（字符串） | Change where a new conversation runs. |
| `tui.keymap.global.choose_cloud_environment` | 字符串 或 数组（字符串） | Choose a saved environment for a new Cloud conversation. |
| `tui.keymap.global.clear_terminal` | 字符串 或 数组（字符串） | Clear the terminal UI. |
| `tui.keymap.global.close_sidebar_tab` | 字符串 或 数组（字符串） | Close the active sidebar tab. |
| `tui.keymap.global.copy` | 字符串 或 数组（字符串） | Copy the last agent response to the clipboard. |
| `tui.keymap.global.equalize_pane_widths` | 字符串 或 数组（字符串） | Equalize visible pane widths. |
| `tui.keymap.global.find_transcript` | 字符串 或 数组（字符串） | Find text in the full transcript. |
| `tui.keymap.global.focus_activity` | 字符串 或 数组（字符串） | Focus activity groups in the owned transcript to inspect their details. |
| `tui.keymap.global.focus_main_composer` | 字符串 或 数组（字符串） | Focus the main conversation composer. |
| `tui.keymap.global.focus_pane_left` | 字符串 或 数组（字符串） | Focus the parent conversation. |
| `tui.keymap.global.focus_pane_right` | 字符串 或 数组（字符串） | Focus the open side conversation. |
| `tui.keymap.global.focus_sidebar_content` | 字符串 或 数组（字符串） | Focus the side conversation, or hide it when already focused. |
| `tui.keymap.global.focus_sidebar_tabs` | 字符串 或 数组（字符串） | Open the sidebar tab chooser. |
| `tui.keymap.global.hide_all_sidebars` | 字符串 或 数组（字符串） | Hide Command Center and the sidebar with a key chord (default `leader o`). |
| `tui.keymap.global.hide_pane` | 字符串 或 数组（字符串） | Hide the focused sidebar pane. |
| `tui.keymap.global.leader` | 字符串 或 数组（字符串） | Prefix for persistent, context-aware shortcut menus. |
| `tui.keymap.global.maximize_pane_width` | 字符串 或 数组（字符串） | Maximize the focused pane width. |
| `tui.keymap.global.minimize_pane_width` | 字符串 或 数组（字符串） | Minimize the focused pane width. |
| `tui.keymap.global.move_divider_left` | 字符串 或 数组（字符串） | Move the divider left when the side pane has focus. |
| `tui.keymap.global.move_divider_right` | 字符串 或 数组（字符串） | Move the divider right when the side pane has focus. |
| `tui.keymap.global.open_agents` | 字符串 或 数组（字符串） | Open the shared agent-session overview. |
| `tui.keymap.global.open_external_editor` | 字符串 或 数组（字符串） | Open the external editor for the current draft. |
| `tui.keymap.global.open_transcript` | 字符串 或 数组（字符串） | Open the transcript overlay. |
| `tui.keymap.global.queue` | 字符串 或 数组（字符串） | Queue the current composer draft while a task is running. |
| `tui.keymap.global.resize_panes` | 字符串 或 数组（字符串） | Enter keyboard resize mode for visible dividers. |
| `tui.keymap.global.select_transcript` | 字符串 或 数组（字符串） | Enter keyboard selection mode for the transcript. |
| `tui.keymap.global.sidebar_down` | 字符串 或 数组（字符串） | Switch to the next sidebar tab. |
| `tui.keymap.global.sidebar_up` | 字符串 或 数组（字符串） | Switch to the previous sidebar tab. |
| `tui.keymap.global.submit` | 字符串 或 数组（字符串） | Submit the current composer draft. |
| `tui.keymap.global.toggle_fast_mode` | 字符串 或 数组（字符串） | Toggle Fast mode. |
| `tui.keymap.global.toggle_pane_zoom` | 字符串 或 数组（字符串） | Zoom or restore the focused pane. |
| `tui.keymap.global.toggle_raw_output` | 字符串 或 数组（字符串） | Toggle raw scrollback mode for copy-friendly transcript selection. |
| `tui.keymap.global.toggle_shortcuts` | 字符串 或 数组（字符串） | Toggle the composer shortcut overlay. |
| `tui.keymap.global.toggle_side_conversation` | 字符串 或 数组（字符串） | Switch between a side conversation and its parent without closing either. |
| `tui.keymap.global.toggle_vim_mode` | 字符串 或 数组（字符串） | Toggle Vim mode for the composer input. |
| `tui.keymap.list` | 表 | List selection context keybindings for popup-style selectable lists. |
| `tui.keymap.list.accept` | 字符串 或 数组（字符串） | Accept current selection. |
| `tui.keymap.list.cancel` | 字符串 或 数组（字符串） | Cancel and close selection view. |
| `tui.keymap.list.jump_bottom` | 字符串 或 数组（字符串） | Jump to the last list item. |
| `tui.keymap.list.jump_top` | 字符串 或 数组（字符串） | Jump to the first list item. |
| `tui.keymap.list.move_down` | 字符串 或 数组（字符串） | Move list selection down. |
| `tui.keymap.list.move_left` | 字符串 或 数组（字符串） | Move horizontally left in list pickers that support horizontal actions. |
| `tui.keymap.list.move_right` | 字符串 或 数组（字符串） | Move horizontally right in list pickers that support horizontal actions. |
| `tui.keymap.list.move_up` | 字符串 或 数组（字符串） | Move list selection up. |
| `tui.keymap.list.page_down` | 字符串 或 数组（字符串） | Move list selection down by one page. |
| `tui.keymap.list.page_up` | 字符串 或 数组（字符串） | Move list selection up by one page. |
| `tui.keymap.pager` | 表 | Pager context keybindings for transcript and static overlays. |
| `tui.keymap.pager.close` | 字符串 或 数组（字符串） | Close the pager overlay. |
| `tui.keymap.pager.close_transcript` | 字符串 或 数组（字符串） | Close the transcript overlay via its dedicated toggle key. |
| `tui.keymap.pager.find` | 字符串 或 数组（字符串） | Find text in a transcript pager. |
| `tui.keymap.pager.half_page_down` | 字符串 或 数组（字符串） | Scroll down by half a page. |
| `tui.keymap.pager.half_page_up` | 字符串 或 数组（字符串） | Scroll up by half a page. |
| `tui.keymap.pager.jump_bottom` | 字符串 或 数组（字符串） | Jump to the end. |
| `tui.keymap.pager.jump_top` | 字符串 或 数组（字符串） | Jump to the beginning. |
| `tui.keymap.pager.mark_markdown` | 字符串 或 数组（字符串） | Mark Markdown structure under the caret in transcript selection mode. |
| `tui.keymap.pager.page_down` | 字符串 或 数组（字符串） | Scroll down by one page. |
| `tui.keymap.pager.page_up` | 字符串 或 数组（字符串） | Scroll up by one page. |
| `tui.keymap.pager.scroll_down` | 字符串 或 数组（字符串） | Scroll down by one row. |
| `tui.keymap.pager.scroll_up` | 字符串 或 数组（字符串） | Scroll up by one row. |
| `tui.keymap.vim_normal` | 表 | Vim normal-mode keybindings for modal editing inside text areas. |
| `tui.keymap.vim_normal.append_after_cursor` | 字符串 或 数组（字符串） | Enter insert mode after cursor (`a`). |
| `tui.keymap.vim_normal.append_line_end` | 字符串 或 数组（字符串） | Enter insert mode at end of line (`A`). |
| `tui.keymap.vim_normal.cancel_operator` | 字符串 或 数组（字符串） | Cancel a pending operator and return to normal mode. |
| `tui.keymap.vim_normal.change_to_line_end` | 字符串 或 数组（字符串） | Change from cursor to end of line and enter insert mode (`C`). |
| `tui.keymap.vim_normal.delete_char` | 字符串 或 数组（字符串） | Delete character under cursor (`x`). |
| `tui.keymap.vim_normal.delete_char_backward` | 字符串 或 数组（字符串） | Delete the character before the cursor (`X`). |
| `tui.keymap.vim_normal.delete_to_line_end` | 字符串 或 数组（字符串） | Delete from cursor to end of line (`D`). |
| `tui.keymap.vim_normal.enter_insert` | 字符串 或 数组（字符串） | Enter insert mode at cursor (`i`). |
| `tui.keymap.vim_normal.enter_replace_mode` | 字符串 或 数组（字符串） | Enter replace mode and overwrite characters under the cursor (`R`). |
| `tui.keymap.vim_normal.find_backward` | 字符串 或 数组（字符串） | Find the previous character on the current line (`F`). |
| `tui.keymap.vim_normal.find_forward` | 字符串 或 数组（字符串） | Find the next character on the current line (`f`). |
| `tui.keymap.vim_normal.insert_line_start` | 字符串 或 数组（字符串） | Enter insert mode at first non-blank of line (`I`). |
| `tui.keymap.vim_normal.jump_bottom` | 字符串 或 数组（字符串） | Jump to the last buffer line (`G`). |
| `tui.keymap.vim_normal.jump_top` | 字符串 或 数组（字符串） | Begin a jump to the first buffer line (`gg`). |
| `tui.keymap.vim_normal.move_down` | 字符串 或 数组（字符串） | Move cursor down (`j`), or recall newer composer history at history boundaries. |
| `tui.keymap.vim_normal.move_left` | 字符串 或 数组（字符串） | Move cursor left (`h`). |
| `tui.keymap.vim_normal.move_line_end` | 字符串 或 数组（字符串） | Move cursor to end of line (`$`). |
| `tui.keymap.vim_normal.move_line_start` | 字符串 或 数组（字符串） | Move cursor to start of line (`0`). |
| `tui.keymap.vim_normal.move_right` | 字符串 或 数组（字符串） | Move cursor right (`l`). |
| `tui.keymap.vim_normal.move_up` | 字符串 或 数组（字符串） | Move cursor up (`k`), or recall older composer history at history boundaries. |
| `tui.keymap.vim_normal.move_word_backward` | 字符串 或 数组（字符串） | Move cursor to start of previous word (`b`). |
| `tui.keymap.vim_normal.move_word_end` | 字符串 或 数组（字符串） | Move cursor to end of current/next word (`e`). |
| `tui.keymap.vim_normal.move_word_forward` | 字符串 或 数组（字符串） | Move cursor to start of next word (`w`). |
| `tui.keymap.vim_normal.open_line_above` | 字符串 或 数组（字符串） | Open a new line above and enter insert mode (`O`). |
| `tui.keymap.vim_normal.open_line_below` | 字符串 或 数组（字符串） | Open a new line below and enter insert mode (`o`). |
| `tui.keymap.vim_normal.paste_after` | 字符串 或 数组（字符串） | Paste after cursor (`p`). |
| `tui.keymap.vim_normal.paste_before` | 字符串 或 数组（字符串） | Paste before cursor or above the current line (`P`). |
| `tui.keymap.vim_normal.redo` | 字符串 或 数组（字符串） | Redo the last undone edit (`ctrl-r`). |
| `tui.keymap.vim_normal.repeat_last_change` | 字符串 或 数组（字符串） | Repeat the last complete edit (`.`). |
| `tui.keymap.vim_normal.replace_char` | 字符串 或 数组（字符串） | Replace the character under the cursor (`r`). |
| `tui.keymap.vim_normal.start_change_operator` | 字符串 或 数组（字符串） | Begin change operator; next keys select a text object. |
| `tui.keymap.vim_normal.start_delete_operator` | 字符串 或 数组（字符串） | Begin delete operator; next key selects motion (`d`). |
| `tui.keymap.vim_normal.start_yank_operator` | 字符串 或 数组（字符串） | Begin yank operator; next key selects motion (`y`). |
| `tui.keymap.vim_normal.substitute_char` | 字符串 或 数组（字符串） | Delete character under cursor and enter insert mode (`s`). |
| `tui.keymap.vim_normal.substitute_line` | 字符串 或 数组（字符串） | Change the current line and enter insert mode (`S`). |
| `tui.keymap.vim_normal.till_backward` | 字符串 或 数组（字符串） | Stop after the previous character on the current line (`T`). |
| `tui.keymap.vim_normal.till_forward` | 字符串 或 数组（字符串） | Stop before the next character on the current line (`t`). |
| `tui.keymap.vim_normal.undo` | 字符串 或 数组（字符串） | Undo the last complete edit (`u`). |
| `tui.keymap.vim_normal.yank_line` | 字符串 或 数组（字符串） | Yank the entire line (`Y`). |
| `tui.keymap.vim_operator` | 表 | Vim operator-pending keybindings for modal editing inside text areas. |
| `tui.keymap.vim_operator.cancel` | 字符串 或 数组（字符串） | Cancel the pending operator and return to normal mode. |
| `tui.keymap.vim_operator.delete_line` | 字符串 或 数组（字符串） | Repeat delete operator to delete the whole line (`dd`). |
| `tui.keymap.vim_operator.motion_down` | 字符串 或 数组（字符串） | Motion: down one line (`j`). |
| `tui.keymap.vim_operator.motion_find_backward` | 字符串 或 数组（字符串） | Motion: find the previous character on the current line (`F`). |
| `tui.keymap.vim_operator.motion_find_forward` | 字符串 或 数组（字符串） | Motion: find the next character on the current line (`f`). |
| `tui.keymap.vim_operator.motion_jump_bottom` | 字符串 或 数组（字符串） | Motion: jump to the last buffer line (`G`). |
| `tui.keymap.vim_operator.motion_jump_top` | 字符串 或 数组（字符串） | Motion: begin a jump to the first buffer line (`gg`). |
| `tui.keymap.vim_operator.motion_left` | 字符串 或 数组（字符串） | Motion: left (`h`). |
| `tui.keymap.vim_operator.motion_line_end` | 字符串 或 数组（字符串） | Motion: to end of line (`$`). |
| `tui.keymap.vim_operator.motion_line_start` | 字符串 或 数组（字符串） | Motion: to start of line (`0`). |
| `tui.keymap.vim_operator.motion_right` | 字符串 或 数组（字符串） | Motion: right (`l`). |
| `tui.keymap.vim_operator.motion_till_backward` | 字符串 或 数组（字符串） | Motion: stop after the previous character on the current line (`T`). |
| `tui.keymap.vim_operator.motion_till_forward` | 字符串 或 数组（字符串） | Motion: stop before the next character on the current line (`t`). |
| `tui.keymap.vim_operator.motion_up` | 字符串 或 数组（字符串） | Motion: up one line (`k`). |
| `tui.keymap.vim_operator.motion_word_backward` | 字符串 或 数组（字符串） | Motion: to start of previous word (`b`). |
| `tui.keymap.vim_operator.motion_word_end` | 字符串 或 数组（字符串） | Motion: to end of current/next word (`e`). |
| `tui.keymap.vim_operator.motion_word_forward` | 字符串 或 数组（字符串） | Motion: to start of next word (`w`). |
| `tui.keymap.vim_operator.select_around_text_object` | 字符串 或 数组（字符串） | Select an around text object after an operator. |
| `tui.keymap.vim_operator.select_inner_text_object` | 字符串 或 数组（字符串） | Select an inner text object after an operator. |
| `tui.keymap.vim_operator.yank_line` | 字符串 或 数组（字符串） | Repeat yank operator to yank the whole line (`yy`). |
| `tui.keymap.vim_search` | 表 | Search motions shared by Vim normal and operator-pending input. |
| `tui.keymap.vim_search.backward` | 字符串 或 数组（字符串） | Search backward in the active buffer (`?`). |
| `tui.keymap.vim_search.forward` | 字符串 或 数组（字符串） | Search forward in the active buffer (`/`). |
| `tui.keymap.vim_search.next` | 字符串 或 数组（字符串） | Repeat the accepted search (`n`). |
| `tui.keymap.vim_search.previous` | 字符串 或 数组（字符串） | Repeat in the opposite direction (`N`). |
| `tui.keymap.vim_text_object` | 表 | Vim text-object keybindings for modal editing inside text areas. |
| `tui.keymap.vim_text_object.backtick` | 字符串 或 数组（字符串） | Text object: backticks. |
| `tui.keymap.vim_text_object.big_word` | 字符串 或 数组（字符串） | Text object: whitespace-delimited WORD. |
| `tui.keymap.vim_text_object.braces` | 字符串 或 数组（字符串） | Text object: braces. |
| `tui.keymap.vim_text_object.brackets` | 字符串 或 数组（字符串） | Text object: brackets. |
| `tui.keymap.vim_text_object.cancel` | 字符串 或 数组（字符串） | Cancel the pending text-object command. |
| `tui.keymap.vim_text_object.double_quote` | 字符串 或 数组（字符串） | Text object: double quotes. |
| `tui.keymap.vim_text_object.parentheses` | 字符串 或 数组（字符串） | Text object: parentheses. |
| `tui.keymap.vim_text_object.single_quote` | 字符串 或 数组（字符串） | Text object: single quotes. |
| `tui.keymap.vim_text_object.word` | 字符串 或 数组（字符串） | Text object: word. |
| `tui.max_conversation_width` | 整数 ≥ 20 ≤ 65535 | 对话和输入框最大列数。省略时利用可用宽度，原生回滚按终端换行。 |
| `tui.model_availability_nux` | 动态表，默认 `{}` | Startup tooltip availability NUX state persisted by the TUI. |
| `tui.model_availability_nux.<键>` | 整数 ≥ 0 | 动态键映射，用实际 ID、路径或名称替换占位符。 |
| `tui.mouse_scroll_speed` | 数值 | 鼠标滚轮每步行数。 |
| `tui.notification_condition` | `"unfocused"` 或 `"always"`，默认 `"unfocused"` | 通知触发条件。 |
| `tui.notification_method` | `"auto"` / `"osc9"` / `"osc777"` / `"bel"`，默认 `"auto"` | 通知发送方式。 |
| `tui.notifications` | 布尔 或 数组（字符串），默认 `true` | 通知事件开关/白名单。 |
| `tui.pet` | 字符串 | Pet id to preselect in the terminal pet picker. Custom pet ids resolve against CODEX_HOME/pets/<pet-id>/pet.json. |
| `tui.pet_anchor` | `"composer"` 或 `"screen-bottom"`，默认 `"composer"` | Where the terminal pet should anchor vertically. Defaults to `composer`, which follows the current TUI composer viewport. |
| `tui.presets` | 动态表，默认 `{}` | Saved inputs keyed by a single digit (`0` through `9`). |
| `tui.presets.<键>` | 表 | 用实际名称或 ID 替换占位符。 |
| `tui.presets.<键>.input` | 字符串 | Plain-text input, limited to 8,000 UTF-8 bytes. |
| `tui.presets.<键>.label` | 字符串 | Optional short name for the picker and shortcut hints. |
| `tui.question_esc_back` | 布尔，默认 `true` | Escape returns from async questions to the composer, preserving the answer draft. |
| `tui.raw_output_mode` | 布尔，默认 `false` | 便于终端选择的原始输出。 |
| `tui.recap_2026_seen` | 布尔，默认 `false` | The 2026 recap has been watched or explicitly dismissed on this device. |
| `tui.rendering` | 表 | 终端内容渲染。 |
| `tui.rendering.lists` | 布尔，默认 `true` | Render Markdown bullets and task-list markers as Unicode symbols. |
| `tui.rendering.math` | 布尔，默认 `true` | Render math expressions using Unicode notation. |
| `tui.rendering.mermaid` | 布尔，默认 `true` | Render Mermaid code blocks as diagrams. |
| `tui.rendering.tables` | 布尔，默认 `true` | Render pipe tables, including tables inside Markdown fences. |
| `tui.resume_cwd` | `"current"` 或 `"session"` | Working directory to use when resuming or forking a session. When unset, prompt if the current and session directories differ. |
| `tui.right_click_paste` | `"auto"` 或 `"on"` 或 `"off"`，默认 `"auto"` | 右键粘贴。 |
| `tui.screen_reader_detection_done` | 布尔 | Records the one-time screen-reader detection attempt. Either value skips detection. |
| `tui.session_picker_view` | `"comfortable"` / `"dense"` | Preferred layout for resume/fork session picker results. |
| `tui.show_server_version_notice` | 布尔，默认 `true` | Show informational notices about connected app server version differences. Defaults to `true`; this does not control compatibility errors or version status. |
| `tui.show_tooltips` | 布尔，默认 `true` | Show startup tooltips in the TUI welcome screen. Defaults to `true`. |
| `tui.sidebar_width_percent` | 整数 ≥ 1 ≤ 99 | 停靠侧栏宽度，百分比，默认约三分之一。 |
| `tui.status_line` | 数组（字符串） | 状态栏字段。 |
| `tui.status_line_provider` | `"default"` 或 表 | 内置状态栏填 default。外部来源需选择 MCP 服务和工具。 |
| `tui.status_line_provider.server` | 字符串 | — |
| `tui.status_line_provider.tool` | 字符串 | — |
| `tui.status_line_use_colors` | 布尔，默认 `true` | Color status line items with colors derived from the active syntax theme. Defaults to `true`. |
| `tui.terminal_resize_reflow_max_rows` | 整数 ≥ 0 | Trim terminal resize-reflow replay to the most recent rendered terminal rows when the transcript exceeds this cap. Omit to use Codex's terminal-specific default. Set to `0` to keep all rendered rows. |
| `tui.terminal_title` | 数组（字符串） | 终端标题字段。 |
| `tui.theme` | 字符串 | Syntax highlighting theme name (kebab-case). When set, overrides automatic light/dark theme detection. Use `/theme` in the TUI or see `$CODEX_HOME/themes` for custom themes. |
| `tui.vim_mode_default` | 布尔，默认 `false` | Start the composer in Vim mode (`Normal`) by default. Defaults to `false`. |

#### `windows`

| 完整路径 | 类型和可选值 | 用途与限制 |
|---|---|---|
| `windows.allow_mxc` | 布尔 | False blocks both explicit MXC configuration and automatic selection. |
| `windows.sandbox` | `"elevated"` / `"unelevated"` / `"mxc"` | Windows 沙箱实现，按平台和策略选择，和命令能写的目录分开。 |

### 18.3 255 项功能开关的阶段和 Windows 样本

以下逐项对照 [功能注册表](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/features/src/lib.rs) 与官方 Windows x64 0.180.0 包在独立 `CODEX_HOME` 下的 `codex features list`。共 86 项 stable、4 项 experimental、108 项 under development、4 项 deprecated、53 项 removed。第二列记录这次命令看到的值。稳定不代表默认开启，已移除即使显示 true 也不表示原开关仍控制功能。开发中项不作为常规配置建议。

`features` 在配置定义中有 263 个直接属性。两张表的名字有差异，避免按行数推断缺装功能。

- 仅出现在配置直接属性中　`codex_hooks`、`collab`、`connectors`、`enable_experimental_windows_sandbox`、`experimental_use_unified_exec_tool`、`imagegenext`、`memory_tool`、`request_permissions`、`telepathy`、`tool_registry`、`web_search`
- 只在此命令列表中作为独立名字出现　`artifact`、`guardianv2.thread_context`、`guardianv3.shadow_enabled`
- 含点的名称可能表示子项或兼容名，先看上面的结构定义。命令行显示名称不保证是能直接复制到 TOML 中的独立布尔键。

#### 稳定（stable）

| 功能名 | 样本值 | 作用或版本备注 |
|---|---|---|
| `features.api_key_cyber_access_programs` | `true` | Forward explicit programs with builtin OpenAI API keys. |
| `features.api_key_model_discovery` | `true` | Discover model catalogs for OpenAI API-key authentication. |
| `features.apps` | `true` | Enable apps. |
| `features.auth_elicitation` | `true` | Prompt Codex Apps connector auth failures through MCP URL elicitations. |
| `features.bedrock_setup_wizard` | `true` | Offer Amazon Bedrock setup during TUI sign-in onboarding. |
| `features.browser_annotation_api` | `true` | Allow websites to open and customize annotation tools in desktop apps. Ordinary user-driven annotation is independent of this gate. Requirements-only gate: this should be set from requirements, not user config. |
| `features.browser_use` | `true` | Allow Browser Use agent integration in desktop apps. Requirements-only gate: this should be set from requirements, not user config. |
| `features.browser_use_external` | `true` | Allow Browser Use integration with external browsers. Requirements-only gate: this should be set from requirements, not user config. |
| `features.browser_use_full_cdp_access` | `true` | Allow Browser Use integration to access the full Chrome DevTools Protocol surface. Requirements-only gate: this should be set from requirements, not user config. |
| `features.cli_daybreak` | `true` | Enable Daybreak controls and automatic access-program selection in CLI clients. |
| `features.code_mode_host` | `true` | Run JavaScript code mode in the standalone host process. |
| `features.code_mode_host_output_truncation` | `true` | Truncate output in the process-owned code-mode host before sending it to Core. |
| `features.code_mode_interrupt` | `true` | Terminate active code mode cells when their turn is interrupted. |
| `features.command_sessions_world_state` | `true` | Publish retained command sessions in world state. |
| `features.compaction_image_budget` | `true` | Include retained images in the remote compaction context budget. |
| `features.computer_use` | `true` | 桌面操作相关能力，仍取决于宿主和授权。 |
| `features.concurrent_reasoning_summaries` | `true` | Request sequential cutoff reasoning summary delivery. |
| `features.content_item_kinds` | `true` | Send per-content-entry classifications in internal Responses metadata. |
| `features.daemon_auto_start` | `true` | Automatically start the shared local daemon for eligible interactive launches. |
| `features.daemon_updates` | `true` | Allow automatic and explicit daemon updates. Requirements-only gate: this should be set from requirements, not user config. |
| `features.defer_async_user_messaging` | `true` | Defer async user messaging tools when native tool search is available. |
| `features.defer_goal_tools` | `true` | Load native goal tool definitions on demand when tool search is available. |
| `features.deferred_tool_world_state` | `true` | Describe deferred tool namespaces in the model-visible world state. |
| `features.enable_request_compression` | `true` | Compress request bodies (zstd) when sending streaming requests to codex-backend. |
| `features.external_agent_memory_import` | `true` | Enable importing project-scoped memory from external agents. |
| `features.fast_mode` | `true` | Enable Fast mode selection in the TUI and request layer. |
| `features.gateway_setup_wizard` | `true` | Offer custom gateway setup during TUI sign-in onboarding. |
| `features.gcp_setup_wizard` | `true` | Offer Google Cloud Vertex AI setup during TUI sign-in onboarding. |
| `features.goals` | `true` | 长任务目标，具体入口由当前线程决定。 |
| `features.guardian_approval` | `true` | Enable automatic review for approval prompts. |
| `features.guardian_include_additional_context` | `true` | Include standalone additional-context tool outputs in Guardian review history. |
| `features.guardian_reuse_parent_compaction` | `true` | Reuse encrypted parent compaction when restarting Guardian review sessions. When disabled, retain an independent review transcript across parent compaction. |
| `features.hide_model_catalog_in_context` | `true` | Omit the spawn model listing when model_catalog_in_context is enabled. |
| `features.hooks` | `true` | 生命周期事件。还需检查来源、信任与管理策略。 |
| `features.image_generation` | `true` | 图像生成工具，仍需模型和宿主支持。 |
| `features.in_app_browser` | `true` | Allow the in-app browser pane in desktop apps. Requirements-only gate: this should be set from requirements, not user config. |
| `features.in_app_chat` | `true` | Allow the in-app chat pane in desktop apps. Requirements-only gate: this should be set from requirements, not user config. |
| `features.in_app_dictation` | `true` | Allow in-app dictation in desktop apps. Requirements-only gate: this should be set from requirements, not user config. |
| `features.in_app_local_automation` | `true` | Allow desktop apps to run local automations. Requirements-only gate: this should be set from requirements, not user config. |
| `features.in_app_updates` | `true` | Allow desktop apps to perform in-app updates. Requirements-only gate: this should be set from requirements, not user config. |
| `features.in_app_voice` | `true` | Allow in-app Voice in desktop apps. Requirements-only gate: this should be set from requirements, not user config. Permission does not establish Voice availability or provider support. |
| `features.incremental_exec_tools` | `true` | Diff CodeModeOnly exec definitions within the incremental tool catalog. |
| `features.incremental_tools` | `true` | Track top-level tool definitions in world state and emit incremental context updates. |
| `features.incremental_tools_legacy` | `true` | Publish incremental tool declarations on regular Amazon Bedrock Responses. |
| `features.mcp_connection_sharing` | `true` | Discover and share eligible local stdio connections across chats. |
| `features.mcp_lazy_stdio_startup` | `true` | 延迟启动符合条件的 STDIO 服务。 |
| `features.mcp_oauth_refresh_coordination` | `true` | Let RMCP coordinate OAuth refresh through the configured credential store. |
| `features.mcp_shared_repl_cwd` | `true` | Use the app server's fixed launch directories for shared REPL servers. |
| `features.memories` | `false` | 已保存记忆的能力开关。读取、生成和保存策略另看 memories 表。 |
| `features.mentions_v2` | `true` | Enable the unified mention popup used by default in the TUI. |
| `features.model_catalog_in_context` | `true` | Keep spawn model choices in append-only context instead of tool descriptions. |
| `features.model_catalog_lookup` | `true` | Expose the current spawn model choices through list_agent_models. |
| `features.multi_agent_v2` | `false` | V2 任务调度，启用时可覆盖旧的子代理选择。 |
| `features.omit_skill_descriptions` | `true` | Omit descriptions from the model-visible available-skills catalog. |
| `features.pets` | `true` | Allow clients to offer pets. This does not select or show a pet. |
| `features.pets_creation` | `true` | Allow creating custom pets. Clients must also check that pets are allowed. |
| `features.plugin_sharing` | `true` | Enable remote plugin sharing flows. |
| `features.plugins` | `true` | Enable plugins. |
| `features.prediction_preserve_parent_tools` | `true` | Preserve inherited tool declarations in MCP-disabled prediction forks. |
| `features.reasoning_effort_override` | `true` | Append trusted response configuration items when the selected reasoning effort changes. |
| `features.recommended_plugins` | `false` | Include recommended plugins in model-visible context. |
| `features.remote_plugin` | `true` | Enable the PS-backed remote plugin catalog. |
| `features.retain_client_tool_outputs` | `true` | Honor client-requested tool-output retention across context windows. |
| `features.secret_auth_storage` | `true` | Store CLI auth in the encrypted local secrets backend when keyring storage is selected. |
| `features.shell_snapshot` | `true` | Experimental shell snapshotting. |
| `features.shell_tool` | `true` | Enable the default shell tool. |
| `features.skill_mcp_dependency_install` | `true` | Allow prompting and installing missing MCP dependencies. |
| `features.sleep_tool` | `true` | Allow registration of the built-in sleep tool. |
| `features.statsig_gates` | `true` | Fetch Statsig decisions for this harness. |
| `features.suppress_model_change_announcements` | `false` | Suppress the model ID announcement in incremental context after a model switch. |
| `features.system_proxy_fallback` | `true` | Retry eligible bootstrap requests through the system proxy after normal routing fails. |
| `features.tool_call_mcp_elicitation` | `true` | Route MCP tool approval prompts through the MCP elicitation request path. |
| `features.tool_suggest` | `true` | Enable discoverable tool suggestions for apps. |
| `features.tui_extensions_statusline` | `true` | 允许自定义 MCP 状态栏来源。 |
| `features.tui_multi_backend` | `true` | 允许终端发现并切换多个对话后端。 |
| `features.tui_workspace` | `true` | 终端并排工作区，支持侧聊。 |
| `features.ultrafast_mode` | `true` | Enable Ultra Fast mode independently of Fast mode. |
| `features.unbounded_connection_retries` | `true` | Keep active sampling turns alive until a failed network connection recovers. |
| `features.unified_exec` | `true` | Use the single unified PTY-backed exec tool. |
| `features.unified_exec_tty` | `true` | Allow unified exec commands to allocate an interactive terminal. |
| `features.unified_image_budget` | `true` | Apply one shared pixel and token budget to every image, regardless of legacy detail hints. |
| `features.untrusted_as_tool_output` | `true` | Render client-supplied untrusted context as standalone named tool outputs. |
| `features.view_image` | `true` | Enable the built-in local image viewer. |
| `features.web_search_indexed_default` | `false` | Prefer indexed search when the implicit cached default can be upgraded. |
| `features.workspace_dependencies` | `true` | Enable workspace dependency support. |
| `features.write_stdin_approval` | `true` | Require approval before writing input to escalated unified-exec terminals. |

#### 实验菜单（experimental）

| 功能名 | 样本值 | 作用或版本备注 |
|---|---|---|
| `features.login_shell_package_path` | `false` | Restore bundled tools to PATH after Codex's login shell starts. |
| `features.network_proxy` | `false` | Start the managed network proxy for sandboxed sessions. |
| `features.prevent_idle_sleep` | `false` | Prevent idle system sleep while a turn is actively running. |
| `features.respect_system_proxy` | `false` | Respect host system proxy settings for Codex-owned network clients. |

#### 已弃用（deprecated）

| 功能名 | 样本值 | 作用或版本备注 |
|---|---|---|
| `features.multi_agent` | `true` | 旧版开关已弃用。常规子代理选择优先看 agents.enabled。 |
| `features.use_legacy_landlock` | `false` | Request the legacy Landlock mode of the Linux sandbox. |
| `features.web_search_cached` | `false` | 迁到顶层 web_search。 |
| `features.web_search_request` | `false` | 迁到顶层 web_search。 |

#### 已移除的兼容项（removed）

| 功能名 | 样本值 | 作用或版本备注 |
|---|---|---|
| `features.analytics_plan_history` | `true` | Removed compatibility flag. Consumer plan history is always available in Analytics. |
| `features.apply_patch_freeform` | `false` | Removed compatibility flag for the deleted apply_patch fallback feature. |
| `features.apply_patch_preserve_line_endings` | `false` | Removed compatibility flag. Patches always preserve existing line endings. |
| `features.apps_mcp_path_override` | `false` | Removed compatibility flag for the legacy Apps MCP path override. |
| `features.code_mode_buffered_exec` | `false` | Removed compatibility flag for the configurable code-mode exec yield timeout. |
| `features.code_mode_host_grpc` | `false` | Removed compatibility flag. The local code-mode host always uses gRPC over stdio. |
| `features.code_mode_tool_description_first` | `false` | Removed compatibility flag for Code Mode tool description ordering. |
| `features.codex_git_commit` | `false` | Removed legacy git commit attribution guidance flag. |
| `features.collaboration_modes` | `true` | Enable collaboration modes (Plan, Default). Kept for config backward compatibility; behavior is always collaboration-modes-enabled. |
| `features.defer_environment_context` | `false` | Removed compatibility flag. Environment context deferral is controlled by the model catalog. |
| `features.elevated_windows_sandbox` | `false` | Use the elevated Windows sandbox pipeline (setup + runner). |
| `features.enable_fanout` | `false` | Removed compatibility flag for the deleted agent-job tools. |
| `features.experimental_windows_sandbox` | `false` | Enable Windows sandbox (restricted token) on Windows. |
| `features.external_migration` | `false` | Removed compatibility flag retained as a no-op. |
| `features.guardian_ext` | `false` | Removed compatibility flag for the unused Guardian extension prototype. |
| `features.guardian_native_action_framing` | `false` | Removed compatibility flag. Native MAv2 reviews frame the pending call automatically. |
| `features.guardianv2.thread_context` | `false` | Removed compatibility flag for always-on thread-owned Guardian context. |
| `features.image_detail_original` | `false` | Removed compatibility flag retained as a no-op so old wrappers can still pass `--enable image_detail_original`. |
| `features.item_ids` | `true` | Removed compatibility flag for always-on response item IDs. |
| `features.js_repl` | `false` | Removed compatibility flag for the deleted JavaScript REPL feature. |
| `features.js_repl_tools_only` | `false` | Removed compatibility flag for the deleted JavaScript REPL tool-only mode. |
| `features.local_thread_store_shared_compression` | `false` | Removed compatibility flag; local_thread_store_compression controls all rollout files. |
| `features.multi_agent_mode` | `false` | Removed compatibility flag retained as a no-op. |
| `features.personality` | `false` | Removed compatibility flag retained as a no-op. |
| `features.plugin_discovery_prefetch` | `false` | Removed compatibility flag for plugin discovery prefetch. |
| `features.plugin_hooks` | `false` | Removed compatibility flag for plugin-bundled lifecycle hooks. |
| `features.realtime_conversation` | `true` | Removed compatibility flag. TUI voice availability follows platform support. |
| `features.remote_compaction_v2` | `false` | Removed compatibility key, still advertised to the Responses API. |
| `features.remote_control` | `false` | Removed compatibility flag for the deleted remote control feature. |
| `features.remote_models` | `false` | Legacy remote models flag kept for backward compatibility. |
| `features.request_rule` | `false` | Allow the model to request approval and propose exec rules. |
| `features.resize_all_images` | `true` | Removed compatibility flag for always-on centralized image preparation. |
| `features.responses_websockets` | `false` | Legacy rollout flag for Responses API WebSocket transport experiments. |
| `features.responses_websockets_v2` | `false` | Legacy rollout flag for Responses API WebSocket transport v2 experiments. |
| `features.search_tool` | `false` | Legacy search-tool feature flag kept for backward compatibility. |
| `features.send_async_message` | `false` | Removed compatibility flag for model-enabled async user messaging. |
| `features.shell_zsh_fork` | `false` | Removed compatibility flag for the retired patched zsh backend. |
| `features.skill_env_var_dependency_prompt` | `false` | Removed compatibility flag for deleted skill env var dependency prompting. |
| `features.skill_search` | `false` | Removed compatibility flag for shadow skill ranking. |
| `features.sqlite` | `true` | Persist rollout metadata to a local SQLite database. |
| `features.stable_environment_tools` | `false` | Advertise enabled environment-backed tools and their shell parameters before the executor is ready. Actual execution still requires a usable environment and its policy. |
| `features.steer` | `true` | Steer feature flag - when enabled, Enter submits immediately instead of queuing. Kept for config backward compatibility; behavior is always steer-enabled. |
| `features.terminal_resize_reflow` | `true` | Removed compatibility flag. Transcript scrollback reflow on terminal resize is always on. |
| `features.tool_search` | `false` | Removed compatibility flag retained as a no-op now that tool_search is always enabled. |
| `features.tool_search_always_defer_mcp_tools` | `true` | Removed compatibility flag. MCP tools are always deferred when tool_search is available. |
| `features.transcript_v2` | `false` | Removed no-op; use `tui.fullscreen_transcript` instead. |
| `features.tui_app_server` | `true` | Removed compatibility flag. The TUI now always uses the app-server implementation. |
| `features.unavailable_dummy_tools` | `false` | Removed compatibility flag for the deleted unavailable-tool placeholder backfill. |
| `features.undo` | `false` | Removed compatibility flag retained as a no-op so old configs can still parse `undo`. |
| `features.unified_exec_zsh_fork` | `false` | Removed compatibility flag for the retired patched zsh backend. |
| `features.use_linux_sandbox_bwrap` | `false` | Removed legacy Linux bubblewrap opt-in flag retained as a no-op so old wrappers and config can still parse it. |
| `features.workspace_owner_usage_nudge` | `false` | Removed compatibility flag retained as a no-op now that workspace owner usage nudges are always enabled. |
| `features.worktrees` | `true` | 移除旧开关，不等于移除 --worktree 入口。 |

#### 开发中（under development）

| 功能名 | 样本值 | 作用或版本备注 |
|---|---|---|
| `features.agent_message_board` | `false` | Enable shared discussion tools for an agent tree. |
| `features.agent_message_board_mcp` | `false` | Expose a tree-scoped in-memory message board through HTTP MCP. |
| `features.app_server_websocket_compression` | `false` | Enable negotiated zstd compression for app-server WebSocket and UDS connections. |
| `features.apply_patch_streaming_events` | `false` | Stream structured progress while apply_patch input is being generated. |
| `features.apps_early_resource_discovery` | `false` | Let host-owned Apps catalog reads overlap the initial tool inventory. |
| `features.artifact` | `false` | Enable native artifact tools. |
| `features.async_compaction` | `false` | Prepare remote compaction in the background before the foreground limit is reached. |
| `features.async_compaction_root_only` | `false` | Restrict background compaction to the root session. |
| `features.background_paginated_rollout_migration` | `false` | Migrate legacy local rollout files to paginated history in the background. |
| `features.catalog_apps_instructions` | `false` | Use Apps usage instructions from the selected model's catalog entry. |
| `features.chatgpt_account_switching` | `false` | Allow managing multiple saved ChatGPT logins. |
| `features.chronicle` | `false` | Enable the Chronicle sidecar for passive screen-context memories. |
| `features.cli_resume_account_check` | `false` | Restrict CLI resume of attributed local threads to their creator. |
| `features.code_mode` | `false` | Enable JavaScript code mode backed by the standalone host process. |
| `features.code_mode_all_tools_schema` | `false` | Expose a separate TypeScript signature for each tool in ALL_TOOLS. |
| `features.code_mode_mcp_result_dedup` | `false` | Omit duplicate MCP text fallbacks when Code Mode prints the original result. |
| `features.code_mode_only` | `false` | Restrict model-visible tools to code mode entrypoints (`exec`, `wait`). |
| `features.code_mode_only_strict_3p_tools` | `false` | Keep eligible MCP/app and dynamic tools deferred in exec, only in Code Mode Only. Ignores deferLoading, omit_tools_from, and namespace skip settings. |
| `features.code_mode_prewarm` | `false` | Establish the code-mode host connection during session startup. |
| `features.code_mode_schema_composition` | `false` | Preserve sibling constraints when rendering composed schemas in Code Mode. |
| `features.code_mode_tool_search` | `false` | Expose ranked tool discovery inside JavaScript code mode. |
| `features.codex_apps_mcp_2026_07_28` | `false` | Enable MCP protocol version 2026-07-28 for the host-owned Codex Apps server. |
| `features.compact_filesystem_context` | `false` | Describe uniform workspace-write permissions without repeating paths or nested XML. |
| `features.compress_skill_paths` | `false` | Show only the root alias for host skills with a predictable relative path. |
| `features.config_tools` | `false` | Let the root agent inspect and propose changes to live settings. |
| `features.connector_tool_result_passthrough` | `false` | Record executed tool calls and attach eligible connector results to their metadata. |
| `features.context_management` | `false` | Enables experimental context management. |
| `features.credential_masking` | `false` | Mask credentials and inject them through an already enabled network proxy. |
| `features.critical_path_timing` | `false` | Capture internal direct-tool dependency paths for turn attribution. |
| `features.current_time_reminder` | `false` | Add current-time reminders to model-visible context. |
| `features.cwd_relative_turn_diffs` | `false` | Use the current working directory for turn diff display paths. |
| `features.daybreak_program_propagation` | `false` | Capture the saved Daybreak choice for a native helper and its turns. |
| `features.default_mode_request_user_input` | `false` | Allow request_user_input in Default collaboration mode. |
| `features.defer_current_time_tool` | `false` | Make the current-time tool discoverable on demand in Code Mode. |
| `features.defer_image_generation` | `false` | Load the image generation tool definition on demand in code mode. |
| `features.defer_mailbox_preemption` | `false` | Keep sampling through reasoning and commentary boundaries when agent mail arrives. Pending mail is delivered at the next normal input boundary instead. |
| `features.deferred_executor` | `false` | Allow turns to start while selected executors are still starting. |
| `features.enable_mcp_apps` | `false` | Enable MCP apps. |
| `features.exec_permission_approvals` | `false` | Allow exec tools to request additional permissions while staying sandboxed. |
| `features.executed_tool_call_metadata` | `false` | Record model-attempted tool calls in internal Responses metadata. |
| `features.executor_capability_discovery` | `false` | Discover selected-root plugin and skill manifests through one high-level exec-server RPC. |
| `features.executor_capability_discovery_v2` | `false` | Acquire V2 executor inventories without publishing or activating their capabilities. |
| `features.file_backed_tool_audio` | `false` | Allow this host's attachment store to prepare fresh tool audio before persistence. |
| `features.guardian_audio_transcription` | `false` | Capture speech from local recordings for automatic approval reviews. |
| `features.guardian_conversation_history_tools` | `false` | Give Guardian access to the root conversation's message history tools. |
| `features.guardian_denial_reconsideration` | `false` | Resample a synchronous Guardian denial once before publishing it. |
| `features.guardian_enhanced_node_repl_transcripts` | `false` | Include completed node_repl or cua_repl Code Mode responses in Guardian reviews. |
| `features.guardian_native_multi_agent_history` | `false` | Review state-changing MAv2 calls and preserve native calls in Guardian history. |
| `features.guardian_nested_approval_context` | `false` | Include the verified enclosing invocation in nested Guardian approvals. |
| `features.guardian_node_repl_transcript_images` | `false` | Include completed node_repl or cua_repl Code Mode response images in Guardian reviews. |
| `features.guardian_recorded_items` | `false` | Forward private reviewer items and interruptions to raw-event observers. |
| `features.guardian_root_handoff_context` | `false` | Limit worker Guardian root evidence to preceding root communication windows. |
| `features.guardian_trust_orchestrator_connectors` | `false` | Trust connector identities from the plugin service orchestrator in Guardian V2. |
| `features.guardianv2` | `false` | Enable Guardian V2 automatic approval reviews. |
| `features.guardianv2_decisions_comparison` | `false` | Run Decisions alongside Guardian V2 for measurement without changing approvals. |
| `features.guardianv3` | `false` | Enable Guardian V3 integrations. |
| `features.guardianv3.shadow_enabled` | `false` | Observe Guardian V3 alongside the existing automatic reviewer. |
| `features.host_skills_read` | `false` | Resolve skill names and bundled resources across host, Cloud, and executor. |
| `features.image_generation_animation` | `false` | Allow the image-generation tool to request a backend-assembled GIF. |
| `features.image_resize_notice` | `false` | Tell the model when a prompt image was resized and include its dimensions. |
| `features.instant_interrupt` | `true` | 新输入可以提前打断当前响应。开发中，别把它当所有客户端的默认行为。 |
| `features.interrupt_on_cancel` | `false` | Interrupt upstream inference when a turn is cancelled. |
| `features.local_thread_store_compression` | `false` | Compress cold local thread-store rollout files, including shared histories. Requires every reader of the Codex home to support compressed shared histories. |
| `features.mcp_2026_07_28` | `false` | Enable MCP protocol version 2026-07-28 support. |
| `features.mcp_direct_call_mixed_output` | `false` | Preserve content blocks alongside structured JSON in direct MCP tool outputs. |
| `features.mcp_refresh_reason_telemetry` | `false` | Record the causes consumed by successful MCP runtime refreshes. |
| `features.mcp_tool_list_changed` | `false` | Honor ordinary MCP server tool-list notifications within a turn. |
| `features.multi_agent_v2_dynamic_tools` | `false` | Inherit client-defined dynamic tools in fresh V2 subagents. |
| `features.multi_env_copy_file` | `false` | Copy files between explicitly selected execution environments. |
| `features.multi_environment_mcp` | `false` | Keep same-named HTTP servers discovered on different executors separate. |
| `features.non_prefixed_mcp_tool_names` | `false` | Expose MCP model-visible namespaces without the legacy `mcp__` prefix. |
| `features.nonfatal_clock_read_errors` | `false` | Report failed clock reads to the model without failing the turn. |
| `features.omit_app_server_notification_media` | `false` | Omit inline image and audio content from app-server item notifications. |
| `features.omit_tool_namespace_descriptions` | `false` | List only namespace names in the deferred tools hint. |
| `features.output_token_replay` | `false` | Request encrypted sampled output for token-preserving replay. |
| `features.pathless_host_skills` | `false` | Advertise host skill names without filesystem paths in the model prompt. |
| `features.per_environment_context` | `false` | Describe each selected environment's filesystem and permissions separately. |
| `features.powershell_shell_version` | `false` | Expose the selected PowerShell execution host's bounded major/minor version. |
| `features.prefer_mxc` | `false` | Prefer the local native Windows sandbox when available, retaining legacy fallback. |
| `features.prefer_search_mcp` | `false` | Prefer Search MCP for eligible local CLI thread launches. |
| `features.psp` | `false` | Route first-party ChatGPT requests through PSP. |
| `features.realtime_frames_local` | `false` | Enroll paginated local threads in canonical realtime frame history. |
| `features.request_permissions_tool` | `false` | Expose the built-in request_permissions tool. |
| `features.restored_history_prewarm` | `false` | Use a base warm-up on cold resume after history restoration. |
| `features.retain_client_developer_messages` | `false` | Retain client-authored developer messages across compacted context windows. |
| `features.reuse_executor_config_for_mcp` | `false` | Reuse completed executor config reads during MCP discovery. |
| `features.rollout_budget` | `false` | Track and report a shared token budget across a session's agent threads. |
| `features.rollout_image_blobs` | `false` | Gate new blob writes until the app and TUI have adopted the shared history reader. Reading existing references must work even when this is disabled. |
| `features.runtime_agent_instances` | `false` | Register an ephemeral runtime for OpenAI request authentication. |
| `features.runtime_metrics` | `false` | Enable runtime metrics snapshots via a manual reader. |
| `features.safe_image_decoder` | `false` | Normalize prompt images with the reviewed image sanitizer. |
| `features.send_message_to_user_async` | `false` | Allow root agents to send async user messages without model catalog support. |
| `features.shell_snapshot_v2` | `false` | Keep policy-filtered shell snapshots entirely in executor memory. |
| `features.simplified_selection_hints` | `false` | Use concise developer hints for explicitly selected plugins. |
| `features.skill_catalog_deltas` | `false` | Append skill additions and edits within a cumulative context budget. |
| `features.skip_host_skill_discovery` | `false` | Skip host skill snapshots when no registered contributor requires them. |
| `features.standalone_web_search` | `false` | Expose the extension-backed standalone web search tool. |
| `features.step_model_switching` | `false` | Enable explicitly requested model changes for later step captures. |
| `features.subagent_default_context_limits` | `false` | Use each subagent model's default context window and auto-compaction threshold. |
| `features.subagent_thread_environments` | `false` | Inherit configured thread environments instead of temporary turn selections. |
| `features.terminal_visualization_instructions` | `false` | Add terminal-specific visualization guidance to TUI developer instructions. |
| `features.token_budget` | `false` | Add current context-window metadata to model-visible context. |
| `features.tui_dots` | `false` | Enable Dot conversations in the terminal interface. |
| `features.use_agent_identity` | `false` | Use Agent Identity for ChatGPT-authenticated sessions. |
| `features.use_xaa` | `false` | Enable enterprise refresh-token authorization for configured MCP resources. |
| `features.utc_environment_date` | `false` | Use UTC for the date in model-visible environment context. |
| `features.wake_on_agent_messages` | `false` | Allow agent messages to wake idle root sessions after a completed turn. |
| `features.windows_sandbox_service` | `false` | Attempt elevated Windows sandbox provisioning through the installed service. |

## 19. 权限、Provider 和旧配置迁移

### 19.1 命名权限与运行场景分开

`--profile dev_safe` 选择独立文件，`default_permissions` 选择权限集合。下面演示后者的语法，作为一套独立示例测试，不要与前面同一文件的 `sandbox_mode` 叠加。

```toml
approval_policy = 'on-request'
approvals_reviewer = 'user'
default_permissions = 'dev'

[permissions.dev]
description = '按受管工作区规则开发'
extends = ':workspace'
```

在目标平台确认可写根和网络。不要用“写了一个名字”代替与实际权限的比对。复杂路径匹配、符号链接、代理和继承需要单独核实。

### 19.2 自定义 Provider

以下为独立的用户层示例。替换模型、地址、环境变量名后才能请求，示例域名刻意不可用。服务方若要求不同认证协议，应按其契约重配，不要直接开启 OpenAI 登录重用。

```toml
model_provider = 'company_gateway'
model = 'replace-with-confirmed-model-id'

[model_providers.company_gateway]
name = 'Company Gateway'
base_url = 'https://gateway.example.com/v1'
wire_api = 'responses'
env_key = 'COMPANY_CODEX_API_KEY'
requires_openai_auth = false

[model_providers.company_gateway.capabilities]
external_web_access = false
remote_compaction = 'unsupported'
```

`external_web_access`、`remote_compaction` 描述服务实际支持的能力。服务没有实现托管压缩时，客户端声明 `v2` 也不能补齐接口。原生模型目录用 `model_catalog_url`，支出接口用 `usage_url`，都可能携带该服务的凭据，非必要不填写。更多见 [第 04 篇：Codex 多线路接入与迁移总手册](/console/articles/ai-agent-codex-codex-94189641)。

### 19.3 终端、图像和遥测

```toml
[tui]
copy_on_select = 'auto'
copy_on_select_clear_selection = false
status_line_provider = 'default'

[tools.image_generation]
storage = 'codex_home'

[responses]
process_mode = 'streaming'

[otel.resource_attributes]
'service.namespace' = 'example-lab'
```

这四张表分别配置。如只需复制偏好，保留第一张即可。`resource_attributes` 仅为已显式配置的 OTLP 导出补充属性，这段内容没有设置上报地址。图像生成是否可用仍取决于工具和账号。

### 19.4 清理旧配置时的对应关系

| 从旧配置看到 | 迁移方式 |
|---|---|
| `disable_response_storage`、`windows_wsl_setup_acknowledged`、`tui.prompt_suggestions` | 不在本版相应定义内，移除过期覆盖 |
| `mcp_servers.<键>.type = "stdio"` | 本地进程使用 command 和 args，远程使用 url |
| `startup_timeout_ms` | 是兼容启动键，换算到秒后使用 `startup_timeout_sec` |
| `features.transcript_v2` | 阶段为 removed，显示方式看 `tui.fullscreen_transcript` |
| `features.apply_patch_preserve_line_endings` | 阶段为 removed，按实际差异检查换行 |
| `features.worktrees` | 旧开关已移除，工作树入口仍有 `--worktree` 和 `/worktree` |
| `personality` | 旧值兼容，不能再靠 friendly 或 pragmatic 选择风格 |
| `features.web_search_cached`、`features.web_search_request` | 迁移到顶层 `web_search`，注意搜索和命令网络分开 |
| `[profiles.<名字>]` | 同名独立 profile 有冲突，迁到 `<名字>.config.toml` 后验证 |

### 19.5 受信任项目仍不能覆盖的内容

0.180.0 的[配置加载器](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/config/src/loader/mod.rs)会过滤以下 12 个项目层顶级键。

```text
openai_base_url       chatgpt_base_url       apps_mcp_product_sku
responses_api_metadata                       model_provider
model_providers       notify                 profile
profiles              otel
experimental_realtime_webrtc_call_base_url
experimental_realtime_ws_base_url
```

部分功能、代理、凭据环境和权限切换快捷键还会被单独限制。看到忽略警告时，不要直接把仓库里的目标地址、命令或密钥配置复制到用户层。先核验来源与用途。

### 19.6 Hooks 的新旧边界

本版定义含 `PreModelRequest`、`PostModelRequest`，也包含 `SessionStart`、`SessionEnd`、`UserPromptSubmit`、`PreToolUse`、`PostToolUse`、`PermissionRequest`、`PreCompact`、`PostCompact`、`Stop`、`SubagentStart`、`SubagentStop` 和 `Interrupt`。不同事件可用的动作和输出有差异。先对照配置表和实际客户端，再建立来源信任。`onFailure` 有 `continue` 和 `block` 取值时，先用无副作用的样例验证错误处理。管理员可以要求只运行受管 Hooks，普通配置无法取消该要求。

## 20. requirements.toml 管理员约束索引

下列 51 个顶层键属于组织策略，和普通用户配置分开读取。Windows 系统位置是 `%ProgramData%\OpenAI\Codex\requirements.toml`，Unix 是 `/etc/codex/requirements.toml`；云端、设备管理与系统层可共同形成约束。普通用户配置和 CLI 参数无法绕过这些约束。

第二列是源码类型，`Option` 表明该字段可省略，不是要求在 TOML 里写出 Rust 类型。

| 管理键 | 0.180.0 类型 | 用途 |
|---|---|---|
| `gateway` | `Option<Box<GatewayRequirementsToml>>` | 组织网关及其管理配置。 |
| `config_server` | `Option<ConfigServer>` | 受管配置服务器。 |
| `allowed_login_methods` | `Option<Vec<ForcedLoginMethod>>` | 允许登录方式 |
| `allowed_chatgpt_workspaces` | `Option<Vec<String>>` | 允许 workspace |
| `cli_auth_credentials_store` | `Option<AuthCredentialsStoreMode>` | file/keyring/auto 凭据后端，未配置默认 file，不保证存在 auth.json。 |
| `chatgpt_base_url` | `Option<String>` | ChatGPT 请求基址，与 OpenAI API provider 基址分开。 |
| `sqlite_home` | `Option<AbsolutePathBuf>` | SQLite 状态位置，默认 CODEX_SQLITE_HOME 或 CODEX_HOME。 |
| `unsafe_enforce_sqlite_journal_mode` | `Option<bool>` | 强制 SQLite 日志模式，涉及存储环境，勿用作通用性能配置。 |
| `log_dir` | `Option<AbsolutePathBuf>` | 日志目录，默认 $CODEX_HOME/log，显式设置还会启用 TUI 文本日志。 |
| `model_catalog_json` | `Option<AbsolutePathBuf>` | 启动时加载模型目录 JSON，线程内覆盖不会重新加载。 |
| `model_provider` | `Option<String>` | 选择 provider ID，须对应内置或自定义 provider。 |
| `allowed_model_providers` | `Option<Vec<String>>` | 允许的 Provider ID，可能和其他受管来源共同限定可用范围。 |
| `model_providers` | `Option<HashMap<String, ModelProviderInfo>>` | 受管的服务商定义。 |
| `check_for_update_on_startup` | `Option<bool>` | 启动检查升级，默认 true，集中管理升级时可关闭。 |
| `allow_login_shell` | `Option<bool>` | 允许 shell 工具请求 login shell，未设时默认允许。 |
| `feedback` | `Option<FeedbackConfigToml>` | 反馈收集开关，默认启用。 |
| `allowed_approval_policies` | `Option<Vec<AskForApproval>>` | 允许的审批策略 |
| `allowed_approvals_reviewers` | `Option<Vec<ApprovalsReviewer>>` | 允许的审批审核者 |
| `allowed_sandbox_modes` | `Option<Vec<SandboxModeRequirement>>` | 旧沙箱允许集合 |
| `allowed_permission_profiles` | `Option<BTreeMap<String, bool>>` | 允许的权限 profile 映射 |
| `default_permissions` | `Option<String>` | 选择内置 :workspace/:read-only 等或命名权限 profile。 |
| `remote_sandbox_config` | `Option<Vec<RemoteSandboxConfigToml>>` | 按 hostname_patterns 约束远端 sandbox |
| `allowed_web_search_modes` | `Option<Vec<WebSearchModeRequirement>>` | 允许搜索模式 |
| `allow_managed_hooks_only` | `Option<bool>` | 只执行受管理来源 Hooks |
| `allow_browser_and_computer_use` | `Option<bool>` | 浏览器与桌面操作总约束 |
| `allow_appshots` | `Option<bool>` | 允许窗口截图上下文 |
| `allow_local` | `Option<bool>` | 是否允许本地工作。 |
| `allow_remote_control` | `Option<bool>` | 允许 Remote control |
| `computer_use` | `Option<ComputerUseRequirementsToml>` | 按 macOS bundle ID、Windows AUMID/EXE 控制桌面应用访问。 |
| `browser_use` | `Option<BrowserUseRequirementsToml>` | 按 origin 控制浏览器访问、上传下载及 CDP 权限。 |
| `in_app_browser` | `Option<InAppBrowserRequirementsToml>` | 内置浏览器域名与请求约束 |
| `windows` | `Option<WindowsRequirementsToml>` | 受管的 Windows 执行与沙箱实现约束。 |
| `features` | `Option<FeatureRequirementsToml>` | 功能约束，旧名 feature_requirements。 |
| `hooks` | `Option<ManagedHooksRequirementsToml>` | 生命周期 Hook 和信任状态，执行需符合来源信任规则。 |
| `mcp_servers` | `Option<BTreeMap<String, McpServerRequirement>>` | 外部 MCP 服务、OAuth、工具白名单、超时与工具审批。 |
| `plugins` | `Option<BTreeMap<String, PluginRequirementsToml>>` | 单插件及其 MCP 服务启用和工具策略。 |
| `workspace_announcements` | `Option<Vec<WorkspaceAnnouncementToml>>` | 组织下发的工作区公告。 |
| `marketplaces` | `Option<MarketplaceRequirementsToml>` | 插件市场来源与同步元数据，通常通过 plugin marketplace 管理。 |
| `otel` | `Option<Box<OtelRequirementsToml>>` | 受管理的遥测配置及导出约束。 |
| `apps` | `Option<AppsRequirementsToml>` | Apps/连接器的默认策略、单应用和单工具策略。 |
| `rules` | `Option<RequirementsExecPolicyToml>` | 受管理命令执行规则 |
| `enforce_residency` | `Option<ResidencyRequirement>` | 数据驻留要求 |
| `network_proxy` | `Option<NetworkRequirementsToml>` | 网络代理限制，兼容旧名称 experimental_network。 |
| `application` | `Option<ApplicationRequirementsToml>` | 应用可访问集合 |
| `workload_grants` | `Option<Arc<serde_json::Value>>` | 受管的工作负载授权信息。 |
| `permissions` | `Option<PermissionsRequirementsToml>` | 命名权限 profile，含继承、文件系统、网络与工作区根。 |
| `auto_review` | `Option<AutoReviewRequirementsToml>` | 自动审核的模型范围及相关管理约束。 |
| `models` | `Option<ModelsRequirementsToml>` | 新线程模型、推理强度与服务档位的受管选择。 |
| `additional_developer_instructions` | `Option<String>` | 附加管理指令 |
| `guardian_policy_config` | `Option<String>` | 管理审核策略 |
| `guardian_extra_policy` | `Option<String>` | 附加管理审核策略 |

## 资料与复核方法

- OpenAI 发布说明　[0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0)、[0.177.3](https://github.com/openai/codex/releases/tag/rust-v0.177.3)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[配置字段定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)、[功能开关](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/features/src/lib.rs)、[随包模型目录](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/models-manager/models.json)、[管理约束](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/config/src/config_requirements.rs)
- [配置加载与优先级](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/config/src/loader/mod.rs)、[独立 profile 测试](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/config/src/loader/layer_selection_tests.rs)、[非交互审批提示](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/approval_warning.rs)。
- 命令行位置和作用范围看 [第 06 篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)。后续升级沿用本版的核对方法，先对比同标签下的 `properties`、`definitions` 和开关注册表，再以目标机器的实际帮助校准。
