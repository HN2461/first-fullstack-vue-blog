---
title: "第 01 篇：Codex CLI 第一日开发实战"
slug: "ai-agent-codex-codex-cli-10e9408b"
summary: "从安装、登录和项目可信检查开始，用一个真实文案改动练习只读定位、人工审批、局部编辑、差异复核和测试。附 0.180.0 命令与旧版排错方法。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "CLI"
  - "Codex"
  - "开发工作流"
  - "程序员上手"
  - "终端界面"
status: "published"
sortOrder: 10
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf4c"
originalSlug: "ai-agent-codex-codex-cli-10e9408b"
originalStatus: "published"
publishedAt: "2026-06-04T13:41:34.297Z"
updatedAt: "2026-11-17T15:01:25.224Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 01 篇：Codex CLI 第一日开发实战

> 2026-12-23 更新。以 Codex CLI 0.180.0 为例，讲清第一轮开发怎么选权限、怎么验证结果。文中标有 `/` 的命令输入到 Codex 会话，其余命令在终端执行。

[[toc]]

在一个已有 Git 仓库里，让 Codex 找到一行文案的来源，改好它，交出你能独立核对的差异。第一轮做到这里就够了。下面以 Windows PowerShell 和一套前后端分开的博客为例，其他项目替换目录和测试命令即可。

## 1. 先分清已安装版本和可安装版本

如果终端已经能用 Codex，先运行下面的只读检查。`npm view` 访问软件源，`codex --version` 检查当前实际执行的程序。两者版本可以不同。

```powershell
Get-Command codex -All | Select-Object CommandType, Source
where.exe codex
codex --version
npm view @openai/codex version --registry=https://registry.npmjs.org
codex exec --help
```

| 看到的结果 | 说明 | 接下来做什么 |
|---|---|---|
| 找不到 `codex` | 可能尚未安装，或当前终端没有读到新的 PATH | 新开终端再查一次，仍缺失才安装 |
| 同时列出 `codex.ps1` 和 `codex.cmd` | 一个 npm 安装可带多个入口 | 比较所在目录，先判断是否真的装了两份 |
| npm 显示 0.180.0，本机显示 0.177.4 | 这是本文核对时的真实情况 | 先以本机帮助为准，避免照抄新版参数 |
| CLI 和 VS Code 版本号完全不同 | 扩展、桌面包与 PATH 分别更新 | 不要为追齐版本号反复重装 |

