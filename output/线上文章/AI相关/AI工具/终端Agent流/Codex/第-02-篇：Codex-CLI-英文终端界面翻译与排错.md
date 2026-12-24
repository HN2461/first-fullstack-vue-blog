---
title: "第 02 篇：Codex CLI 英文终端界面翻译与排错"
slug: "ai-agent-codex-codex-cli-64e9fd24"
summary: "把终端提示按启动、配置、审批、模型、MCP 和会话恢复分类，用英文关键词定位故障，补充 0.180.0 自动审核、任务进度、错误码和脱敏诊断单。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "CLI"
  - "Codex"
  - "排错"
  - "终端界面"
  - "英文提示"
status: "published"
sortOrder: 20
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf50"
originalSlug: "ai-agent-codex-codex-cli-64e9fd24"
originalStatus: "published"
publishedAt: "2026-06-04T13:38:33.774Z"
updatedAt: "2026-11-17T15:01:25.324Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 02 篇：Codex CLI 英文终端界面翻译与排错

> 2026-12-23 更新。适用于 Codex CLI 0.180.0。先看错误发生在哪一步，再查对应词条。示意图帮助识别信息，具体菜单按终端、账号与工作区策略显示。

[[toc]]

## 先看出错的位置

| 什么时候卡住 | 先看哪里 | 能回答什么 |
|---|---|---|
| PowerShell 直接报错，Codex 还没启动 | `Get-Command codex -All`、`codex --version` | 终端实际执行了什么 |
| 帮助能打开，带参数就退出 | `codex exec --help` 或相应子命令的帮助 | 当前版本能否解析，参数属于哪一级 |
| 一启动就提示未知配置 | 启动错误中的文件、行号和 `--strict-config` | 键名、表层级或版本是否错了 |
| 已有会话，但模型或目录不对 | `/status`、`/pwd`、`/debug-config` | 所选线程、工作目录、配置来源 |
| 模型能回复，执行动作失败 | `/permissions`、`/warnings`、`/mcp verbose` | 失败来自本地命令、审批、还是外部工具 |
| 任务仍在跑，终端切换了页面 | `/agents`、`/ps` 和对应线程 | 哪个线程仍在执行，是否还有后台终端 |

斜杠命令在 Codex 输入框里使用。遇到服务断连，0.180.0 源码列出的本地可处理命令为 `/warnings`、`/config`、`/rc`、`/feedback`、`/quit` 和 `/exit`，具体入口还有平台和策略限制。此时先查保留的警告，再从另一个普通终端运行诊断。

### 本轮新增的英文提示

以实际客户端为准。表中也包含帮助里的概念词，屏幕文案可能略有不同。

| 英文 | 中文含义 | 怎么处理 |
|---|---|---|
| `Try in this thread` | 在本线程试用模型 | 适合临时验证，另查新会话的默认模型 |
| `Approval policy` / `Approvals reviewer` | 发起审批的条件 / 接收审批的对象 | `on-request` 只回答前一个问题，后者还要查 `user` 或 `auto_review` |
| `Auto-review denied` | 自动审核拒绝了这项操作 | 核对目标、范围和副作用，能缩小范围就先缩小。`/approve` 在支持时只允许重试最近被拒动作一次 |
| `Persistent mode` | 持续工作模式 | 先说交付标准、停止条件和禁做事项，再在支持的线程看 `/persistent` |
| `Side conversation` / `Split view` | 侧聊 / 分栏 | 检查当前焦点和路径，别把补充指令发进错误对话 |
| `Pinned` / `Unread results` | 已固定 / 有未读结果 | 固定任务只便于找到，点回任务核实结果和验证记录 |
| `Warning` / `Error` | 警告 / 错误 | 0.178.0 起 `exec --json` 细化警告和工具事件，脚本也要检查终态及退出码 |
| `Task progress` | 长任务进度 | 0.180.0 能跟踪返回任务的 MCP 工具，仍需等待最终结果 |
| `Reasoning summary` / `Verbosity` | 推理摘要偏好 / 回答详略 | 和推理强度分别设置，不能据此获取完整内部推理 |
| `Spending limit` / `Reset` | 支出上限 / 重置时间 | 支持的 Provider 或网关可显示月支出，70% 和 85% 是提醒阈值，额度以账户账单为准 |

