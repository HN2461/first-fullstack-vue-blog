---
title: "第 06 篇：Claude Code 的 Skills、MCP、Plugin 界面怎么读、命令怎么用与怎么排错"
slug: "ai-agent-claudecode-claudecode-skills-mcp-plugin-a4c669eb"
summary: "按官方 Commands 重建 133 行命令参考，区分 MCP 提示与技能，纠正 /skills 的保存操作，补充 /changelog、/notifications、/ship 和插件加载排错。"
category: "ClaudeCode"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "ClaudeCode"
tags:
  - "Claude Code"
  - "Skills"
  - "MCP"
  - "Plugin"
  - "终端界面"
  - "英文提示"
status: "published"
sortOrder: 60
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf3e"
originalSlug: "ai-agent-claudecode-claudecode-skills-mcp-plugin-a4c669eb"
originalStatus: "published"
publishedAt: "2026-05-30T09:36:22.756Z"
updatedAt: "2026-11-17T15:21:29.419Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 06 篇：Claude Code 的 Skills、MCP、Plugin 界面怎么读、命令怎么用与怎么排错

> 在终端看到一个新命令，先判断它由哪个组件提供，再核对当前身份能做什么。第六节提供可检索的命令原文，前后各节用中文解释常见操作与容易误读的状态。
>
> 核验于 2026-12-24。npm `latest` 和 `next` 均为 `2.1.358`，`stable` 为 `2.1.352`。下文按官方文档及发布记录标明版本条件。本机 `2.1.346` 仅用于核对命令行帮助。

[[toc]]

## 0. 升级后，先找到新的入口

| 入口 / 现象 | 当前含义 | 排查动作 |
|---|---|---|
| `/changelog` | 2.1.345 起可搜索各版变更，旧名 `/release-notes` 仍可用 | 按实际客户端版本查新旧行为 |
| `/notifications` | 2.1.348+ 逐步开放，列出登录将到期等通知 | 查看会话通知，未出现时查 `/status` 和 `/mcp` |
| `/plan open` | 在本地终端打开当前会话的计划 | 可能进入侧栏或编辑器，在编辑器打开时还会切到计划模式 |
| `/diff` 的仓库页签 | 2.1.352+ 可查看多个仓库 | 对照 `/add-dir` 增加的目录逐个检查 |
| `/project` 和 `/tags` | 企业用量归属与报表标签 | 按组织配置使用，不会改变 Git 项目或创建 Git 标签 |
| `/help <command>` | 查看内置命令的参数 | 先查帮助，避免为试参数触发实际写入 |
| `Ctrl+O` | 可查看隐藏启动通知、详细 hook 错误、Code Mode 代码 | 先读取实际错误，再改配置 |
| `/status` 的功能禁用原因 | Provider 或 DISABLE_TELEMETRY 等设置可能关闭部分功能 | 分别检查版本、认证、功能开关和托管约束 |
| `/plugin` 的元数据警告 | author/homepage 等无效字段可能被忽略 | 安装成功不代表所有字段有效，检查 Errors 和 validate |
| `engines["claude-code"]` 不匹配 | 插件指定了兼容 CLI 版本范围 | 选择兼容版本或按团队更新策略升级，不删除范围假装兼容 |
| `/mcp` 本地启动错误 | 2.1.326 更清楚地解释 stdio 服务器启动失败 | 检查命令、工作目录、环境变量与认证 |
| `managed-mcp.json` 生效后原工具消失 | 管理员切换了 MCP 管理范围 | 按组织允许的服务器核对，不能仅用重新安装解决 |
| 权限规则/目录“看似保存” | 2.1.326 会在文件写入失败时指出文件 | 修复写权限或 JSON，重新查看有效规则 |

### 0.1 插件校验与配置文件位置

```powershell
claude plugin validate ./my-plugin
claude plugin validate ./my-plugin --strict
```

`claude plugin validate` 检查插件清单、路径和部分 Hook 定义。`--strict` 可让 CI 遇到警告时失败。2.1.354 起通过 npm 安装插件需 npm 7+，自定义 npm 包装器还要传递 `NODE_OPTIONS` 并保持工作目录。用 `claude plugin list --json` 对照实际安装版本。

`claude plugin disable --all` 从 2.1.353 起保留默认启用的内置插件。检查组织策略时还要区分托管插件、市场来源和个人安装。旧 `pluginDigests` 已弃用。

### 0.2 MCP 后台任务和重新连接

2.1.319 起实现 MCP tasks 的服务器可以把工具任务交给后台，结束后再向 Claude 返回结果。`/tasks` 中存在后台任务说明它还需追踪；工具正常返回或任务完成后，才检查业务产物。2.1.326 修复并发长结果串用、工具搜索误匹配以及一些失效认证状态，出现异常先核对客户端版本。

`/mcp reconnect all` 重试失败或需要认证的连接。若只影响一个服务，优先用 `/mcp reconnect <server>`。`enable` 和 `disable` 也接受服务器名或 `all`，会改变连接状态。

### 0.3 命令索引的版本含义

第六节的 **133 行条目**包含内置命令、技能、工作流、别名和移除说明。`/buddy` 只在官方所列节日期间出现，`/notifications` 仍在逐步开放，不能用总行数判断本地安装是否完整。

`/restart`（别名 `/update`）要求 Pro、Max 或 Ultra，以及 macOS 或 Linux 的原生安装，不含 WSL。它用于在已有更新后重启并恢复会话。Windows 用户可在完成安装渠道的升级后，重新打开终端并检查 `claude --version`。

