---
title: "第 07 篇：Codex 当前常用功能与进阶工作流手册"
slug: "ai-agent-codex-codex-1c9633e1"
summary: "核对 0.180.0 的 15 项模型目录，解释 GPT-6.3 Astra、持续模式、侧聊、分叉、工作树与子代理。用分页故障和可验证的 PowerShell 结构化报告串起完整开发流程。"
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
  - "IDE"
  - "OpenAI官方"
  - "功能手册"
status: "published"
sortOrder: 70
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf80"
originalSlug: "ai-agent-codex-codex-1c9633e1"
originalStatus: "published"
publishedAt: "2026-06-04T13:41:34.296Z"
updatedAt: "2026-11-17T15:01:25.234Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 07 篇：Codex 当前常用功能与进阶工作流手册

> 2026-12-23 更新。以 Codex CLI 0.180.0 和 OpenAI 产品说明为准。模型目录、账号权益、工作区要求和线程实际状态分别核对。

[[toc]]

日常开发最常见的失误，是在一个没有复现步骤的任务里不断提高推理强度，或者在两个会话里同时改同一份文件。先明确目标、产物、验证和停止条件，工具的选择就简单多了。

## 1. 从任务选工作方式

| 任务 | 从哪里开始 | 用什么证明完成 |
|---|---|---|
| 看懂陌生项目 | CLI 只读、`/status`、`/pwd` | 指出入口、调用链、验证命令及实际文件位置 |
| 修一个局部故障 | IDE 选区与文件上下文 | 复现输入、修复前后结果和回归测试 |
| 比较两种实现 | 侧聊先分析，有必要再分叉或建 worktree | 两个方案有相同基线、相同验收用例和明确取舍 |
| 多目录重构 | 规划后拆分读写范围，长任务可用目标或持续模式 | 受影响接口、兼容性、验证清单和回退方式 |
| 等待远端任务 | 已获授权的 Cloud、远程主机或支持任务的 MCP | 有明确的任务标识、最终状态和可核实的输出 |
| 审查待合并代码 | `codex review`、App 差异审阅、手工 Git 对照 | 每条结论有触发条件、影响和具体位置 |
| 要给程序消费结果 | `codex exec --json` 与最终结构化输出 | 进程退出、事件终态、数据结构和业务断言分别通过 |

如果要查每一个参数的位置，直接去 [第 06 篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)。下面重点讲同一条任务中怎样衔接这些能力。

## 2. 先核对当前线程，再决定是否切模型

### 2.1 为什么别人的默认模型和我的不同