### 从注册信息到连通性

| 英文 / 提示 | 应怎样理解 | 下一步 |
|---|---|---|
| Sessions → Model providers | 选择新会话默认使用的 Provider | 旧线程会保留自己的 Provider，在目标线程中再次核对状态 |
| Sign in another way | API key、云 Provider 等登录入口集中在这里 | 按实际认证来源选择，不能把 ChatGPT 登录和网关 OAuth 当成一份凭据 |
| Collapse turn details | 折叠已经完成的活动，保留答案和可搜索的工具输出 | 适合长任务阅读，它不会压缩模型上下文 |
| Unread results | 会话有尚未查看的结果 | 回到对应任务看结果，不能据此判断测试已经通过 |
| Side conversation / tabs | 主线程旁的独立侧聊 | 0.180.0 Windows 独立环境中 `tui_workspace` 已显示 stable / true，实际界面仍受终端布局和策略影响 |
| Clear context and implement | 把批准的计划交给新的上下文实施 | 0.169 修复完整计划传递，交接失败时保留当前会话 |
| Project trust / --trust | 是否加载并信任项目配置与 MCP | 先审阅仓库配置，workspace-write 不会自动建立信任 |

连接失败时，0.166.0 起可以缩小诊断范围：

```powershell
codex doctor --network-only --summary
```

它检查配置、网络环境、Provider HTTP 和 Responses WebSocket。网络诊断通过后，模型授权、额度、MCP OAuth 或具体项目命令仍可能分别失败，应按错误所在层继续检查。

0.169 的 `/feedback` 报告编辑器支持 `Ctrl+S` 保存本地诊断 ZIP，即使上传被禁用也可保存。对外提供前检查日志中的项目路径、命令和上下文。这里记录的是官方行为及本机帮助，本轮没有实际发送反馈或打开终端界面。