参见 [斜杠命令](https://code.claude.com/docs/en/commands)、[2.1.345](https://github.com/anthropics/claude-code/releases/tag/v2.1.345)、[2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) 和 [2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)。


---

## 这篇到底帮你解决什么

你看到一个名字时，先判断它的来源：

```text
内置命令/别名 → Claude Code 本体
Skill / Workflow → 可复用提示或编排流程
MCP prompt / skill / tool → 外部 MCP server 提供
Plugin → 打包 Skills、agents、hooks、MCP、LSP 的分发单元
```

同一个 `/name` 可能来自 Skill、Plugin 或 MCP prompt；“在菜单里出现”只代表当前会话发现了它，不代表 Claude 一定会主动调用，也不代表你有权执行它。

---

## 一、`/mcp` 页面怎么读

### 1. 状态词

| 状态/标签 | 解释 | 下一步 |
| --- | --- | --- |
| `connected` | server 连接成功 | 看工具数量，调用一个最小工具验证 |
| `failed` | 启动、认证或协议失败 | `/mcp reconnect <server>`，再看 `claude --debug=mcp` |
| `needs auth` / OAuth | 需要登录或重新授权 | 按提示授权，检查远程 URL 和回调 |
| `deferred` | 工具 schema 按需加载 | 第一次调用会加载；不是失败 |
| `disabled` | 被 `/mcp disable` 或设置键关闭 | 检查 `enabledMcpjsonServers/disabledMcpjsonServers` |
| `2 tools` | 当前已加载的工具数 | server 可能还有延迟工具 |

### 2. MCP 的作用域

- `~/.claude.json`：个人本地配置。
- 项目根 `.mcp.json`：可以随 Git 共享。
- Plugin manifest：随插件加载。
- `--mcp-config`：当前启动会话；配合 `--strict-mcp-config` 可以只使用显式文件。
- Managed MCP：组织控制的 allow/deny、OAuth 和服务器清单。

`.mcp.json` 中不要提交 token、本机绝对路径和个人数据库地址。需要认证时优先 OAuth、环境变量或凭据 helper。

### 3. 最小排障链

```text
/mcp
/mcp reconnect all
/mcp reconnect <server>
```

若只需一份服务器状态摘要，可在 shell 运行 `claude -p "/mcp"`。进一步排查时在 shell 启动 `claude --debug=mcp`，检查 stdio 命令路径、URL、授权、服务器日志及组织策略。分享日志前先脱敏。

---

## 二、`/skills` 页面怎么读

### 1. Skill、bundled skill 和 plugin skill

- **Project/User Skill**：`.claude/skills/` 或 `~/.claude/skills/`，你可以编辑。
- **Bundled skill**：随版本提供，例如 `/doctor`、`/run`、`/verify`、`/simplify`、`/code-review`、`/batch`。`/deep-research` 属于内置工作流。
- **Plugin skill**：由插件提供，通常显示 namespace 或 `locked by plugin`。
- **MCP skill**：服务器提供的技能，名称如 `/docs:lookup`。2.1.353 宣布正式可用。核验日通过 `/login` 的 Team 和 Enterprise 仍需组织启用，`-p` 与 Agent SDK 不加载此类技能。
- **Synced skill**：从 claude.ai 账户同步，受账户和组织策略控制。

### 2. 看到的字段

| 页面文字 | 解释 |
| --- | --- |
| `N skills` | 当前会话发现的 Skill 数量，不是你安装过的总数 |
| `plugin` / `bundled` / `project` / `user` / MCP 来源 | 用于判断应去哪个目录、插件或服务器排查 |
| `locked by plugin` | 由插件管理，不能用普通 `skillOverrides` 修改 |
| `~40 tok`、`~80 tok` | Skill 描述加载到每次请求的估算上下文成本 |
| `name-only` | 模型只看到名称，省去描述的上下文成本，用户仍能从菜单调用 |
| `user-only` / `user-invocable-only` | 从 Claude 的 Skill 上下文隐藏，但保留用户在 `/` 菜单中的显式调用入口 |
| `off` | 关闭该 Skill 的发现或调用 |
| `Space` 或 `Enter` | 对允许调整的技能循环切换可见性。`t` 按 token 数排序，**Esc 保存并关闭** |

`disable-model-invocation: true` 的 Skill 仍可由用户显式 `/name` 调用；`user-invocable: false` 则不会作为用户命令出现，但模型可在相关任务中使用。安装很多 Skill 后，优先用 `/skill-doctor` 查上下文成本和使用频率。

### 3. Skill 不触发的排查

1. 描述是否写了自然语言触发场景。
2. 是否被 `disable-model-invocation`、`skillOverrides`、Managed policy 或 `--disable-slash-commands` 关闭。
3. 用 `/reload-skills` 重新扫描，确认当前目录和作用域。旧的 `.claude/commands/` 仍兼容，新技能优先用 `.claude/skills/<name>/SKILL.md`。
4. front matter 是否有不支持的键，`SKILL.md` 是否 UTF-8、YAML 可解析。
5. Skill 是否需要 `context: fork`、Agent 或额外文件，当前 Provider 是否允许。

---

## 三、`/plugin` 页面怎么读

### 1. 四个常见标签

| 标签 | 重点 |
| --- | --- |
| `Discover` | 当前 marketplace 可安装的插件 |
| `Installed` | 已安装、启用/禁用状态和来源 |
| `Marketplaces` | marketplace 来源、更新和策略 |
| `Errors` | Plugin、Hook、MCP、依赖或 manifest 加载错误 |

### 2. 常用操作

```text
/plugin list
/plugin install skill-creator@claude-plugins-official
/plugin enable <name>@<marketplace>
/plugin disable <name>@<marketplace>
/plugin configure <name>@<marketplace>
/plugin help
/reload-plugins
```

CLI 等价操作：

```bash
claude plugin marketplace list
claude plugin install skill-creator@claude-plugins-official
claude plugin update skill-creator@claude-plugins-official
claude plugin validate ./my-plugin
claude plugin list --json
claude --plugin-dir ./my-plugin
```

`/plugin help`（2.1.337+）列出面板子命令。更新已安装插件请在 shell 使用 `claude plugin update`。`/plugin marketplace update` 刷新市场。`/reload-plugins` 会重新扫描已启用插件；如果 MCP 工具变化会使 prompt cache 失效，当前版本会先提示，必要时使用 `/reload-plugins --force`。看到插件“安装成功”但命令不见，先检查是否启用、命令是否带命名空间、组件是否在 Errors 中失败。

### 3. 安装前检查

- marketplace 来源是否是组织允许的 `strictKnownMarketplaces`。
- manifest 中的 hooks、MCP、agents、skills 是否符合预期。
- 是否会执行 shell、读取凭据或访问外部网络。
- Plugin 是否锁定了某个 Skill，使得普通 `skillOverrides` 不生效。
- 团队是否应该把 Plugin 声明提交到 `.claude/settings.json`，而不是每个人私下安装。

---

## 四、权限提示和后台转录怎么看

### `Skill(update-config)` 或 `Skill(deploy)`

这表示 Claude 准备调用一个 Skill，括号里是 Skill 名称，不是 shell 命令。看它的描述、front matter、`allowed-tools` 和当前权限模式；部署/提交等副作用 Skill 通常应设置 `disable-model-invocation: true`，由人显式调用。

### `Bash(...)`、`Read(...)`、`MCP(...)`

- `Bash(...)`：显示实际 shell 命令和工作目录，确认是否会写入、删除、联网或触碰敏感文件。
- `Read(...)`：确认路径、是否超出工作目录和是否包含 `.env`/凭据。
- `mcp__server__tool`：确认 server、工具名、参数、外部目标和组织策略。

`allow`、`ask`、`deny` 规则按作用域合并；看到重复确认时不要立刻开启 bypass，先用 `/permissions` 查看规则来源。

### `Backgrounded agent`、`Waiting for ... background agent`

这是 Agent View 的会话状态：主会话把 subagent、后台会话或长命令移出前景。用下面的入口查看：

```text
/list-agents
/tasks
/agents
```

`/list-agents` 列出可通信对象，`/tasks` 管理当前会话内的工作，`/agents` 给出管理子代理定义的提示。要查看独立后台会话，在 shell 用 `claude agents`。`Ctrl+O` 展开转录，`/focus` 精简视图，`/tui classic` 与 `/tui fullscreen` 切换渲染器。

---

## 五、斜杠命令从哪里来

1. **Built-in command**：Claude Code 本体直接实现，例如 `/help`、`/status`、`/model`、`/config`。
2. **Bundled Skill/Workflow**：随版本提供，例如 `/verify`、`/deep-research`、`/batch`。
3. **Plugin skill/command**：安装 Plugin 后出现，可能带 namespace。
4. **项目或用户技能**。来自 `.claude/skills/`、`~/.claude/skills/` 等目录。
5. **MCP prompt / skill**。两者都可能显示为 `/服务器名:名称`。先看来源和类型，旧式 `/mcp__服务器名__提示名` 属于提示模板。

命令菜单会根据当前环境过滤不可用项。输入 `/` 后，起始匹配会高亮；输入拼写错误时不会自动替你执行近似命令。完整命令在当前 CLI 的 `/help` 里优先级最高；本文的完整表按官方 Commands 页面在核验日抓取。

---

### 哪些命令会改动外部状态？

| 入口 | 行为 | 操作前确认 |
| --- | --- | --- |
| `/code-review` | 默认审查。`--fix` 会修改，`--comment` 会向远端发表评论 | 检查目标分支、参数和发布权限 |
| `/ship` | 条件满足时提交、推送并创建 PR，随后审查和持续跟进 | 检查工作树和分支。用 `/ship stop` 结束跟进 |
| `/steward` | 直接跟进已有 PR，也可能推送修改 | 确认 PR 编号。用 `/steward stop` 停止 |
| `/schedule` | 配置云端定时任务 | 确认云端环境、时区、模型、权限与费用 |
| `/export <filename>` | 直接写出纯文本对话，2.1.327 起拒绝覆盖同名文件 | 选择新路径，分享前检查日志内容 |

2.1.354 起，支持文件传输的连接器可在交互会话收发文件，`-p` 不支持。首次向每个连接器发送文件前会询问。Team 和 Enterprise 还需要所有者启用 File transfers。连接成功后也要核对文件内容和接收方。

## 六、当前官方斜杠命令完整索引

以下为 2026-12-24 [官方 Commands 页面](https://code.claude.com/docs/en/commands#all-commands)的 **133 行条目**，保留原始参数及官方说明。含别名与历史条目，同名不同用法可能分行。具体可用项请在当前会话输入 `/` 检查。

| Command | Purpose（官方原文摘要） |
| --- | --- |
| `/access` | Open a read-only list of the verification programs your account is in, such as the [Cyber Verification Program](https://support.claude.com/en/articles/14604842-cyber-verification-program). Requires a Claude subscription and Claude Code v2.1.334 or later |
| `/add-dir <path>` | Add a working directory for file access. Type a partial path to see matching directory suggestions; press `Tab` to accept one. Most `.claude/` configuration [isn't discovered](https://code.claude.com/docs/en/permissions.md#additional-directories-grant-file-access-not-configuration) from the added directory. You can't add most [network paths](https://code.claude.com/docs/en/errors.md#working-directory-is-a-network-path), such as `\\server\share`. After a successful add, your [`DirectoryAdded` hooks](https://code.claude.com/docs/en/hooks#directoryadded) run. If you run `/add-dir` while Claude is responding, Claude's next tool call can access the directory once you confirm the add |
| `/advisor [model\|off]` | The advisor is deprecated and turns off starting in January 2027. Enable or disable the [advisor tool](https://code.claude.com/docs/en/advisor.md), which consults a second model for guidance at key moments during a task. Accepts `fable`, `opus`, `sonnet`, or a full model ID. `fable` requires [Fable access](https://code.claude.com/docs/en/advisor.md#choose-an-advisor-model) |
| `/agents` | Print a reminder to ask Claude to create or manage [subagents](https://code.claude.com/docs/en/sub-agents.md), or to edit `.claude/agents/` or `~/.claude/agents/` directly. On v2.1.197 and earlier, opens an interactive interface for creating and managing subagent configurations |
| `/artifact-capabilities` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Load the reference for the runtime capabilities a published [artifact](https://code.claude.com/docs/en/artifacts.md) can use, such as [calling your connectors](https://code.claude.com/docs/en/artifacts.md#pull-live-data-with-mcp-connectors) or [offering a file download](https://code.claude.com/docs/en/artifacts.md#offer-a-file-download), including which ones your account has. Offered in some sessions that have [artifacts](https://code.claude.com/docs/en/artifacts.md#availability) |
| `/artifact-diagramming` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Load diagramming guidance for Claude to follow in [artifacts](https://code.claude.com/docs/en/artifacts.md): when a diagram helps, what to draw, and how to write inline SVG that stays legible in light and dark themes. Offered in some sessions that have [artifacts](https://code.claude.com/docs/en/artifacts.md#availability). Requires Claude Code v2.1.221 or later |
| `/artifacts` | List the [artifacts](https://code.claude.com/docs/en/artifacts.md#find-an-artifact-again) you own or that are shared with you, then attach one to the session, open it in your browser, or copy its link. Available where [artifacts](https://code.claude.com/docs/en/artifacts.md#availability) are |
| `/auto-mode-setup` | [Draft `autoMode.environment` entries](https://code.claude.com/docs/en/auto-mode-config#generate-environment-entries) from your project and recent sessions, then review the draft and save it to your user settings. On a Pro, Max, Ultra, or Team plan, requires Claude Code v2.1.228 or later, or v2.1.233 or later on native Windows. On an Enterprise plan or with a Claude Console API key, requires v2.1.283 or later. If the command is missing, see [`/auto-mode-setup` returns "Unknown command"](https://code.claude.com/docs/en/auto-mode-config#auto-mode-setup-returns-unknown-command) |
| `/autocompact [auto\|<tokens>]` | Set the auto-compact window: how full the context window gets before Claude Code compacts automatically. Pass a size such as `500k`, or `auto` to return to the window tuned for your model. Claude Code saves the value to user settings and applies it to the current session. See [Set the auto-compact window](https://code.claude.com/docs/en/model-config.md#set-the-auto-compact-window) for accepted values and what overrides it. Without an argument, opens a dialog that shows the current window. Requires Claude Code v2.1.221 or later |
| `/autofix-pr [prompt]` | Spawn a [cloud session](https://code.claude.com/docs/en/claude-code-on-the-web.md#auto-fix-pull-requests) that watches the current branch's PR and pushes fixes when CI fails or reviewers leave comments. Detects the open PR from your checked-out branch with `gh pr view`; to watch a different PR, check out its branch first. By default the cloud session is told to fix every CI failure and review comment; pass a prompt to give it different instructions, for example `/autofix-pr only fix lint and type errors`. Requires the `gh` CLI and access to [cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web.md) |
| `/background [prompt]` | Detach the current session to run as a [background agent](https://code.claude.com/docs/en/agent-view.md) and free this terminal. Pass a prompt to send one more instruction before detaching. Monitor the session with `claude agents`. To copy the conversation into a new background session while this one keeps running, use `/fork`. While a `/ship` or `/steward` watch is on, see [Messages during a watch](https://code.claude.com/docs/en/ship-command-troubleshooting.md#messages-during-a-watch). Alias: `/bg` |
| `/batch <instruction>` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Orchestrate large-scale changes across a codebase in parallel. Researches the codebase, decomposes the work into 5 to 30 independent units, and presents a plan. Once approved, spawns one [background subagent](https://code.claude.com/docs/en/sub-agents.md#run-subagents-in-foreground-or-background) per unit in an isolated [worktree](https://code.claude.com/docs/en/worktrees.md). Each subagent implements its unit, runs tests, and opens a PR or reports what happened. Requires a git repository or a [`WorktreeCreate` hook](https://code.claude.com/docs/en/worktrees#non-git-version-control) that creates the worktrees. Outside a git repository, `/batch` requires Claude Code v2.1.281 or later. Example: `/batch migrate src/ from JavaScript to TypeScript` |
| `/big-bets [area or idea]` | Start a cloud session to find the [work that could make or save you the most money](https://code.claude.com/docs/en/claude-code-on-the-web.md#big-bets). Rolling out gradually, so check whether your `/` menu lists it. Requires Claude Code v2.1.354 or later |
| `/branch [name]` | Create a branch of the current conversation at this point, so you can try a different direction without losing the conversation as it stands. Switches you into the branch and preserves the original, which you can return to with `/resume`. To run a copy as a separate [background session](https://code.claude.com/docs/en/agent-view.md) instead of switching into it, use `/fork`; to hand a side task to a [subagent](https://code.claude.com/docs/en/sub-agents.md) that reports back into this conversation, use `/subtask` |
| `/btw [question]` | Ask a [side question](https://code.claude.com/docs/en/interactive-mode.md#side-questions-with-%2Fbtw) about the current session without adding to the conversation |
| `/buddy` | From December 15 through January 3 UTC, hatch or pick a [virtual pet](https://code.claude.com/docs/en/buddy) that sits beside the message box. Requires a Pro, Max, or Ultra plan. In the terminal, use Claude Code v2.1.347 or later and [fullscreen mode](https://code.claude.com/docs/en/fullscreen.md) |
| `/bug [report]` | Report a bug or share your conversation. You choose how much session history to include and confirm on a consent screen before anything is sent. When you're signed in to Anthropic on a first-party connection, the report goes to Anthropic; on a third-party provider, or without Anthropic credentials, Claude Code writes the report to a [local archive under `~/.claude/feedback-bundles/`](https://code.claude.com/docs/en/data-usage#telemetry-services) that you forward yourself. In the [VS Code extension](https://code.claude.com/docs/en/vs-code.md#use-the-prompt-box), `/bug` opens the extension's own feedback dialog instead; requires Claude Code v2.1.229 or later. When you run it while Claude is responding, Claude Code opens the dialog immediately. Before v2.1.232, Claude Code queued the command until the turn finished. Alias: `/share`. Before v2.1.212, `/bug` and `/share` were aliases of `/feedback` |
| `/cd <path>` | Move this session to a new working directory, keeping the conversation. Type a partial path to see matching directory suggestions; press `Tab` to accept one. For what Claude Code applies from the new directory as soon as you move, and how `/cd` differs from `/add-dir`, see [Move the session to another directory](https://code.claude.com/docs/en/permissions.md#move-the-session-to-another-directory) |
| `/changelog` | Browse and search the release notes for each version. Requires Claude Code v2.1.345 or later. Alias: `/release-notes` |
| `/chrome` | Configure [Claude in Chrome](https://code.claude.com/docs/en/chrome.md) settings |
| `/claude-api [migrate\|upgrade\|api-version\|managed-agents-onboard\|managed-agents-secure\|prompt-audit\|harness-audit\|cost-optimize\|latency-optimize\|build-eval\|hillclimb\|preserved-thinking-migration]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Load [Claude API](https://platform.claude.com/docs/en/api/overview) and [Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview) reference material for your project's language. For what each subcommand does and the version it requires, see [Work on Claude API projects](https://code.claude.com/docs/en/skills.md#work-on-claude-api-projects) |
| `/claude-approvals [what to change or explain]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Edit, explain, or tune a [Claude Approvals](https://code.claude.com/docs/en/approvals.md) policy file or classifier. Requires Claude Code v2.1.331 or later and [feature-flag fetching](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching) |
| `/claude-in-chrome [task]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Have Claude carry out a task in your browser, such as testing a page, filling a form, or reading console logs, through [Claude in Chrome](https://code.claude.com/docs/en/chrome.md). Available when Chrome integration is enabled for the session, for example with `claude --chrome`, or when Claude Code can offer to [install the extension](https://code.claude.com/docs/en/chrome.md#install-the-extension-when-claude-asks) |
| `/clear [name]` | Start a new conversation with empty context. Pass a name to label the previous conversation in the `/resume` picker. To free up context while continuing the same conversation, use `/compact` instead. Resume the previous conversation with `/resume`, or, in the same Claude Code process, restore it from [the rewind menu's previous-session entry](https://code.claude.com/docs/en/checkpointing.md#rewind-past-a-cleared-conversation). Aliases: `/reset`, `/new` |
| `/code-review [low\|medium\|high\|xhigh\|max\|ultra] [--fix] [--comment] [--include-nits] [--include-pre-existing] [--max-findings n\|all\|default] [pr#\|branch\|path]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Review the current diff, or a PR number, branch, or path you pass, for correctness bugs. Pass `--fix` to have Claude apply the findings, `--comment` to post them on the GitHub PR or GitLab merge request, or `ultra` to run a deep [cloud review](https://code.claude.com/docs/en/ultrareview.md). See [Review locally with `/code-review`](https://code.claude.com/docs/en/code-review-local) for the effort levels, the `--post` flag, version requirements, targeting, and how it relates to `/simplify`. Alias: `/review` |
| `/color [color\|default]` | Set the prompt bar color for the current session. Available colors: `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan`. Use `default` to reset, or run with no argument to pick a random color. When [Remote Control](https://code.claude.com/docs/en/remote-control.md) is connected, the color syncs to claude.ai/code. Also available in non-interactive mode (`-p`) |
| `/compact [instructions]` | Free up context by summarizing the conversation so far. Optionally pass focus instructions for the summary. See [how compaction handles rules, skills, and memory files](https://code.claude.com/docs/en/context-window.md#what-survives-compaction) |
| `/config [key=value ...]` | Open the [Settings](https://code.claude.com/docs/en/settings.md) interface to adjust preferences. Pass `key=value` pairs to set a setting directly, for example `/config verbose=true`, `/config theme=dark`, or `/config model=sonnet`. That form also works in non-interactive mode (`-p`) and from the Claude mobile app via [Remote Control](https://code.claude.com/docs/en/remote-control.md). It can't turn on a setting that needs your confirmation in the panel, such as [`autoContinueAtUsageLimit`](https://code.claude.com/docs/en/interactive-mode#turn-automatic-continue-off). Run `/config --help` to list the keys it accepts. Alias: `/settings` |
| `/context [all]` | Visualize current context usage as a colored grid. Shows optimization suggestions for context-heavy tools, memory bloat, and capacity warnings. When the conversation exceeds the context window, the output includes a [warning](https://code.claude.com/docs/en/errors.md#context-exceeds-the-token-limit) showing how far over the limit you are and which command frees space. In [fullscreen mode](https://code.claude.com/docs/en/fullscreen.md), `/context` collapses the per-item breakdown to keep the grid visible. Pass `all` to expand it |
| `/copy [N]` | Copy the last assistant response to clipboard. Pass a number `N` to copy the Nth-latest response: `/copy 2` copies the second-to-last. When code blocks or blockquotes are present, shows an interactive picker to select individual blocks or the full response. Press `w` in the picker to write the selection to a file instead of the clipboard, which is useful over SSH |
| `/cost` | Alias for `/usage` |
| `/dataviz [request]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Design guidance for charts, graphs, and dashboards. Claude picks the chart form for the data, assigns color by role, validates the palette for colorblind safety and contrast with a bundled script, and applies mark, interaction, and accessibility rules. Uses a brand-neutral placeholder palette that you replace with your own |
| `/debug [description]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Enable debug logging for the current session and troubleshoot issues by reading the session debug log. Debug logging is off by default unless you started with `claude --debug`, so running `/debug` mid-session starts capturing logs from that point forward. Optionally describe the issue to focus the analysis |
| `/deep-research <question>` | **[Workflow](https://code.claude.com/docs/en/workflows.md#bundled-workflows).** Fan out web searches on a question, fetch and cross-check sources, and synthesize a cited report |
| `/design [brief]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Draft UI mockups, screen flows, landing pages, or posters as artboards on one canvas, published as a Claude Design [artifact](https://code.claude.com/docs/en/artifacts.md#draft-a-design-canvas), for example `/design a settings screen for a mobile banking app`. You edit the artboards in a desktop browser, and your edits save automatically. You can export each artboard as PNG or PDF. Requires Claude Code v2.1.265 or later, a session where [artifacts are available](https://code.claude.com/docs/en/artifacts.md#availability), and an account where the [Design template is available](https://code.claude.com/docs/en/artifacts.md#start-from-a-slides-design-or-docs-template); if your organization has turned that template off, `/design` doesn't draft designs. Available on the Anthropic API. On Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry, and Claude Platform on AWS, artifacts aren't available, so the command is unavailable there |
| `/design consent`, `/design revoke`, `/design-login` | Removed in v2.1.349, because standalone Claude Design at claude.ai/design has closed. [`/design-sync`](https://code.claude.com/docs/en/artifacts#move-a-design-system-from-standalone-claude-design) no longer needs them. On earlier versions, run `/design-login` if `/design-sync` asks for it |
| `/design-sync [hint]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Publish your repo's React design system to claude.ai as a [Design System artifact](https://code.claude.com/docs/en/artifacts.md#sync-a-design-system-from-your-repository). Optionally name the design system, for example `/design-sync Acme DS`. Publishing an artifact requires Claude Code v2.1.329 or later and a session that [meets the requirements](https://code.claude.com/docs/en/artifacts.md#design-sync-requirements). Otherwise, the sync stops. The command is unavailable on [third-party providers](https://code.claude.com/docs/en/third-party-integrations.md) and through a [Claude apps gateway](https://code.claude.com/docs/en/claude-apps-gateway#availability-and-limitations) |
| `/desktop` | Continue the current session in the Claude Code Desktop app. See the [`/desktop` requirements](https://code.claude.com/docs/en/desktop#coming-from-the-cli) for supported platforms, sign-ins, and their minimum versions. Alias: `/app` |
| `/diff` | Review the changes in your working tree, including the edits Claude has made so far. See [Review changes with /diff](https://code.claude.com/docs/en/interactive-mode.md#review-changes-with-%2Fdiff) |
| `/doctor [prompt-audit [path]]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Run a setup checkup that diagnoses installation, settings, extension, and `CLAUDE.md` problems and proposes fixes that Claude applies after you confirm. For what the checkup covers, or to audit your instructions with `prompt-audit` instead, see [Check your setup with `/doctor`](https://code.claude.com/docs/en/skills#check-your-setup-with-/doctor). The `prompt-audit` subcommand requires Claude Code v2.1.283 or later. Alias: `/checkup` |
| `/effort [level\|auto\|status\|ultracode [on\|off]]` | Set the [effort level](https://code.claude.com/docs/en/model-config.md#adjust-effort-level): `low` to `xhigh`, `max`, or `auto`; `status` prints it. `ultracode` or `ultracode on` turns [ultracode](https://code.claude.com/docs/en/workflows.md#let-claude-decide-with-ultracode) on for the session, and `ultracode off` turns it off; the [`ultracode`](https://code.claude.com/docs/en/settings-reference#ultracode) key persists. `max` is session-only. The `on` and `off` arguments require Claude Code v2.1.284 or later. If you run `/effort` while Claude is working, see [when the new level starts](https://code.claude.com/docs/en/model-config.md#when-a-new-effort-level-starts). Works in `-p` on v2.1.205 or later |
| `/eval-builder [question]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** [Test `/code-review`](https://code.claude.com/docs/en/eval-builder) on your repository's past bugs and tune `REVIEW.md` from the results, or [test a Claude Approvals custom classifier](https://code.claude.com/docs/en/eval-builder.md#test-a-claude-approvals-classifier). Requires a Claude subscription sign-in, Claude Code v2.1.346 or later, and [feature-flag fetching](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching) |
| `/exit` | Exit the CLI. In an attached [background session](https://code.claude.com/docs/en/agent-view.md#attach-to-a-session), this detaches and the session keeps running. Alias: `/quit` |
| `/export [filename]` | Export the current conversation as plain text. With a filename, writes directly to that file, and on v2.1.327 or later refuses one that already exists. Without, opens a dialog to copy to clipboard or save to a file |
| `/fast [on\|off]` | Toggle [fast mode](https://code.claude.com/docs/en/fast-mode.md) on or off. Run it while Claude is responding and Claude Code toggles fast mode without waiting for the turn to end, though the running turn finishes at its original speed. Before v2.1.242, Claude Code decided from a feature flag it fetched from Anthropic whether to run the command mid-turn or queue it until the turn finished, and always queued it in a session that doesn't [fetch feature flags](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching). Availability in non-interactive mode with `-p` is limited; see [Toggle fast mode](https://code.claude.com/docs/en/fast-mode.md#toggle-fast-mode) |
| `/feedback [report]` | Send product feedback about Claude Code. Opens the same dialog as [`/bug`](https://code.claude.com/docs/en/commands#all-commands), with the same consent step, sending rules, and mid-turn behavior. For feedback drafts that Claude saved earlier, see [SendFeedback tool behavior](https://code.claude.com/docs/en/tools-reference.md#sendfeedback-tool-behavior) |
| `/fewer-permission-prompts` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Scan your transcripts for common read-only Bash and MCP tool calls, then add a prioritized allowlist to project `.claude/settings.json` to reduce permission prompts |
| `/focus` | Toggle the focus view, which shows only your last prompt, a one-line tool-call summary with edit diffstats, and the final response. In the terminal, `/focus` requires [fullscreen rendering](https://code.claude.com/docs/en/fullscreen.md) and stays in effect across sessions; set [`viewMode`](https://code.claude.com/docs/en/settings-reference#viewmode) in settings to override it. From a Remote Control client, `/focus` [lasts for the current session only](https://code.claude.com/docs/en/remote-control.md#limitations) and requires Claude Code v2.1.281 or later |
| `/fork [prompt]` | [Copy the current conversation](https://code.claude.com/docs/en/agent-view.md#copy-the-session-with-%2Ffork) into a new background session and keep working here. Pass a prompt and the copy starts working on it immediately; without one it waits in agent view for its first prompt. Except when the copy [edits in place](https://code.claude.com/docs/en/agent-view.md#how-file-edits-are-isolated), Claude Code instructs it to create a worktree of its own before making code changes; the isolation instruction requires Claude Code v2.1.221 or later. To hand a side task to a subagent whose result comes back into this conversation, use `/subtask`; to switch into a copy yourself, use `/branch`. When [agent view is turned off](https://code.claude.com/docs/en/agent-view.md#turn-off-agent-view), `/fork` starts a [forked subagent](https://code.claude.com/docs/en/sub-agents.md#fork-the-current-conversation) instead |
| `/goal [condition\|clear]` | Set a [goal](https://code.claude.com/docs/en/goal.md): Claude keeps working across turns until the condition is met or the goal [clears for another reason](https://code.claude.com/docs/en/goal.md#how-evaluation-works). With no argument, shows the current or most recently met goal. `clear`, `stop`, `off`, `reset`, `none`, or `cancel` removes an active goal early |
| `/heapdump` | Write a JavaScript heap snapshot and a memory breakdown to `~/Desktop`, or your home directory on Linux without a Desktop folder, for diagnosing high memory usage. Attach only the `-diagnostics.json` file when reporting a memory issue; the `.heapsnapshot` contains your full conversation and credentials, so don't share it. [Hidden from the command menu](https://code.claude.com/docs/en/commands#how-the-command-menu-matches-what-you-type); type it in full. See [what to do with the output](https://code.claude.com/docs/en/troubleshooting.md#high-cpu-or-memory-usage) |
| `/help` | Show help and available commands |
| `/hooks` | View [hook](https://code.claude.com/docs/en/hooks.md#the-%2Fhooks-menu) configurations |
| `/ide` | Manage IDE integrations and show status |
| `/import [codex\|gemini\|cursor] [--dry-run] [--yes]` | Bring configuration from OpenAI Codex, Google Gemini CLI, or Cursor on your machine into Claude Code, including instruction files, MCP servers, commands, subagents, and skills. In [non-interactive mode](https://code.claude.com/docs/en/headless.md) with `-p`, `/import` lists what it found and gives you the command that confirms the import. Add `--dry-run` to preview without writing anything, or `--yes` to skip the interactive picker. Not available on Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry, or Claude Platform on AWS, or through a [Claude apps gateway](https://code.claude.com/docs/en/claude-apps-gateway#availability-and-limitations). Also unavailable when you turn off [feature-flag fetching](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching). Importing from Cursor requires v2.1.265 or later |
| `/init` | Initialize project with a `CLAUDE.md` guide. Set `CLAUDE_CODE_NEW_INIT=1` for an interactive flow that also walks through skills, hooks, and personal memory files. If `/init` finds OpenAI Codex or Google Gemini CLI configuration, it offers to carry it over with `/import` |
| `/insights` | Generate an HTML report analyzing your recent sessions on this machine: which projects you work in, how you use Claude Code, where things go wrong, and features to try. Not available in [cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web.md). See [Analyze your usage patterns](https://code.claude.com/docs/en/costs.md#analyze-your-usage-patterns) for the report location, retention, and cost |
| `/install-github-app` | Install the Claude GitHub App for a repository, with an optional step to set up [GitHub Actions](https://code.claude.com/docs/en/github-actions.md) workflows and secrets. Walks you through selecting a repo and configuring the integration. Works only with github.com repositories. When your repository's git remote is on gitlab.com or bitbucket.org, the command prints a notice and exits instead of starting setup. To run Claude Code from GitLab pipelines, see [GitLab CI/CD](https://code.claude.com/docs/en/gitlab-ci-cd.md) |
| `/install-slack-app` | Install the Claude Slack app. Opens a browser to complete the OAuth flow |
| `/keybindings` | Open your [keyboard shortcuts](https://code.claude.com/docs/en/keybindings.md) file |
| `/list-agents` | List the subagents, [agent team](https://code.claude.com/docs/en/agent-teams.md) teammates, and other Claude Code sessions Claude can message, with the name to use for each. See [cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging.md). Also available as `/peers`. Teammate rows and the first line showing this session's own name require v2.1.239 or later. Available only in sessions where [cross-session messaging is enabled](https://code.claude.com/docs/en/cross-session-messaging.md#availability) |
| `/login` | Sign in to your Anthropic account |
| `/logout` | Sign out from your Anthropic account |
| `/loop [interval] [prompt]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Run a prompt repeatedly while the session stays open. Omit the interval and Claude [self-paces between iterations](https://code.claude.com/docs/en/scheduled-tasks.md#let-claude-choose-the-interval). Omit the prompt and Claude runs the [built-in maintenance prompt](https://code.claude.com/docs/en/scheduled-tasks.md#run-the-built-in-maintenance-prompt) or your [`loop.md`](https://code.claude.com/docs/en/scheduled-tasks#customize-the-default-prompt-with-loop-md). Example: `/loop 5m check if the deploy finished`. See [Run prompts on a schedule](https://code.claude.com/docs/en/scheduled-tasks.md). Alias: `/proactive` |
| `/mcp [(reconnect\|enable\|disable) (<server>\|all)]` | Manage MCP server connections and OAuth authentication. Run with no argument to open the interactive list, or pass `reconnect`, `enable`, or `disable` with a server name or `all` to change connection state without opening it. `reconnect all` [retries every server that failed or needs authentication](https://code.claude.com/docs/en/mcp.md#retry-failed-servers-yourself). In non-interactive mode (`-p`), `/mcp` with no argument prints a text summary of server status |
| `/memory` | Edit `CLAUDE.md` files, enable or disable [auto memory](https://code.claude.com/docs/en/memory.md#auto-memory), and view auto memory entries |
| `/mobile` | Show QR code to download the Claude mobile app. Aliases: `/ios`, `/android` |
| `/model [model]` | Switch the AI model and save it as your default for new sessions. For models that support it, use left/right arrows to [adjust effort level](https://code.claude.com/docs/en/model-config.md#adjust-effort-level). With no argument, opens a picker; press `s` on a row to switch for the current session only. See [when the new model starts](https://code.claude.com/docs/en/interactive-mode.md#when-claude-code-sends-what-you-queued). Before v2.1.242, it could wait. With `-p`, pass a model argument, which isn't saved as your default; requires v2.1.205 or later |
| `/motion [brief]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Make a new animation from your brief as a [Claude Motion](https://support.claude.com/en/articles/17454997-get-started-with-claude-motion) artifact, for example `/motion an explainer of how our deploy pipeline works`. Available in local sessions in the [Desktop app](https://code.claude.com/docs/en/desktop.md) and in Anthropic-hosted [cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web.md), not in the terminal or IDE extensions. Requires Claude Code v2.1.323 or later and a Team or Enterprise account where the [Motion template is available](https://code.claude.com/docs/en/artifacts.md#start-from-a-slides-design-or-docs-template) |
| `/notifications` | List this session's notifications, such as an expiring login or an MCP server that needs sign-in. Rolling out gradually, so check whether your `/` menu lists it. Requires Claude Code v2.1.348 or later |
| `/output-style [style]` | List [output styles](https://code.claude.com/docs/en/output-styles.md) or switch to one, for example `/output-style concise`. See [Change your output style](https://code.claude.com/docs/en/output-styles.md#change-your-output-style). Requires Claude Code v2.1.269 or later |
| `/passes` | Share a free week of Claude Code with friends. Only visible if your account is eligible |
| `/permissions` | Manage allow, ask, and deny rules for tool permissions. Opens an interactive dialog where you can view rules by scope, add or remove rules, manage working directories, and review [recent auto mode denials](https://code.claude.com/docs/en/auto-mode-config.md#review-denials). You can also view and edit [auto mode classifier rules](https://code.claude.com/docs/en/auto-mode-config.md#edit-rules-from-permissions) from the dialog's **Auto mode** tab. In the desktop app, edit your [settings files](https://code.claude.com/docs/en/auto-mode-config.md#where-the-classifier-reads-configuration) instead. Alias: `/allowed-tools` |
| `/plan [open\|description]` | Have Claude write a plan before it starts the work, in [plan mode](https://code.claude.com/docs/en/permission-modes.md#analyze-before-you-edit-with-plan-mode) or [a sidebar](https://code.claude.com/docs/en/permission-modes.md#plan-in-a-sidebar). Pass an optional description to start with that task, for example `/plan fix the auth bug`. To open the session's plan in the sidebar or your editor, run `/plan open` in a local terminal session. When `/plan open` uses your editor, Claude Code also turns on plan mode |
| `/plugin [subcommand]` | Manage Claude Code [plugins](https://code.claude.com/docs/en/plugins/overview.md). Run with no argument to open the plugin menu, or pass a subcommand such as `list`, `install`, `enable`, or `disable` to act directly. Claude Code can activate a plugin during the install; the [install summary](https://code.claude.com/docs/en/plugins/install.md#install-a-plugin) tells you whether it did or whether to run `/reload-plugins` |
| `/plugin-authoring` | Load the reference Claude works from to [write a mod](https://code.claude.com/docs/en/plugins/mods/create.md#ask-claude-for-a-mod). Claude can load it on its own when you ask for a mod. This is a skill from a [built-in plugin](https://code.claude.com/docs/en/plugins/mods/overview.md#mods-built-into-claude-code), which you can turn off in `/plugin`. Requires Claude Code v2.1.287 or later |
| `/powerup` | Discover Claude Code features through quick interactive lessons with animated demos |
| `/pr-comments [PR]` | Removed in v2.1.91. Ask Claude directly to view pull request comments instead. On earlier versions, fetches and displays comments from a GitHub pull request; automatically detects the PR for the current branch, or pass a PR URL or number. Requires the `gh` CLI |
| `/privacy-settings` | View and update your privacy settings or get a link to them on claude.ai. Only available for Pro, Max, and Ultra plan subscribers |
| `/project [id\|address\|clear] [--save]` | Set the claude.ai Project for this session's usage reports. Requires Claude Code v2.1.345 or later and [feature-flag fetching](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching). Available on Enterprise plans, depending on your organization's [data and compliance setup](https://support.claude.com/en/articles/18251257-track-spend-by-cost-code-with-project-tags). See [Set the claude.ai Project for a session](https://code.claude.com/docs/en/settings-reference.md#set-the-claude-ai-project-for-a-session) |
| `/radio` | Open Claude FM lo-fi radio in your browser. Prints the stream URL when no browser is available |
| `/rate-limit-options` | Show ways to keep working when a claude.ai usage limit blocks a request: wait and [continue automatically when the limit resets](https://code.claude.com/docs/en/interactive-mode.md#wait-for-a-usage-limit-to-reset), add [usage credits](https://code.claude.com/docs/en/costs.md#add-usage-credits-to-your-subscription), or upgrade your plan. Claude Code can also open this menu on its own when you hit a limit at your own terminal. See [Turn automatic continue off](https://code.claude.com/docs/en/interactive-mode.md#turn-automatic-continue-off). Requires a claude.ai subscription. The wait-and-continue rows require Claude Code v2.1.234 or later |
| `/recap` | Generate a one-line summary of the current session on demand. See [Session recap](https://code.claude.com/docs/en/interactive-mode.md#session-recap) for the automatic recap that appears after you've been away |
| `/reload-plugins [--force]` | Reload all active [plugins](https://code.claude.com/docs/en/plugins/overview.md) to apply pending changes without restarting. Reports counts for each reloaded component and flags any load errors. When the reload would change which MCP tools are loaded and invalidate the prompt cache, the command warns and skips unless you pass `--force`. Also available in non-interactive mode (`-p`), the Agent SDK, and the desktop app, where it runs only on input typed directly into the session and doesn't apply plugin MCP server changes; requires Claude Code v2.1.260 or later. See [Apply plugin changes without restarting](https://code.claude.com/docs/en/plugins/cli-reference.md#reload-plugins) |
| `/reload-skills` | Re-scan [skill](https://code.claude.com/docs/en/skills.md) and command directories so skills added or changed on disk during the session become available without restarting. Reports how many skills are available and how many were added or removed |
| `/remote-control` | Make this session available for [Remote Control](https://code.claude.com/docs/en/remote-control.md) from claude.ai. Running it while signed out prints that Remote Control requires a claude.ai subscription and tells you how to sign in. Alias: `/rc` |
| `/remote-env` | Choose the default [cloud environment](https://code.claude.com/docs/en/cloud-environments.md#select-an-environment-from-the-cli) for cloud sessions you start from the CLI |
| `/rename [name]` | Rename the current session and show the name on the prompt bar. Without a name, auto-generates one from conversation history. Also available in non-interactive mode (`-p`). Claude Code caps the name at 200 characters and replaces its control characters and most invisible characters with spaces. If that leaves the name empty, you see `That name is empty once invisible characters are removed. Usage: /rename <name>` |
| `/restart` | Restart Claude Code and resume this session, which applies an installed update. Run it when the footer offers it after an update installs. Requires a Pro, Max, or Ultra plan and a native install on macOS or Linux, not WSL. Requires Claude Code v2.1.288 or later. Alias: `/update` |
| `/resume [session]` | Resume a conversation by ID or name, or open the session picker. [Background sessions](https://code.claude.com/docs/en/agent-view.md) appear in the picker marked with `bg`. Resuming one that is still running, from the picker or by ID or name, [opens that session](https://code.claude.com/docs/en/sessions.md#resume-a-running-background-session): your current conversation moves to the background and this terminal attaches to the running one. Press `←` on an empty prompt to return to agent view, which also lists the conversation you left. Before v2.1.285, Claude Code refused and told you to open the session with `claude attach` or stop it first. Alias: `/continue` |
| `/review [low\|medium\|high\|xhigh\|max\|ultra] [--fix] [--comment] [--include-nits] [--include-pre-existing] [--max-findings n\|all\|default] [pr#\|branch\|path]` | Alias of [`/code-review`](https://code.claude.com/docs/en/code-review-local): reviews the current diff, or a PR number, branch, or path you pass, such as `/review 1234`, and takes the same effort levels and flags. For a deep cloud review, use [`/code-review ultra`](https://code.claude.com/docs/en/ultrareview) |
| `/rewind` | Rewind the conversation and/or code to a previous point, or summarize from a selected message. See [checkpointing](https://code.claude.com/docs/en/checkpointing.md). Aliases: `/checkpoint`, `/undo` |
| `/run` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Launch and drive your project's app to see a change working, not only passing tests. See [Run and verify your app](https://code.claude.com/docs/en/skills.md#run-and-verify-your-app) |
| `/run-skill-generator` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Teach `/run` and `/verify` how to build, launch, and drive your project's app from a clean environment by writing a per-project [skill](https://code.claude.com/docs/en/skills.md#run-and-verify-your-app) |
| `/sandbox` | Toggle [sandbox mode](https://code.claude.com/docs/en/sandboxing.md). Available on supported platforms only |
| `/schedule [description]` | Create, update, list, or run [cloud scheduled tasks](https://code.claude.com/docs/en/routines.md), formerly routines. Claude walks you through the setup conversationally. You can also ask about a [scheduled task's recent runs](https://code.claude.com/docs/en/routines.md#manage-scheduled-tasks-from-the-cli). Alias: `/routines` |
| `/scroll-speed` | Adjust mouse wheel [scroll speed](https://code.claude.com/docs/en/fullscreen.md#mouse-wheel-scrolling) interactively. Available in [fullscreen rendering](https://code.claude.com/docs/en/fullscreen.md) only and not in the JetBrains IDE terminal |
| `/security-review` | Analyze the changes on your current branch for security vulnerabilities. Reviews the diff between your branch and origin's default branch, identifying risks like injection, auth issues, and data exposure. Needs an `origin` remote; if the review fails with an `ambiguous argument` error, see the [error reference](https://code.claude.com/docs/en/errors.md#security-review-fails-without-origin-head) |
| `/setup-bedrock` | Configure [Amazon Bedrock](https://code.claude.com/docs/en/amazon-bedrock.md) authentication, region, and model pins through an interactive wizard. [Hidden from the command menu](https://code.claude.com/docs/en/commands#how-the-command-menu-matches-what-you-type) until `CLAUDE_CODE_USE_BEDROCK=1` is set; type it in full. First-time Amazon Bedrock users can also access this wizard from the login screen |
| `/setup-vertex` | Configure [Google Cloud's Agent Platform](https://code.claude.com/docs/en/google-vertex-ai.md) authentication, project, region, and model pins through an interactive wizard. [Hidden from the command menu](https://code.claude.com/docs/en/commands#how-the-command-menu-matches-what-you-type) until `CLAUDE_CODE_USE_VERTEX=1` is set; type it in full. First-time Google Cloud's Agent Platform users can also access this wizard from the login screen |
| `/ship [level] [pr] [+bot]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Commit and push your work [where `/ship` can](https://code.claude.com/docs/en/ship-command#what-%2Fship-commits-and-pushes), open a GitHub, [GitLab, Bitbucket, or Azure DevOps](https://code.claude.com/docs/en/ship-command.md#set-up-%2Fship-and-%2Fsteward) pull request if your branch has none, then review the change. Claude then watches the pull request in this session and pushes fixes for review feedback and failing checks. `/ship stop` ends the watch. See [Get a pull request ready with `/ship`](https://code.claude.com/docs/en/ship-command). If the command is missing, see [Troubleshooting](https://code.claude.com/docs/en/ship-command-troubleshooting.md) |
| `/ship:review` | Alias for [`/code-review`](https://code.claude.com/docs/en/code-review-local) |
| `/simplify [target]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Review the changed code for cleanup opportunities and apply the fixes. Four review [agents](https://code.claude.com/docs/en/sub-agents.md) run in parallel, covering reuse of existing helpers, simplification, efficiency, and whether the change is at the right level of abstraction. The review doesn't look for correctness bugs. Use `/code-review` to find bugs. Pass a path or PR reference to review a specific target |
| `/skill-doctor` | Show what each of your [skills](https://code.claude.com/docs/en/skills.md) costs in context and how often it gets used, so you can [find skills to turn off](https://code.claude.com/docs/en/skills.md#find-unused-skills). Requires Claude Code v2.1.252 or later and [feature-flag fetching](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching) |
| `/skills` | List available [skills](https://code.claude.com/docs/en/skills.md). Type to filter the list by name, description, or source. Press `t` to sort by token count, `Space` or `Enter` to [cycle a skill's visibility to Claude and the `/` menu](https://code.claude.com/docs/en/skills#override-skill-visibility-from-settings), and `Esc` to save and close. You can't cycle plugin skills, skills whose frontmatter sets `disable-model-invocation: true`, or skills with a `skillOverrides` entry in managed settings or the `--settings` flag |
| `/slides [brief]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Make a new presentation as a [Claude Slides](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them#h_11d5a9a5fa) artifact filled from your brief, for example `/slides a quarterly review of the platform team`. Requires Claude Code v2.1.265 or later, a session where [artifacts are available](https://code.claude.com/docs/en/artifacts.md#availability), and an account where the [Slides template is available](https://code.claude.com/docs/en/artifacts.md#start-from-a-slides-design-or-docs-template); otherwise the command doesn't appear. Available on the Anthropic API. On Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry, and Claude Platform on AWS, artifacts aren't available, so the command is unavailable there |
| `/stats` | Alias for `/usage`. Opens on the Stats tab |
| `/status` | Open the Settings interface on the Status tab, showing version, model, account, and connectivity. A `Session kind` row reads `background job · attached` or `background job · unattended` in a [background session](https://code.claude.com/docs/en/agent-view.md), depending on whether a terminal is attached, and `interactive` in any other session. Works while Claude is responding |
| `/statusline` | Configure Claude Code's [status line](https://code.claude.com/docs/en/statusline.md). Describe what you want, or run without arguments to auto-configure from your shell prompt |
| `/steward [pr] [+bot]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Watch your open pull request on GitHub, GitLab, Bitbucket, or Azure DevOps in this session and push fixes for review feedback and failing checks. Skips the review that [`/ship`](https://code.claude.com/docs/en/ship-command) runs first. `/steward stop` ends the watch. See [Watch without a review using `/steward`](https://code.claude.com/docs/en/ship-command#start-a-watch-with-%2Fsteward). If the command is missing, see [Troubleshooting](https://code.claude.com/docs/en/ship-command-troubleshooting.md). Alias: `/ship:steward` |
| `/stickers` | Check Claude Code sticker availability |
| `/stop` | Stop the [background session](https://code.claude.com/docs/en/agent-view.md) you're attached to, or the one you send it to as a [peek reply](https://code.claude.com/docs/en/agent-view.md#peek-and-reply); the transcript and any worktree are kept. To detach without stopping, use `/exit` or press `←` |
| `/subtask <task>` | Spawn a [forked subagent](https://code.claude.com/docs/en/sub-agents.md#fork-the-current-conversation): a background subagent that inherits the full conversation and works on the task while you keep working. Its result returns to this conversation when it finishes. To copy the conversation into a separate background session instead, use `/fork`. When [agent view is turned off](https://code.claude.com/docs/en/agent-view.md#turn-off-agent-view), `/subtask` isn't available and `/fork` spawns the forked subagent instead |
| `/tags [tag=value ...\|clear]` | Choose up to five of your admin's tags for this session's usage reports. Run `/tags` alone to pick from a list. Available on Enterprise plans, depending on your organization's [data and compliance setup](https://support.claude.com/en/articles/18251257-track-spend-by-cost-code-with-project-tags). Requires Claude Code v2.1.345 or later, a claude.ai sign-in, [feature-flag fetching](https://code.claude.com/docs/en/env-vars.md#features-that-need-feature-flag-fetching), and a tag with predefined values that's **Optional** or **Required** for **Chats and sessions**. Not available in [cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web.md) |
| `/tasks` | View and manage background work in the current session, including subagents that have finished. Also available as `/bashes` |
| `/team-onboarding` | Generate a team onboarding guide from your Claude Code usage history. Claude analyzes your sessions, commands, and MCP server usage from the past 30 days. It produces a markdown guide a teammate can paste as a first message to get set up quickly. For claude.ai subscribers on Team and Enterprise plans, it can also return a share link teammates can open directly in Claude Code |
| `/teleport` | Pull a [cloud session](https://code.claude.com/docs/en/claude-code-on-the-web.md#from-cloud-to-terminal) into this terminal. Opens a picker, then loads the conversation. Also available as `/tp`. Requires a claude.ai subscription |
| `/terminal-setup` | [Install a Shift+Enter keybinding for newlines](https://code.claude.com/docs/en/terminal-config.md#enter-multiline-prompts) in VS Code, Cursor, Devin Desktop, Alacritty, or Zed. In Apple Terminal, [turn off the audible bell](https://code.claude.com/docs/en/terminal-config.md#enable-option-key-shortcuts-on-macos) instead. In iTerm2, [turn on clipboard access so that `/copy` works](https://code.claude.com/docs/en/terminal-config#enable-option-key-shortcuts-on-macos) |
| `/theme` | Change the color theme. Includes an `auto` option that matches your terminal's light or dark background, light and dark variants, colorblind-accessible (daltonized) themes, ANSI themes that use your terminal's color palette, and any [custom themes](https://code.claude.com/docs/en/terminal-config.md#create-a-custom-theme) from `~/.claude/themes/` or plugins. Select **New custom theme…** to create one |
| `/tui [classic\|fullscreen]` | Set the terminal UI renderer and relaunch into it. `fullscreen` enables the [flicker-free alt-screen renderer](https://code.claude.com/docs/en/fullscreen.md). `default`, or `classic` on v2.1.327 or later, selects the classic renderer. With no argument, prints the active renderer |
| `/ultraplan <prompt>` | Removed. Use [plan mode](https://code.claude.com/docs/en/permission-modes.md#analyze-before-you-edit-with-plan-mode) instead. Previously sent a planning task to a [cloud session](https://code.claude.com/docs/en/claude-code-on-the-web.md) for review in your browser |
| `/ultrareview [PR or branch]` | Run a deep, multi-agent code review in a cloud sandbox with [ultrareview](https://code.claude.com/docs/en/ultrareview.md). Pass a PR reference to review that pull request, or a base branch or commit to change the comparison base. The preferred invocation is `/code-review ultra`, and `/ultrareview` is an alias. Includes 3 free runs on Pro, Max, and Ultra, then requires [usage credits](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans) |
| `/update-config [request]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Describe a settings change, such as allowing a command, setting an environment variable, or adding a [hook](https://code.claude.com/docs/en/hooks.md), and Claude edits the matching [`settings.json`](https://code.claude.com/docs/en/settings) file. For options such as theme and model, use `/config` instead |
| `/upgrade` | Open the upgrade page in your browser to switch to a higher plan tier. When no browser can open the page, for example over SSH, the command prints the page's URL above its sign-in prompt. Printing the URL requires Claude Code v2.1.323 or later |
| `/usage` | Show session cost, plan usage limits, and activity stats. On a Pro, Max, Ultra, Team, or Enterprise plan, includes a [breakdown of what counts against your plan limits](https://code.claude.com/docs/en/costs.md#plan-usage-breakdown). Behind a Claude apps gateway that tracks spend, shows [your spend through the gateway](https://code.claude.com/docs/en/claude-apps-gateway-spend-limits.md#usage-warnings-in-claude-code). `/cost` and `/stats` are aliases |
| `/usage-credits` | Configure usage credits, or request them from your admin, when you hit a limit. Opens your [usage-credits billing settings](https://code.claude.com/docs/en/costs.md#add-usage-credits-to-your-subscription) in the browser. Team and Enterprise members without billing access instead send a usage-credits request to their admin from the CLI. At a terminal where no browser can open the page, for example over SSH, the command prints the URL. Printing it requires Claude Code v2.1.205 or later. Previously `/extra-usage` |
| `/verify` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Confirm a code change does what it should by building your project's app, running it, and observing the result, rather than relying on tests or type checks. See [Run and verify your app](https://code.claude.com/docs/en/skills.md#run-and-verify-your-app) |
| `/vim` | Removed in v2.1.92. To toggle between Vim and Normal editing modes, use `/config` → Editor mode |
| `/voice [hold\|tap\|off]` | Toggle [voice dictation](https://code.claude.com/docs/en/voice-dictation.md), or enable it in a specific mode. Requires a Claude.ai account |
| `/web-setup` | Connect your GitHub account for [cloud sessions](https://code.claude.com/docs/en/web-quickstart.md#connect-from-your-terminal) using your local `gh` CLI credentials |
| `/whiteboard [brief]` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Make a new whiteboard from your brief as a [Claude Whiteboards](https://support.claude.com/en/articles/18324319-get-started-with-claude-whiteboards) artifact, for example `/whiteboard a service map of the checkout flow`. Requires Claude Code v2.1.323 or later, a session where [artifacts are available](https://code.claude.com/docs/en/artifacts.md#availability), and an account where the [Whiteboards template is available](https://code.claude.com/docs/en/artifacts.md#start-from-a-slides-design-or-docs-template). When your organization has that template off, the command doesn't appear, so ask an Owner to [turn it on](https://support.claude.com/en/articles/16994751-artifacts-admin-guide-for-team-and-enterprise-plans#h_6e06d8f1a8) |
| `/workflow-authoring` | **[Skill](https://code.claude.com/docs/en/skills.md#bundled-skills).** Load the reference for writing [dynamic workflow](https://code.claude.com/docs/en/workflows.md) scripts: the script API, resume behavior, quality patterns, and worked examples. Claude normally loads it on its own before writing a script; run it yourself before [editing a saved script by hand](https://code.claude.com/docs/en/workflows.md#edit-a-saved-script). Available when dynamic workflows are enabled, and requires Claude Code v2.1.248 or later |
| `/workflows` | Open the [workflow](https://code.claude.com/docs/en/workflows.md#watch-the-run) progress view to watch, pause, resume, or save running and completed workflows |

### 不能从旧教程直接抄的例子

- 2.1.349 已移除 `/design consent`、`/design revoke` 和 `/design-login`。`/design` 设计画布仍是独立的技能入口。
- `/advisor` 已弃用，官方计划从 2027 年 1 月起停用。新流程避免依赖它。
- `/ultraplan` 已移除，应使用 `/plan`。
- `/pr-comments` 已移除，改为直接让 Claude 查看 PR/MR 评论。
- `/vim` 已移除，使用 `/config` → Editor mode 或 `editorMode`。
- `/extra-usage` 已改名为 `/usage-credits`。
- `/review` 现在是 `/code-review` 的别名；深度云审查优先使用 `/code-review ultra`。
- `/fork` 与 `/subtask` 在新版本中分工不同：前者复制到独立后台会话，后者把 forked subagent 结果回传当前会话。

---

## 七、重点命令的中文速查

### 会话和上下文

```text
/config [key=value ...]   查看或改变支持的设置
/changelog                搜索发布记录
/notifications            查看当前会话通知（逐步开放）
/model [model]            切换模型；s 只切当前会话
/effort [level|auto]      调整 effort；支持 ultracode
/autocompact [tokens]     设置当前模型的压缩窗口
/context [all]            检查上下文用量
/compact [instructions]   压缩上下文
/clear [name]             开始空会话
/resume [session]         恢复会话
/rewind                   回到对话或代码检查点
/export [filename]        导出纯文本转录
```

### 研究、实现、审查

```text
/plan [open|description]  查看现有计划或提出计划任务
/deep-research <question> 多角度搜索并交叉核验来源
/batch <instruction>      拆分 5～30 个独立单元并行执行
/run                      启动并操作项目应用
/verify                   构建、运行并检查变更效果
/code-review [level]      审查 diff、PR 或分支
/security-review           查安全风险
/simplify [target]        查重复和不必要复杂度
```

### 并行和会话

```text
/background [prompt]      当前会话后台运行
/fork [prompt]            复制成新的后台会话
/subtask <task>           forked subagent，结果回主会话
/agents                   管理 subagent 定义提示
/list-agents              列出可通信会话/teammate
/tasks                    管理当前后台任务
/workflows                查看 workflow 进度
/goal [condition|clear]   跨 turn 持续到目标完成
```

### 扩展与连接

```text
/mcp [(reconnect|enable|disable) (<server>|all)]  管理连接
/skills                   查看 Skill、成本和可见性
/plugin [subcommand]      安装、启用、配置 Plugin
/reload-skills            重新扫描技能目录
/reload-plugins           重新加载已启用插件
/hooks                    查看 Hook 配置
/import [codex|gemini|cursor] 导入其他 CLI 配置
/ide                      管理 IDE 集成
```

---

## 八、遇到英文界面时的三步判断法

1. **先看来源**：built-in、Skill、Plugin、MCP 还是 Agent。
2. **再看状态**：connected、deferred、failed、running、blocked、waiting 的含义不同。
3. **最后看动作**：它是查看、读取、写文件、执行命令、访问外部服务，还是请求权限。

不要仅凭颜色或图标判断安全性；展开详细转录，确认完整路径、命令、参数和权限规则。

---

## 九、常见排错流程

### 命令显示 Unknown command

```text
claude --version
/help
```

再检查命令是否是旧版本、插件命令、MCP prompt、被 `--disable-slash-commands` 关闭，或因组织策略/Provider 不可用。`/help` 和官方 Commands 页都没有时，不要继续尝试旧别名。

### Skill 列表为空或数量突然变化

检查作用域、front matter、`skillOverrides`、Plugin 是否启用、是否处于 `--safe-mode`/`--bare`、是否禁用了 feature flags 或 Claude.ai 同步。运行 `/doctor`、`/skill-doctor`，必要时重启或 `/reload-skills`。

### Plugin 载入失败

```text
/plugin errors
claude plugin validate ./my-plugin
claude plugin list --json
/reload-plugins
```

确认 manifest、依赖版本、hook 退出码、MCP 连接和 marketplace policy。

### MCP failed 或认证循环

```text
/mcp reconnect <server>
claude --debug=mcp
```

不要先删除 `~/.claude.json`。先检查 OAuth 缓存、环境变量、URL、stdio 进程输出、组织 allow/deny 和服务器日志。

### 后台 agent 一直等待

用 `/tasks` 查任务状态，用 `claude agents` 找独立会话。附着到后台会话时，`/stop` 会停止该会话并保留转录和工作树。只想离开而继续运行，可用 `/exit` 或左方向键。

### 输出太多、上下文迅速上涨

先 `/focus` 或 `/context`，再关闭不用的 MCP/Skill；把研究交给 subagent；在阶段边界 `/compact`。不要用 `--verbose` 作为日常模式，它适合排障和 headless stream-json。

---

## 十、建议的安装后检查清单

```text
1. claude --version 与 npm/原生安装来源一致
2. /status 能说明当前 provider、模型和凭据来源
3. /context 能看到预期 CLAUDE.md/rules/memory
4. /mcp 只启用必要 server，并能成功调用一个工具
5. /skills 能看到需要的 Skill，成本可接受
6. /plugin Errors 为空或每条错误都已理解
7. /permissions 的 allow/ask/deny 符合项目边界
8. 用一个只读任务 + 一个小编辑 + 一个测试完成闭环
```

---

## 十一、参考资料

- [斜杠命令](https://code.claude.com/docs/en/commands)、[命令行参数](https://code.claude.com/docs/en/cli-reference)、[交互快捷键](https://code.claude.com/docs/en/interactive-mode)
- [Skills](https://code.claude.com/docs/en/skills)、[MCP](https://code.claude.com/docs/en/mcp)、[插件参考](https://code.claude.com/docs/en/plugins/cli-reference)
- [插件清单](https://code.claude.com/docs/en/plugins/manifest-reference)、[插件安装与排错](https://code.claude.com/docs/en/plugins/install)、[后台会话](https://code.claude.com/docs/en/agent-view)
- [权限](https://code.claude.com/docs/en/permissions)、[PR 跟进](https://code.claude.com/docs/en/ship-command)、[VS Code](https://code.claude.com/docs/en/vs-code)
- [桌面端](https://code.claude.com/docs/en/desktop)
- [官方更新日志](https://code.claude.com/docs/en/changelog)、[GitHub Releases](https://github.com/anthropics/claude-code/releases)、[npm 版本与渠道](https://registry.npmjs.org/@anthropic-ai/claude-code)