- 0.171.0 把 GPT-6.2 Sol 和 Astra 放进目录，当时选择 Sol 作为目录默认。
- 0.177.3 将随包目录默认更新为 GPT-6.3 Astra。0.178.0 又明确了符合条件的消费和商业账号在没有配置模型时的新会话行为。`Try in this thread` 可以在本线程试用，不改变保存的默认选择。
- OpenAI 在 [GPT-6.3 Astra 发布说明](https://openai.com/index/introducing-gpt-6-3-astra/)中介绍了编程、视觉任务、音视频理解及持续模式。功能会按入口与账号开放，工作区管理员还可管理起始模型、强度、速度和 Fast Mode。
- 遇到组织设置时，先看强制要求，再看工作区起始默认，最后查个人起始选择。起始默认值本身不会授予模型权限。恢复已有线程时还可能继续沿用原来的模型或 Provider。

在 CLI 里先查 `/model` 和 `/status`。在终端外执行下列命令只看客户端附带的模型元数据，适合排查旧版文章和机器差异。

```powershell
$catalog = codex debug models --bundled | Out-String | ConvertFrom-Json
$catalog.models | Sort-Object priority |
  Select-Object slug, visibility, default_reasoning_level, context_window, max_context_window
```

### 2.2 0.180.0 的 15 项随包目录

以下字段按优先级排列，逐项对照 Windows x64 包输出和[该版本的 models.json](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/models-manager/models.json)。包含 12 个列表条目和 3 个隐藏条目。列出隐藏项是为了识别诊断结果，日常开发从账号能选的模型中选择。

| 模型 ID | 目录角色 | 默认强度 | 可选强度 | 窗口 / 上限（token） |
|---|---|---|---|---|
| `gpt-6.3-astra` | 新目录默认，支持持续模式的条目 | low | low / medium / high / xhigh / max / ultra / persistent | 272000 / 872000 |
| `gpt-6.2-sol` | 日常开发和多步编程 | low | low / medium / high / xhigh / max / ultra | 500000 / 872000 |
| `gpt-6.2-astra` | 上一代复杂任务模型 | low | low / medium / high / xhigh / max / ultra | 272000 / 872000 |
| `gpt-6.1-terra` | 视觉理解和计算机操作相关任务 | low | low / medium / high / xhigh / max / ultra | 500000 / 872000 |
| `gpt-6.1-sol` | 上一代日常编码模型 | low | low / medium / high / xhigh / max / ultra | 500000 / 872000 |
| `gpt-6-astra` | 上一代复杂任务模型 | low | low / medium / high / xhigh / max / ultra | 272000 / 872000 |
| `gpt-6-sol` | 旧版编码与通用任务 | medium | low / medium / high / xhigh / max / ultra | 272000 / 872000 |
| `gpt-6-luna` | 较轻量任务 | medium | low / medium / high / xhigh / max | 272000 / 872000 |
| `gpt-5.6-sol` | 旧版编码与通用任务 | low | low / medium / high / xhigh / max / ultra | 272000 / 872000 |
| `gpt-5.6-terra` | 旧版平衡模型 | medium | low / medium / high / xhigh / max / ultra | 272000 / 872000 |
| `gpt-5.6-luna` | 旧版轻量模型 | medium | low / medium / high / xhigh / max | 272000 / 872000 |
| `gpt-daybreak-blue-latest` | 隐藏，限定访问的专项条目 | low | low / medium / high / xhigh / max / ultra | 272000 / 872000 |
| `gpt-daybreak-red-latest` | 隐藏，限定访问的专项条目 | medium | low / medium / high / xhigh / max / ultra | 372000 / 372000 |
| `gpt-5.5` | 旧版编码模型 | medium | low / medium / high / xhigh | 272000 / 272000 |
| `codex-auto-review` | 隐藏，审批审核器专用 | medium | low / medium / high / xhigh / max | 272000 / 872000 |

### 2.3 选强度时先看瓶颈

| 观察到的问题 | 先尝试 | 怎么评估 |
|---|---|---|
| 改一行文案，回答太长 | 缩小输出要求或降低 `--verbosity` | 文件与实际文案对得上，回复能快速读完 |
| 接口时序难以复现 | 提供时间线和最小用例，再试支持的较高 `--effort` | 能说明触发条件、旧结果、修复及反例 |
| 多模块需要独立调查 | 分清每个模块的只读问题，必要时使用可用子代理 | 各自提供独立证据，主线程汇总冲突 |
| 大段日志吞掉上下文 | 先筛选首个错误、相关调用和环境摘要 | 留出工具输出及回答的空间 |
| 一轮工作本身很长 | 明确完成标准、资源预算、不可跨越的边界，再评估持续模式 | 能分阶段复核，而不是靠运行时长判断 |

`low` 到 `max` 的可用档位按模型而异。目录对 `ultra` 的说明包含自动任务委派，实际仍受宿主和任务指令限制。`persistent` 在这个版本的目录中只列在 `gpt-6.3-astra` 下，适用于持续推进同一项工作。不要假定它能绕过授权、无限使用额度或保证跑满某个时长。

**窗口与上限是两列不同的数据。** 例如 6.2 Sol 的目录窗口为 500000，6.3 Astra 为 272000，两者上限均为 872000。所选后端、服务数据和预留空间都会影响当次使用。手写一个更大的 `model_context_window` 不能扩展远端能力。先用 `/status` 看这次会话，再决定是否需要改变输入策略。

## 3. 一个完整例子，定位“分类切换后显示空列表”

### 3.1 先准备一个能被证伪的判断

假设全部文章有四页，分类 A 只有一页。当用户在第 4 页切到 A，界面仍请求第 4 页。让 Codex 先证明是哪一层传错了值。

```text
目标：解释切换分类后列表为空的原因。先只读，定位前端页码状态、
筛选变化回调、请求封装和后端分页查询，给出实际文件与函数名。
假设：分类变化触发了请求，但页码尚未重置。
请同时找出会推翻这个假设的证据。不要修改代码，不要访问线上数据。
```

如果请求发出前就已是 1，继续查服务端过滤、异步响应覆盖和空结果渲染。此时把推理强度调高也无法替代缺失的请求数据。提供样例时用脱敏请求和模拟响应。

### 3.2 再决定是侧聊、分叉还是单独工作树

| 操作 | 适合做什么 | 应留意的状态 |
|---|---|---|
| `/side`、`/btw` | 临时询问分页库行为、比较状态管理方案 | 需要落实的决定明确带回主线程，别假设对方自动继承 |
| `/fork`、`codex fork` | 在已有上下文上尝试另一条分析路线 | 线程分开，文件工作区可能相同 |
| `/worktree`、`codex --worktree` | 两个实现要真正落到两处文件目录 | 基线、分支、依赖和验证结果分别记录 |
| `/agents` | 在任务中心切换线程、找归档和查看进度 | 当前显示的线程不一定是实际产生改动的线程 |
| `/subagents` | 核对同一任务中子代理的分工与结论 | 任务是否委派还受模型、宿主与指令限制 |
| `codex queue` | 为明确的线程追加稍后执行的事项 | 已排队、已恢复、已执行、已通过验证是四种不同状态 |

0.180.0 允许任务运行中切换会话、按名称或 ID 恢复对话、打开设置。分栏里的文件链接可以来自不同对话。打开链接后先看工作树路径，避免编辑了另一份同名文件。

### 3.3 如何分工，何时回到串行

把前端回调和后端查询分成两个只读问题，让每份结果都回答“证据在哪一行、实际值是多少、还有哪些无法确定的点”。主线程对照同一组输入。如果问题只在前端，就由一个写入者改组件和对应测试，不顺便改后端。跨端接口变更需先确定契约，再按依赖顺序落地。写库、提交和部署由明确的负责人按验证结果顺序处理。

常规子代理设置可以看 `[agents] enabled`。旧的 `features.multi_agent` 已标弃用。0.180.0 的 `--subagents`、`--no-subagents` 用于本地新建的 exec 提示。`features.multi_agent_v2` 开启时可能优先，`agents.max_depth` 的 V1 限制也不能套给 V2。用具体的授权和文件范围约束任务，不能仅靠配置猜测工具是否实际使用。

### 3.4 交付要求应包含反例

```text
只修改拥有分页状态的业务组件和对应测试。切换分类时在请求前回到第 1 页，
同一分类内的正常翻页应保留目标页码。检查是否出现重复请求或旧响应覆盖。
把这三类场景写成测试，列出实际命令和结果。保留其他工作树变化，
未经请求不提交、不推送、不访问生产环境。若需要修改公共表格，先说明依赖。
```

看到“已修复”时，继续看具体证据。主流程能否从 4 回到 1，同分类切页能否从 1 到 2，响应倒序到达时界面能否保持最后一次选择。这三项逐条判断，避免修好一个场景又破坏另一种行为。

## 4. 规划、目标、持续模式和定时任务

| 入口 | 适用问题 | 一个好用的结束条件 |
|---|---|---|
| `/plan` | 动手前明确路线、影响面和验证方法 | 已列风险、依赖、备选方案和待确认点 |
| `/goal` | 长线程需要持续对照目标 | 每个验收项都有证据或明确的阻塞原因 |
| `/persistent` | 单次请求确实需要更长时间分析、尝试和验证 | 约定的检查通过，达到预算，或出现必须由人决定的问题 |
| Scheduled tasks | 周期性检查、固定时间汇总，入口与执行环境需支持 | 每次独立输出有日期的结果，无新增变化时按约定处理 |

支持的 0.178.0 及后续终端可以先单独输入 `/goal`，再发送任务。在支持持续模式的聊天中，通过 `/persistent` 切换，按提示使用 Tab 引导当前回合。Tab 在斜杠参数补全等上下文里另有含义。缺少入口时检查模型、客户端和组织策略。

### 一份有停止条件的长任务说明

```text
交付：列出所有调用分页封装的业务页面，并修复已经复现的那一个。
证据：每个发现写明文件、触发条件、实际与预期。只对目标页加回归测试。
边界：不升级依赖，不操作远程仓库，不触碰数据库，不改已有的无关差异。
停止：修复和测试均通过即结束。遇到必须改公共 API、需要外部授权
或现有工具无法复现时，保留证据，说明需要决定什么。
```

长任务中如需补充“不要继续改公共组件”，尽快发给正在执行的线程并核实已接收。排队适合后续独立事项，时效要求高的约束不能只留在侧聊或下一轮。

## 5. 上下文管理和可恢复交接

1. 只是输出太长，先折叠已完成活动，或用 `/copy`、`/raw` 和搜索查看关键内容。`tui.collapse_turn_details` 只改变阅读体验。
2. 想知道为什么走到这一步，用 `/recap`。需要减少历史占用时，先保存已经确认的约束，再使用 `/compact`。0.180.0 回合前的自动压缩还会计入即将发送的文本。
3. 上下文跨度太大，记录工作树、提交、目标文件、已运行的命令、未完成项和下一步。另开线程时只给相关部分。
4. 断线后先看实际 Git 差异和业务状态，再用 `codex resume`。Cloud 重连后检查已确认消息、草稿和排队内容，不重复发可能产生副作用的请求。
5. `/export` 用于导出会话 Markdown。0.180.0 修复了历史部分加载时可能漏掉消息的问题。导出仍可能含敏感细节，不能直接当公开材料。

## 6. 把执行结果接给程序

### 6.1 先分清三种输出

| 需要的产物 | 使用方式 | 不能用来证明什么 |
|---|---|---|
| 人阅读的最终消息 | `-o report.md` | 无法还原全部工具执行过程 |
| 逐项事件 | `--json` 并保存标准输出 | 最后一个工具事件不代表本轮全部成功 |
| 有约束的业务数据 | 普通 `exec --output-schema report.schema.json` 加 `-o report.json` | 结构通过不代表结论真实，需用仓库事实再核对 |

### 6.2 一份最小的只读报告

先在测试仓库准备 `report.schema.json`。这里只要求列出结论、证据和不确定项，不允许返回未约定的键。文件名可自行调整。

```json
{
  "type": "object",
  "properties": {
    "summary": { "type": "string" },
    "evidence": { "type": "array", "items": { "type": "string" } },
    "unknowns": { "type": "array", "items": { "type": "string" } }
  },
  "required": ["summary", "evidence", "unknowns"],
  "additionalProperties": false
}
```

下面适用于 PowerShell 7，使用临时结果目录，避免覆盖上次的文件。实际调用模型前须确认仓库和登录允许用于该任务。若希望整个会话严格限制外部访问，还要独立管理工具、MCP 和服务策略。

```powershell
$reportDir = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $reportDir -ErrorAction Stop | Out-Null
$eventFile = Join-Path $reportDir 'events.jsonl'
$replyFile = Join-Path $reportDir 'report.json'
$schemaFile = (Resolve-Path -LiteralPath './report.schema.json' -ErrorAction Stop).Path
$cliArgs = @(
  'exec', '--sandbox', 'read-only', '--web-search', 'disabled',
  '--no-read-memories', '--json', '--output-schema', $schemaFile,
  '-o', $replyFile, '只读查找分页重置逻辑，列出文件和证据。未核实的内容列入 unknowns。'
)
codex @cliArgs > $eventFile
$code = $LASTEXITCODE
if ($code -ne 0) { throw "执行失败，退出码 $code，请检查 $eventFile" }

$finished = $false
foreach ($line in [IO.File]::ReadLines($eventFile)) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $eventItem = ConvertFrom-Json -InputObject $line -ErrorAction Stop
  if ($eventItem.type -in @('error', 'turn.failed')) { throw '执行事件报告失败' }
  if ($eventItem.type -eq 'turn.started') { $finished = $false }
  if ($eventItem.type -eq 'turn.completed') { $finished = $true }
}
if (-not $finished) { throw '没有收到回合完成事件' }
$raw = Get-Content -LiteralPath $replyFile -Raw -Encoding utf8 -ErrorAction Stop
if (-not (Test-Json -Json $raw -SchemaFile $schemaFile -ErrorAction Stop)) {
  throw '最终回复与报告结构不符'
}
$report = ConvertFrom-Json -InputObject $raw
if ($report.evidence.Count -eq 0) { throw '没有可复查的证据' }
$report
```

示例处理一次有限的只读请求。实际 CI 还要设任务超时、保留失败日志并限制可见范围。`thread.started` 的 `thread_id` 可用于明确恢复。遇到未知事件时不要把整条事件误当作最终答案。`turn.completed` 只说明回合结束，模型仍可能报告材料不足，继续检查 `unknowns` 和具体文件。

### 6.3 审查命令怎么选

```powershell
codex review --uncommitted --effort high
codex exec review --base main --json
```

第一条面向当前未提交变更，第二条相对指定基准输出事件。只想按业务结构得到报告，使用上面的普通 exec。不要给 `exec review` 加 `--output-schema`，也不要把 `--base` 与 `--uncommitted` 或自定义位置提示混用。

## 7. 从项目规范到技能、插件与 Hooks

| 需求 | 合适的载体 | 一条具体建议 |
|---|---|---|
| 每次都要遵循的仓库约定 | `AGENTS.md` | 写清测试目录、不得改的公共组件和交付证据 |
| 个人或项目可复用的操作步骤 | Skill | 把“定位、最小修改、验证、交接”写成可复用流程，按需附参考资料 |
| 安装和分发一组能力 | Plugin | 核对来源、组件与角色权限，区分 Available 和 Installed |
| 调用外部工具或读业务数据 | MCP、应用连接器 | 只开放需要的动作和资源。能列出工具不等于已取得业务权限 |
| 对确定的生命周期事件执行检查 | Hook | 核验来源、触发条件、失败策略和执行时间，用无副作用样例验收 |
| 在不同场景复用一套参数 | 独立 profile | 开发、只读审查、批处理各自明确允许的动作 |

0.173.0 支持符合条件的同步命令或 MCP 工具 Hook 使用 `onFailure = 'block'`。失败的 `PreToolUse` 检查可以阻止调用。先确保检查本身可靠，并设计不可用时的处理方式。0.175.0 起插件可在 `plugin.json` 声明 Hooks，仍要遵守信任和审批。

**MCP 启动、连接和执行分开看。** 有工具缓存的可选 STDIO 服务可能首次调用才启动。符合条件的本地连接还能被共享。0.180.0 支持跟踪返回任务的长调用，进度不是完成凭证。查 `startup_timeout_sec` 与 `tool_timeout_sec` 时区分启动和调用。审核是否应该 `required = true`，并按服务实际名称设置 `enabled_tools` 和 `disabled_tools`。能查资料不需要同时授予修改权限。

## 8. 成本、审批和敏感材料

- ChatGPT 登录下，套餐、模型、强度、速度、工具、上下文和执行位置都会影响可用量。已获得统一体验的账号可从 Settings → Usage 核对共享额度与重置时间。API Key 会话单独计费，不能用 ChatGPT 剩余额度推算 API 余额。
- OpenAI 帮助中心说明，使用 ChatGPT 登录时自动审核的安全检查本身不占套餐额度。实际执行任务仍会消耗用量。自动审核不会取消工作区策略，也不会替代全部审批。
- 0.176.0 曾调整为默认把请求交给本人。0.180.0 对符合条件的 `workspace-write` 会话改为默认自动审核。想手工决定的交互会话，核对 `approval_policy = 'on-request'` 和 `approvals_reviewer = 'user'`，并检查生效策略。
- 支持 GPT-6.3 Astra 音视频理解的客户端可以分析脱敏录屏。给出明确时间点，要求逐项说明画面变化、声音线索和不确定之处，重要结论仍要回到原片核实。CLI 的 `--image` 是图片入口，不能由此推断接受视频路径。

## 9. 继续查阅

- [OpenAI 帮助中心的 Codex 使用、Cloud 资格和管理设置](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)、[ChatGPT 发布记录](https://help.openai.com/en/articles/6825453-chatgpt-release-notes)、[插件使用与角色授权](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt-and-codex)。
- [事件类型](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/exec_events.rs)、[输出与审查校验](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/lib.rs)。
- OpenAI 发布说明　[0.171.0](https://github.com/openai/codex/releases/tag/rust-v0.171.0)、[0.172.0](https://github.com/openai/codex/releases/tag/rust-v0.172.0)、[0.173.0](https://github.com/openai/codex/releases/tag/rust-v0.173.0)、[0.175.0](https://github.com/openai/codex/releases/tag/rust-v0.175.0)、[0.176.0](https://github.com/openai/codex/releases/tag/rust-v0.176.0)、[0.177.3](https://github.com/openai/codex/releases/tag/rust-v0.177.3)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[随包模型目录](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/models-manager/models.json)、[终端斜杠命令](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)
- 参数和配置看 [第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）](/console/articles/ai-agent-codex-codex-edeadb5e) 与 [第 06 篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)。协作和桌面端看 [第 05 篇：Codex CLI、插件、App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17) 与 [第 08 篇：Codex 桌面 App 当前功能与 Windows 实战](/console/articles/ai-agent-codex-desktop-app-windows-workflow-20260726)。逐版迁移看 [第 09 篇：Codex 近期功能雷达与三端快速上手](/console/articles/ai-agent-codex-current-feature-radar-20260913)。