依据：[0.166.0](https://github.com/openai/codex/releases/tag/rust-v0.166.0)、[0.168.0](https://github.com/openai/codex/releases/tag/rust-v0.168.0)、[0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0)。

## 先用一张文字图，把阅读顺序固定下来

先从当前目录和模型读到具体错误。

```mermaid
flowchart TD
  A["Codex CLI 英文界面"] --> B["第一步：看我在哪<br/>model / cwd / sandbox / approval"]
  A --> C["第二步：看它活没活<br/>enabled / connected / failed / disabled"]
  A --> D["第三步：看它从哪来<br/>CLI / config / MCP / plugin / skill"]
  A --> E["第四步：看下一步动作<br/>enable / configure / retry / review / diff"]
```

这 4 步比逐字翻译更重要。
终端界面不是英语考试，它是在告诉你当前会话能做什么、不能做什么、为什么失败。

---

## 1. CLI 首页：先确认自己在哪

Codex 首页可以用这张文字图理解：

```mermaid
flowchart LR
  A["Codex CLI 首页"] --> B["Model<br/>当前模型"]
  A --> C["Directory / cwd<br/>当前工作目录"]
  A --> D["Hints<br/>输入 / 看命令、附加上下文、粘贴内容"]
  A --> E["Prompt box<br/>输入开发任务"]
```

这一屏最重要的不是欢迎语，而是 4 个信号：

1. `model`：当前这轮会话用哪个模型
2. `directory` / `cwd`：Codex 正在哪个项目里工作
3. `hints`：告诉你可以输入 `/`、附加上下文、粘贴内容
4. 输入框：你接下来给的是“开发任务”，不是普通闲聊

判断法：

1. 如果目录不对，先退出，切到正确仓库再进
2. 如果模型不对，先用 `/model` 改
3. 如果你还没让它读项目，不要直接让它改文件
4. 如果当前环境是 WSL / Windows 混用，先确认路径是不是同一套

---

## 2. `/model`：模型和推理强度不是一回事

`/model` 页面一般解决两个问题：

1. 这轮用哪个模型
2. 如果当前模型支持，推理强度怎么调

```mermaid
flowchart TD
  A["/model"] --> B["Model<br/>用哪颗脑子"]
  A --> C["Reasoning effort<br/>这轮投入多少思考"]
  B --> D["复杂代码 / 大范围重构<br/>优先更强模型"]
  B --> E["小文案 / 小样式 / 快速问答<br/>默认或轻量模型"]
  C --> F["low / medium<br/>快，但不适合复杂判断"]
  C --> G["high / xhigh<br/>慢一些，适合深读、排错、重构"]
```

主人记住这句就够：

1. 模型决定能力底座
2. 推理强度决定这轮任务投入多少思考
3. 两者都要跟任务复杂度匹配

不要把文章里的某个模型名当长期固定答案。
官方模型、账号能力、第三方线路开放列表都会变，当前可用项以 `/model`、`/status` 和服务商后台为准。

---

## 3. `/permissions`：别把效率和安全混成一件事

权限页最容易被误读。
它不是“越开放越高级”，而是在回答：Codex 能不能动手、动手前要不要问你、能不能越过工作区。

```mermaid
flowchart TD
  A["/permissions"] --> B["Read Only<br/>只能读，适合分析、审查、规划"]
  A --> C["Workspace Write / Auto 类模式<br/>能改当前项目，高风险动作受控"]
  A --> D["Full Access / danger 类模式<br/>权限最大，只适合隔离环境"]
  C --> E["日常开发推荐<br/>先小范围放权，再看 diff"]
  D --> F["删除、移动、安装依赖、跨目录访问前<br/>必须确认风险"]
```

英文词速读：

| 英文 | 人话 |
|---|---|
| `Read Only` | 限制本地命令写入，仍要单独检查外部工具 |
| `workspace-write` | 可以写当前工作区 |
| `Full Access` | 权限很大，别在脏工作区里随便开 |
| `approval` | 哪些动作触发审批，接收者还要看审核设置 |
| `sandbox` | Codex 被限制在哪个范围内活动 |
| `trusted` | 项目配置有资格加载，实际权限单独核对 |
| `untrusted` | 这是项目 `trust_level` 的状态，不是可直接填写的审批策略；不受信任项目会跳过项目级 `.codex`、hooks 和 rules |

建议：

1. 新项目第一轮先只读
2. 小范围修改用工作区写权限
3. 删除、移动、安装依赖、联网、全局替换前认真看提示
4. Git worktree 只分开工作目录。它不能隔离宿主文件、网络和登录凭据，避免用 Full Access 处理陌生代码

---

## 4. Slash 菜单：先按来源分类，不要挨个背

`/` 菜单出来以后，先别慌。
它可以先分成 5 类：

```mermaid
flowchart LR
  A["/ 命令列表"] --> B["内置状态命令<br/>/status /model /permissions"]
  A --> C["改动与审查<br/>/diff /review"]
  A --> D["配置与诊断<br/>/init /debug-config /compact"]
  A --> E["扩展能力<br/>/mcp /plugins /skills"]
  A --> F["规划与环境<br/>/plan /apps /hooks"]
```

第一天真正高频的是：

| 命令 | 你要问自己的问题 |
|---|---|
| `/status` | 我当前在哪个模型、目录、权限、上下文里 |
| `/model` | 这轮任务的模型和推理强度合适吗 |
| `/permissions` | Codex 现在能不能改，改之前问不问 |
| `/diff` | 它到底改了哪些文件 |
| `/review` | 当前工作树有没有明显风险 |
| `/mcp` | 外部工具连上了吗 |
| `/plugins` | 能力从哪个插件来 |
| `/skills` | 现在有哪些工作套路可用 |
| `/debug-config` | 配置层级哪里覆盖了我 |
| `/plan` | 大任务先规划，不急着改 |

看到某个命令不知道来源时，别猜。
先用 `/plugins`、`/skills`、`/mcp` 反查。

---

## 5. `/status`：排错第一入口

官方文档里 `/status` 的作用很明确：查看当前会话配置和 token 使用情况。
实际排错时，它就是第一入口。

```mermaid
flowchart TD
  A["/status"] --> B["Model<br/>当前模型"]
  A --> C["Approval policy<br/>什么动作需要确认"]
  A --> D["Writable roots<br/>能写哪些目录"]
  A --> E["Context window<br/>上下文容量和使用情况"]
  A --> F["Session / account / config hints<br/>当前会话和配置线索"]
```

你觉得“不对劲”时，先看这些：

1. 当前模型和推理强度是不是对
2. 当前工作目录是不是目标仓库
3. `approval policy` 有没有挡住命令
4. `writable roots` 有没有包含你要改的目录
5. 上下文是不是快满了，需要 `/compact`
6. 当前账号、provider、config 是否和你预期一致

常见误判：

1. 你以为改了用户配置，其实项目配置覆盖了
2. 你以为在 Windows 路径，实际 agent 跑在 WSL
3. 你以为能写整个磁盘，其实只放开了当前工作区
4. 你以为模型不可用，其实是 provider 或模型名不匹配

---

## 6. `/debug-config`：配置不生效时先看它

如果你的问题是“我明明改了配置，但 Codex 没按我想的走”，比起盲改 `config.toml`，更应该看 `/debug-config`。

```mermaid
flowchart TD
  A["配置不生效"] --> B["/debug-config"]
  B --> C["User config<br/>用户级配置"]
  B --> D["Project config<br/>项目级配置"]
  B --> E["AGENTS.md / instructions<br/>项目规则"]
  B --> F["CLI flag / profile<br/>启动参数或 profile"]
  C --> G["看谁覆盖谁"]
  D --> G
  E --> G
  F --> G
```

重点不是“哪个文件最长”，而是谁最后生效。

常见问题：

1. `~/.codex/config.toml` 写了，但项目 `.codex/config.toml` 覆盖了
2. 你切了 profile，但当前会话不是用那个 profile 启动
3. AGENTS.md 里的说明会影响操作方式。它和 TOML 配置层分开检查
4. CLI 启动参数临时覆盖了文件配置

这类问题不要靠记忆排。
用 `/debug-config` 看实际链路。

---

## 7. `/mcp`：看外部工具活没活

MCP 不是“插件列表”。
它更像 Codex 接上的外部工具接口，比如浏览器、文档检索、GitHub、数据库、本地脚本等。

```mermaid
flowchart TD
  A["/mcp"] --> B["Server name<br/>工具服务名"]
  A --> C["Status<br/>connected / failed / disabled"]
  A --> D["Tools<br/>暴露了几个可调用工具"]
  A --> E["Auth / error<br/>是否缺授权或启动失败"]
  C --> F["connected = 可以考虑让 Codex 使用"]
  C --> G["failed = 先排连接，不要指望它自动工作"]
  D --> H["0 tools = 进程可能启动了，但没把能力交出来"]
```

状态词速读：

| 英文 | 人话 |
|---|---|
| `connected` | 已连接，还要检查工具清单和目标资源权限 |
| `failed` | 没连上，先排错 |
| `disabled` | 当前禁用 |
| `pending` | 正在连接中 |
| `needs-auth` | 缺授权，不是服务一定坏了 |
| `tools` | 这个 MCP 暴露给 Codex 的工具数 |
| `timeout` | 启动或响应超时 |

看到 `/mcp` 后只看三件事：

1. 服务名是不是你预期的那个
2. 状态是不是 `connected`
3. 后面有没有工具数

如果是：

```text
server-name · connected · 0 tools
```

不要立刻以为好了。
这更像“进程起来了，但能力没有真正交给 Codex”。

---

## 8. `/plugins`：看能力从哪里装进来

Plugin 是打包分发层。
它可能带来 skills、MCP、命令、模板或其他组件。

```mermaid
flowchart TD
  A["/plugins"] --> B["Installed<br/>已经安装了什么"]
  A --> C["Enabled / Disabled<br/>当前是否启用"]
  A --> D["Marketplace / Source<br/>从哪里来"]
  A --> E["Components<br/>带来了哪些 skills、MCP、命令"]
  A --> F["Errors<br/>插件或组件加载错误"]
```

英文词速读：

| 英文 | 人话 |
|---|---|
| `installed` | 已安装 |
| `enabled` | 当前启用 |
| `disabled` | 当前禁用 |
| `marketplace` | 插件市场来源 |
| `official` | 官方来源 |
| `community` | 社区来源，使用前更要看权限 |
| `upgrade` | 可升级 |
| `remove` | 可移除 |
| `components` | 这个插件带进来的组件 |
| `errors` | 加载错误 |

装完插件后不要直接以为它能用了。
最小检查顺序：

1. `/plugins` 看插件是否 installed / enabled
2. `/skills` 看有没有带进 skill
3. `/mcp` 看有没有带进工具
4. `/` 菜单里搜索有没有可直接调用的命令

一句话：

1. 工具活没活，看 `/mcp`
2. 能力从哪装来，看 `/plugins`
3. 能不能作为工作套路调用，看 `/skills`

---

## 9. `/skills`：看当前有哪些工作套路

Skill 不是模型，也不是外部工具。
它更像“给 Codex 的可复用工作方法”。

```mermaid
flowchart TD
  A["/skills"] --> B["Skill name<br/>技能名"]
  A --> C["Source<br/>内置 / 用户 / 项目 / 插件"]
  A --> D["Enabled state<br/>是否可见或可调用"]
  A --> E["Description / token cost<br/>它大概解决什么、占多少上下文"]
  C --> F["来自 plugin 的 skill<br/>通常要回 /plugins 管"]
```

你看到 skill 时，先问：

1. 这是内置的、项目写的，还是插件带来的
2. 当前是不是启用
3. 它是自动可用，还是需要我手动点名
4. 它解决的是流程问题、排错问题、设计问题，还是写作问题

如果一个 skill 来自 plugin，通常不要只在 `/skills` 里折腾。
它的启用、禁用、卸载和来源更应该回 `/plugins` 看。

---

## 10. 功能开关与版本差异：新能力先理解，再启用

不同 Codex 版本、插件和账号能力会让 `/` 菜单出现差异。
关键词不是“高级”，而是“当前环境是否真的有这项能力”。

```mermaid
flowchart TD
  A["新能力 / 陌生命令"] --> B["先看 / 菜单和官方文档"]
  B --> C["解决什么具体问题？"]
  B --> D["会不会增加权限、上下文或不稳定性？"]
  B --> E["出问题能不能关掉或回滚？"]
  C --> F["有明确场景再开"]
  D --> F
  E --> F
```

看到新能力时，先问三件事：

1. 它解决我现在的哪个具体问题
2. 它会不会增加权限、上下文或不稳定性
3. 出问题时我能不能回滚

不要默认全部打开，也不要因为旧截图里有某个入口就强行寻找。
程序员真正需要的是稳定工作流，不是把所有开关都点亮。

---

## 11. 按第一条可操作的错误排查

下列短语为常见错误片段，版本和服务商会改变完整措辞。不要先删配置或清空历史。

| 错误词 | 常见原因 | 最小检查 | 何时再试 |
|---|---|---|---|
| `unexpected argument` | 参数放错层级或未升级 | 用 `codex --version`、`codex exec --help` 查 `--effort`，不能只查根帮助 | 确认当前子命令支持后 |
| `unknown field` / `invalid type` | TOML 键拼错、旧字段或值类型不对 | 看报错路径和行号，检查上方最近一个表头。布尔值 `false` 不加引号 | 修正该项并重新加载 |
| `not trusted` / `project config disabled` | 项目层没被加载 | 分开查仓库归属、项目信任、实际 cwd 和 MCP 启动命令 | 审阅项目后按需建立信任 |
| `permission denied` / `sandbox` | 可能是操作系统权限，也可能是沙箱 | 确定错误中的真实目标路径，核对可写根、文件占用和审核记录 | 只修目标路径或必要权限 |
| `401` / `unauthorized` | 凭据缺失、过期或发给了错误的服务 | 确认 Provider、认证方式与登录环境，别打印认证头 | 在对应服务重新认证后 |
| `403` / `forbidden` | 账号、工作区、服务策略或资源权限拒绝 | 确认是哪一个 URL 所属的服务返回，核对允许范围 | 政策或资源授权得到确认后 |
| `404` / `model not found` | 基址、接口路径、模型映射或访问范围不对 | 查是否重复拼 `/v1`、是否支持 Responses、模型 ID 是否来自当前服务 | 在新线程用已授权模型做最小验证 |
| `429` / `rate limit` / `quota` | 短时节流或额度耗尽 | 对照 Retry-After、账户余额及限额重置时间 | 节流按提示退避，额度耗尽先处理预算 |
| `timeout` / `connection reset` | 网络、中间代理、服务端或工具执行超时 | 分开验证 HTTP、WebSocket、MCP 启动和具体调用 | 先确认外部动作是否已成功，再决定是否重放 |
| `context window exceeded` | 任务输入、工具输出或历史过大 | 缩短待发送内容，移除重复日志，保留关键错误和定位信息 | 必要时 `/compact` 或带交接单开新线程 |

### 三个典型现场

**加了 `--effort` 就失败。** 先看报错中是哪条命令。0.180.0 的 `codex exec --effort high ...` 和 `codex review --effort high ...` 有该选项。直接在 `codex` 根命令后用同样的写法不能照此推断。遇到多份安装先查实际路径，升级前也可以在交互模式用 `/model`。

**普通聊天能用，MCP 一直没有结果。** `codex login status` 只能核对 Codex 登录。看 `codex mcp list`、`/mcp verbose`，再分清是哪台机器启动工具。STDIO 服务检查可执行文件和环境，远程服务检查授权和工具白名单。收到任务 ID 或进度后先等最终结果。对写操作，重新提交前先查业务端是否已创建记录。

**恢复后看不到上一个任务。** 查看 `/pwd`、账号、Provider、服务后端和分支。`codex resume` 默认有目录范围，`codex resume --all` 可放宽目录筛选。当前客户端并不因此获得其他账号或设备的全部历史。若原会话使用 `--ephemeral`，也不能假设有可恢复的本地记录。

## 12. 会话中断：先保存判断，再继续

看到 `conversation interrupted`、`interrupted`、`summary`、`resume` 这类词时，不要直接说“继续”。

```mermaid
flowchart TD
  A["会话中断"] --> B["先看它总结了什么"]
  B --> C["做过哪些文件操作"]
  B --> D["哪些任务没完成"]
  B --> E["有没有建议下一步"]
  A --> F["再跑 git status --short"]
  F --> G["让 Codex 根据 diff 总结，不要立刻继续改"]
```

建议先在终端看：

```bash
git status --short
git diff --stat
git diff --cached --stat
```

然后回到 Codex 里问：

```text
请对照工作树、暂存区和未跟踪文件，区分已有改动和本次任务，列出完成项与待验证项。
先不要继续修改。
```

这比直接说“继续”稳。
因为中断后最怕的是上下文不完整，还继续大改。

---

## 13. 英文词典：按状态、来源和动作查词

### 状态词：回答“活没活”

| 英文 | 人话 |
|---|---|
| `enabled` | 已启用 |
| `disabled` | 已禁用 |
| `installed` | 已安装 |
| `connected` | 已连上 |
| `failed` | 失败了，先排错 |
| `pending` | 还在处理中 |
| `trusted` | 当前环境被信任 |
| `untrusted` | 当前环境/项目不被信任；这是 `trust_level` 状态，不是可直接传给 `--ask-for-approval` 的值 |
| `experimental` | 实验能力，可能变化 |

### 来源词：回答“从哪来”

| 英文 | 人话 |
|---|---|
| `CLI` | Codex 自己的命令 |
| `config` | 来自配置文件 |
| `project` | 项目级 |
| `user` | 用户级 |
| `local` | 本地私有 |
| `MCP` | 外部工具接口 |
| `plugin` | 插件带来的 |
| `skill` | 工作套路 |
| `marketplace` | 插件市场 |

### 动作词：回答“下一步能做什么”

| 英文 | 人话 |
|---|---|
| `configure` | 去配置 |
| `enable` | 启用 |
| `disable` | 禁用 |
| `install` | 安装 |
| `upgrade` | 升级 |
| `remove` | 移除 |
| `retry` | 重试 |
| `review` | 审查 |
| `diff` | 看改动 |
| `compact` | 压缩上下文 |

只要这三类词能分开，Codex CLI 就不会再像一整屏黑盒。

---

## 14. 和 VS Code 插件、桌面 App 怎么互相验证

三个入口表现不同时，按这个顺序核对。

```mermaid
flowchart TD
  A["三端表现不一致"] --> B["CLI 先跑 /status"]
  B --> C["确认模型、目录、权限、上下文"]
  A --> D["VS Code 插件<br/>确认当前打开的 workspace"]
  A --> E["桌面 App<br/>确认 Local / Worktree / Cloud"]
  A --> F["再查 CODEX_HOME、Windows / WSL、项目配置覆盖"]
```

最常见的坑：

1. CLI 在 WSL，App 在 Windows-native，两边不是同一个 `~/.codex`
2. VS Code 打开的是子目录，CLI 在仓库根目录
3. 桌面 App 在 worktree，CLI 在原目录
4. 插件用了项目配置覆盖，CLI 你看的却是用户配置
5. MCP 在 CLI 能连，App 或插件环境里没有同样的进程和环境变量

---

## 15. 最小检查清单

每次 Codex 变得“不对劲”，按这张表走：

1. `codex --version`
2. `where.exe codex` 或 `which codex`
3. 进入项目后看 `/status`
4. 看 `/permissions`
5. 看 `/debug-config`
6. 看 `/mcp`
7. 看 `/plugins`
8. 看 `/skills`
9. 看 `git status --short`
10. 再决定是否改 `config.toml`

### 能复制给同事的诊断单

```text
平台与入口    Windows 原生 PowerShell / CLI
版本和位置    codex --version，Get-Command codex 的目录（用户名已省略）
工作环境      仓库根或子目录、分支、local / worktree / cloud
复现动作      最小命令，敏感参数替换为占位符
预期与结果    预期读到哪个值，实际第一条错误、时间、退出码
已核对项      配置来源、认证方式、网络、审核者、对应工具状态
是否可重试    是否已产生提交、上传、扣费或其他外部写入
```

`codex doctor --json` 输出经脱敏的机器报告。分享前仍要检查私有域名、文件路径、组织标识、命令和业务内容。0.180.0 默认轮换终端诊断日志，问题报告可能包含最近的会话日志。只摘录必要段落。

## 16. 终端阅读、复制与会话管理

| 英文 | 中文含义 | 当前动作 |
|---|---|---|
| Fullscreen transcript | 全屏会话记录 | /tui 选择下次启动模式，可搜索、选择和复制 |
| Background server / Daemon | 共享后台服务器 | /daemon 管理，版本不同先看 doctor，不能只更新 npm 就推断 server 已更新 |
| Command Center / Pinned | Agent 任务中心 / 固定任务 | /agents 进入，Cloud 固定方式取决于后端支持 |
| Recap / Compact | 当前任务回顾 / 上下文压缩 | /recap 与 /compact 的目的不同 |
| Raw scrollback | 便于终端原生选择的输出 | /raw，与“显示私有推理”无关 |
| Usage / Reset | 账号用量 / 可用限额重置 | /usage，展示内容依账号/server |
| Retained warnings | 保留的警告 | /warnings，0.159 起关闭已审阅项后清除，k 保留 |
| Title / Rename | 终端标题 / 线程名称 | /title 配置终端标题字段，/rename 改线程名 |
| MCP OAuth login | 外部工具授权 | `/mcp login <name>`，不等同于 codex login |

## 依据与延伸阅读

- OpenAI 发布说明　[0.177.0](https://github.com/openai/codex/releases/tag/rust-v0.177.0)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[终端斜杠命令](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/tui/src/slash_command.rs)、[命令入口](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/main.rs)、[配置字段定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)
- 排查参数位置看 [第 06 篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)。模型与服务不匹配时看 [第 04 篇：Codex 多线路接入与迁移总手册](/console/articles/ai-agent-codex-codex-94189641)。