第一次安装可选官方独立安装器或 npm。下面给出 npm 路径，需要可用的 Node.js 和 npm。macOS、Linux 和 WSL 中可用 `command -v codex`、`type -a codex` 排查路径。独立安装器的下载方式见[固定版本 README](https://github.com/openai/codex/blob/rust-v0.180.0/README.md)，执行远程脚本前先核实来源和内容。已经选定一种安装方式时，沿用该方式维护。

```powershell
node --version
npm --version
npm install -g @openai/codex@latest
codex --version
```

如需复现文中的帮助，把包版本写成 `@openai/codex@0.180.0`。想更新现有 CLI，先看 `codex update --help`。该版本在开启自动更新时也会更新受管后台服务，重启可能中断运行中或排队的工作，先保存并核对任务。本文用单独解压的稳定包查帮助，保留了 PATH 上的旧版本。

### 登录只需要做一次检查

```powershell
codex login status
codex doctor --summary
```

若尚未登录，在自己的终端运行 `codex login`，按组织允许的方式完成登录，再查状态。远程开发机没有浏览器时，先看 `codex login --help` 是否支持 `--device-auth`，只在自己发起的流程里使用设备码。不要把码、密钥或认证文件发到对话里。登录成功后还要验证模型和项目权限，MCP 授权另算。

## 2. 从仓库根目录开始，先留一份干净的对照

在目标项目目录执行下列命令。第一行的路径应是预期仓库，最后三行用来记下已有改动。`git diff` 默认不包含已暂存内容，未跟踪文件要另看状态。

```powershell
git rev-parse --show-toplevel
git branch --show-current
git status --short --branch
git diff --stat
git diff --cached --stat
```

第一次接触陌生仓库，先人工看根目录说明、`AGENTS.md`、`.codex/config.toml`、Hooks、MCP 启动命令以及将要运行的包脚本。首次遇到信任提示时，依据自己刚刚审阅的内容决定。可以先从限制本地命令写入的会话开始。

```powershell
codex --sandbox read-only --ask-for-approval never
```

这组参数限制命令写入并关闭提权询问。它不保证所有联网和外部工具都关闭，也无法代替对不可信仓库的隔离。不要把私密项目交给未获准处理数据的服务。

### 为什么有写权限，项目里的 MCP 仍没出现

项目是否可信决定是否加载其配置和工具。`workspace-write` 管的是命令的写入范围。0.169.0 起非交互执行也修正了这两项的关系。`codex exec --trust` 和 `codex review --trust` 会保存信任，可能允许项目指定的 MCP 命令在沙箱之外启动。即使同时使用 `--ephemeral` 也会保留，且不会覆盖已明确标为不可信的项目。日常第一轮无需加这个参数。

## 3. 进入会话先看模型、目录和权限

首次进入时，先找下面四类信息。不同版本的排列会变化。

```mermaid
flowchart LR
  A["Codex CLI 第一屏"] --> B["模型 / 推理强度<br/>这轮用哪种能力"]
  A --> C["当前目录<br/>是不是目标仓库根目录"]
  A --> D["权限 / 沙箱提示<br/>能不能写文件、跑命令"]
  A --> E["输入框与快捷提示<br/>输入 / 看命令，输入任务让它行动"]
```

不要把欢迎语当正文读。
真正影响第一轮任务的只有这些：

1. 模型是不是你想用的
2. 当前目录是不是目标仓库
3. 权限是不是足够但不过度
4. 你准备输入的是开发任务，不是普通闲聊

第一天养成一个习惯：
每次启动 Codex，先扫模型、目录和权限，再输入任务。

---

## 4. 第一次提问，先找证据

第一轮不要让它直接“大改项目”。
先用这句：

```text
先不要修改任何文件。
请先阅读这个仓库，然后告诉我：
1. 这是个什么项目
2. 主要目录怎么分工
3. 开发入口、路由入口和构建脚本在哪里
4. 如果我要改首页或笔记详情页，先看哪几个文件
```

在回答中找一个你能核实的结论。例如它说首页文案来自接口，就让它列出路由、页面组件、请求方法和响应字段。用编辑器打开它提到的文件，对照一条真实调用链。若它报了一个根本不存在的脚本，先纠正工作目录。

## 5. 模型、推理强度和使用成本分别确认

在会话内输入 `/model` 查看能选的模型和推理强度，再用 `/status` 对照本线程。0.177.3 将随包目录默认模型改为 GPT-6.3 Astra，0.178.0 对符合条件且没有配置模型的消费和商业账号调整新聊天默认值。旧线程、自定义 Provider、显式模型和组织策略可能令你看到其他结果。

第一次定位文字用现有默认值即可。遇到多个目录互相调用、缓存让新值没生效之类的问题，先补充复现步骤和实际输出，再尝试更高的推理强度。`--effort` 在 0.180.0 的 `exec` 和 `review` 帮助里，交互入口仍可通过 `/model` 选择。不要把目录里的最大窗口、任务完成时间或费用写成所有账号的保证。

## 6. 从只读切换到可以修改的会话

确认要动的文件后，可通过 `/permissions` 选合适的权限，或退出并按明确的配置重开。若希望需要审批的请求交给本人，在用户配置中核对以下三个键。已有同名键时改原值，放在第一个表头之前，避免落进 `[mcp_servers.demo]` 等子表。

```toml
sandbox_mode = 'workspace-write'
approval_policy = 'on-request'
approvals_reviewer = 'user'
```

| 问题 | 哪一项负责 | 容易误读的地方 |
|---|---|---|
| 在哪里运行、能写到哪儿 | `sandbox_mode` | 工作区可写不等于每个动作都能执行 |
| 何时发出审批请求 | `approval_policy` | `on-request` 允许按需请求，常规写入可能直接完成 |
| 已发出的请求交给谁 | `approvals_reviewer` | 0.180.0 符合条件的工作区写入会话默认可能由自动审核器处理 |

重新打开会话，查看 `/status`、`/permissions` 和 `/debug-config`。受管策略可能约束选择。`never` 会让无法获准的命令直接失败，不能靠它取得额外权限。不要靠关掉沙箱来解决路径拼错、依赖未装或账号没权限的问题。

## 7. 会话里先用哪些斜杠命令

先不要背完整命令表。
第一天最常用的是下面这些：

| 命令 | 什么时候用 |
|---|---|
| `/status` | 看当前模型、审批策略、可写目录、上下文容量 |
| `/model` | 临时切模型或推理强度 |
| `/permissions` | 临时调权限 |
| `/diff` | 看工作树差异，可能包含他人改动 |
| `/review` | 让 Codex 审查当前工作树 |
| `/mcp` | 看外部工具有没有连上 |
| `/plugins` | 看插件和插件来源 |
| `/skills` | 看当前可用的工作套路 |
| `/debug-config` | 配置和策略不符合预期时看层级诊断 |
| `/compact` | 长会话压缩上下文 |
| `/plan` | 大任务先整理方案 |

把命令按用途分，会比硬背轻松很多：

```mermaid
flowchart LR
  A["/ 命令"] --> B["看状态<br/>/status /debug-config"]
  A --> C["控本轮<br/>/model /permissions /compact"]
  A --> D["看改动<br/>/diff /review"]
  A --> E["查扩展<br/>/mcp /plugins /skills"]
  A --> F["规划与线程<br/>/plan /new /resume"]
```

看到陌生命令时，不要猜来源。
先去 `/status`、`/plugins`、`/skills`、`/mcp` 反查它属于哪一层。
如果某个 slash command 在你的版本里不存在，以当前 `/` 菜单为准，不要按旧截图硬找。

---

## 8. 完成一个可以验收的文案修改

假设首页出现两处“最近更新”，只把文章列表上方那一处改成“最新文章”。在上一步的只读会话中先提出定位请求。

```text
找出首页文章列表上方“最近更新”的最终来源。列出对应文件、组件名、
是否受后台配置或语言包覆盖，并说明另一处同名文案在哪里。不要修改。
```

决定允许写入后，在目标会话中给出准确范围。若新开了会话，带上刚核对的文件名和组件名。

```text
只把首页文章列表上方的“最近更新”改成“最新文章”。保留侧栏同名项、
样式、接口及已有工作区改动。先检查对应测试和 package.json。
运行相关的现有验证并报告命令、退出结果和未覆盖项。不要暂存、提交或推送。
若该文字由线上设置提供，停在证据和建议，不改数据库。
```

### 用 Git 和测试复核回答

```powershell
git status --short
git diff --stat
git diff --check
git diff --cached --stat
git diff -- frontend/src
```

把上面的目录换成实际受影响目录。如果改动已在暂存区，再看 `git diff --cached -- 对应文件`。预期只有文案及必要的断言变化，原有暂存内容应保持原样。`git diff --check` 主要检查空白错误，不能证明页面显示正确。

在本博客这样的独立前端项目里，先用 `npm --prefix frontend run` 列出已有脚本。需要编译且依赖已安装时，再用 `npm --prefix frontend run build`。若项目政策限制浏览器操作，就把真实界面显示列为待验收项。碰到差异超出范围时，要求只撤回刚才那一段编辑，保留先前修改。

### 什么时候用一次性命令

只想取得一次结论，可以从仓库根目录运行下面的示例。第一条适合只读定位，第二条审查当前工作树，会把已暂存、未暂存和未跟踪变更都纳入考虑。先确认没有无关或敏感文件。

```powershell
codex exec --sandbox read-only --web-search disabled --no-read-memories "列出首页文案来源和可用测试，不修改文件"
codex review --uncommitted --effort medium
```

这两条会实际请求模型，可能计入用量。`--web-search disabled` 限制内置搜索，`--no-read-memories` 限制本次读取保存的记忆。较旧客户端遇到 `unexpected argument` 时，先对照子命令帮助。

## 9. `/status` 和错误提示：排错先定位层级

官方文档里 `/status` 用来确认当前模型、审批策略、可写目录和上下文容量。
所以你觉得 Codex “不对劲”时，第一反应不是重装，而是先看 `/status`。

```mermaid
flowchart TD
  A["Codex 不对劲"] --> B["先跑 /status"]
  B --> C["模型 / 推理强度是否对"]
  B --> D["当前目录是否对"]
  B --> E["审批策略 / 可写目录是否对"]
  B --> F["上下文容量是否快满"]
  A --> G["再看错误关键词"]
  G --> H["path / directory = 路径层"]
  G --> I["permission / sandbox = 权限层"]
  G --> J["auth / login = 登录层"]
  G --> K["provider / model = 服务线路层"]
  G --> L["mcp / tool = 外部工具层"]
```

常见关键词可以这样翻：

| 关键词 | 优先怀疑 |
|---|---|
| `path` / `directory` | 路径不存在、Windows / WSL 路径混用 |
| `permission` / `sandbox` | 权限模式或沙箱限制 |
| `auth` / `login` | 登录态、API key、keyring |
| `provider` / `model` | 模型提供方或模型名不匹配 |
| `mcp` / `tool` | 外部工具启动失败或没授权 |
| `node` / `npm` | Node 运行时、PATH、代理终端环境 |

排错顺序：

1. `/status`
2. `/debug-config`
3. 当前目录和权限
4. 用户 `~/.codex/config.toml`
5. 项目 `.codex/config.toml`
6. 登录态、provider、MCP
7. 最后才考虑重装或升级

---

## 10. VS Code 插件、脚手架和桌面 App 怎么放进主线

同一个改动可以跨入口接力。

| 入口 | 最适合干什么 | 不适合干什么 |
|---|---|---|
| CLI | 排错、读仓库、看状态、跑命令、核配置 | 只看终端输出就确认页面布局 |
| VS Code 插件 | 贴着代码改文件、引用当前编辑器上下文、处理局部 TODO | 脱离项目做大范围资料整理 |
| 脚手架 / 插件体系 | 把固定能力打包复用，比如 skills、MCP、项目模板 | 替代基础权限和配置理解 |
| 桌面 App | Worktrees、Review、内置终端、浏览器预览、长任务和本地/云端切换 | 忽略 Git 状态后直接全自动大改 |

最推荐的日常开发流：

```mermaid
flowchart LR
  A["CLI<br/>确认模型、目录、权限、MCP"] --> B["VS Code 插件<br/>贴着文件做具体修改"]
  B --> C["桌面 App<br/>承接 worktree、review、长任务"]
  C --> D["统一看 diff / review / test"]
```

如果三端表现不一致，先查这 4 个：

1. 三边打开的是不是同一个仓库
2. CLI 在 Windows-native 还是 WSL
3. `CODEX_HOME` 是否一致
4. 桌面 App 是否在 worktree，而 CLI 在原目录

---

## 11. 程序员第一周最容易踩的坑

1. 装了多份 Codex，却不知道 PATH 里哪份生效
2. 第一轮就让它大改，不让它先读项目
3. 没看 `/status`，就开始改 `config.toml`
4. 把“模型不合适”“权限不够”“路径不对”“MCP 没连上”混成一个问题
5. 改完只看回答，不看 `/diff` 和测试结果
6. 一上来研究第三方线路，反而没跑通基础工作流

---

## 12. 读完这篇后下一步看什么

如果主人刚跑通第一轮任务，下一步按这个顺序：

1. [第二篇：Codex CLI 英文终端界面翻译与排错](/console/articles/ai-agent-codex-codex-cli-64e9fd24)
   解决“终端里这些英文、菜单、插件、skills、错误提示到底怎么看”。
2. [第三篇：Codex 配置总手册](/console/articles/ai-agent-codex-codex-edeadb5e)
   解决“为什么配置会覆盖、为什么改了不生效”。
3. [第六篇：Codex 命令与配置文件速查](/console/articles/ai-agent-codex-codex-9cf3fc01)
   当命令和字段速查表用。
4. [第五篇：Codex CLI / 插件 / App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17)
   解决 CLI、VS Code 插件、桌面 App 之间怎么联动。
5. [第 08 篇：Codex 桌面 App 当前功能与 Windows 实战](/console/articles/ai-agent-codex-desktop-app-windows-workflow-20260726)
   了解桌面端的多文件夹项目、Voice、Local / Worktree、PR Chat、Browser、Computer Use、Scheduled tasks、Remote、插件与 Windows 工作流。

第三方线路、rpcod、Packy、yunyi 这些不要放在第一天主线里硬背。

## 版本与依据

- OpenAI 发布说明　[0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0)、[0.177.3](https://github.com/openai/codex/releases/tag/rust-v0.177.3)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[安装说明](https://github.com/openai/codex/blob/rust-v0.180.0/README.md)、[命令入口](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/main.rs)、[配置字段定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)、[非交互参数](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/exec/src/cli.rs)
- [npm 版本标签](https://registry.npmjs.org/-/package/@openai%2fcodex/dist-tags)会动态变化，本文核对时 `latest` 为 `0.180.0`，`alpha` 为 `0.181.0-alpha.9`。
