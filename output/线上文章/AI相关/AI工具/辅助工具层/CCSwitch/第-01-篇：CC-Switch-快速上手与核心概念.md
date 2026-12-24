---
title: "第 01 篇：CC Switch 快速上手与核心概念"
slug: "ai-ccswitch-ccswitch-82653641"
summary: "从安装到第一条可验证请求，讲解 CC Switch v4.0.61 的 19 个受管应用、直连与路由、四种聚合入口、Claude Code 模型绑定、Codex 重启和安全回退。"
category: "CCSwitch"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "辅助工具层"
  - "CCSwitch"
tags:
  - "MCP"
  - "CCSwitch"
  - "AI CLI"
  - "配置管理"
  - "中转服务商"
  - "Provider"
status: "published"
sortOrder: 10
cover: ""
originalId: "6a2d291d8a2b1c68f2cac05a"
originalSlug: "ai-ccswitch-ccswitch-82653641"
originalStatus: "published"
publishedAt: "2026-05-30T11:24:47.588Z"
updatedAt: "2026-11-14T08:00:00.000Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 01 篇：CC Switch 快速上手与核心概念

> 2026-12-24 核对，适用 CC Switch `v4.0.61`。首次使用建议只接入一个应用和一家供应商，完成一次真实请求后再开路由。这样出了问题，可以区分凭据失效、配置写错和本地服务未启动。

[[toc]]

## 1. 先确认你想切换什么

假设你有两家能提供相同模型的服务商。今天只想从 A 换到 B，就在应用的直连页切卡。要让 A 失败后自动尝试 B，就检查该应用的路由和故障转移设置。希望在一个模型菜单里同时看见两家的模型，再用聚合。

| 模式 | 客户端把请求发给谁 | 切换动作 | 依赖条件 |
| --- | --- | --- | --- |
| 直连 | 当前卡片指定的上游 | 把当前供应商关键字段写进应用配置 | 应用能直接使用上游协议，重读配置后生效 |
| 路由 | 本机 CC Switch，再由它转发 | 修改路由目标，可按应用配置故障转移 | 保持本地路由服务运行，Claude Desktop 不做故障转移 |
| 聚合 | 本机 CC Switch 按所选模型分发 | 选择模型，或更换默认供应商 | 保持本地服务运行，聚合不执行故障转移 |

同一应用同时使用一种模式。Claude Code 与 Codex 可以分别选用不同模式。选择连接方式前先看应用类型，不能把每个侧栏图标都当作一个支持路由的客户端。

### 19 个应用按配置行为分组

| 类型 | 应用 | 操作结果 |
| --- | --- | --- |
| 切换式，支持聚合 | Claude Code、Claude Desktop、Codex、Antigravity CLI | 可在直连、路由和聚合之间选择 |
| 切换式，支持路由 | Gemini CLI、Grok Build | 可直连或路由，不能套用聚合步骤 |
| 共存式 | OpenCode、OpenClaw、Hermes、Pi、Oh My Pi、MiniMax Code、Kimi Code、DeepSeek Harness、WorkBuddy、CodeBuddy CLI、ZCode、Qoder CLI | 将选中的供应商加入原生配置，多家可以并存，实际模型选择看应用自身 |
| 混合式 | GitHub Copilot CLI | 官方登录与自带密钥的供应商分开管理 |

WorkBuddy 的国内版与国际版计为一个应用，Qoder CLI 也按一个应用计。两者各自的不同版本可以有不同配置目录。Antigravity 的桌面版与 CLI 共享配置，也只计一次。

## 2. 安装 CC Switch 和目标工具

从[官网下载页](https://ccswitch.io/download)或文末的正式版附件获取安装包。CC Switch 使用 Tauri 2、Rust、React 和 TypeScript。使用现成的桌面包无需先搭建源码编译环境。要运行 Codex 或 Claude Code，还需要安装相应客户端。

| 系统 | v4.0.61 选择方式 | 安装前核对 |
| --- | --- | --- |
| Windows 10 及以上 | x64 用 `CC-Switch-v4.0.61-Windows.msi` 或 `Windows-Portable.zip` 结尾的包，ARM64 选带 `Windows-arm64` 的版本 | 系统架构、安装目录与现有版本，便携程序也会读用户配置 |
| macOS 12 及以上 | Intel 或 Apple Silicon 可用 macOS DMG 或 Homebrew | 选定一种升级方式并持续使用 |
| Linux | 按 x86_64 或 ARM64 选 AppImage、deb、rpm | glibc 2.35+ 与 WebKitGTK 4.1，先核对发行版依赖 |

macOS 使用 Homebrew 时，首次安装和后续升级分别执行以下命令。

```bash
brew install --cask cc-switch
brew upgrade --cask cc-switch
```

从 v4.0.32 起，可在「设置 → 关于」启用自动下载更新。后台下载并校验后会询问是否安装。升级前先完成正在运行的任务，并在「设置 → 数据」保存 SQL 备份。

### 避免升级了另一份 CLI

v4.0.56 起，「应用」页可以列出同一工具的多份安装、来源、版本和路径。先比较终端实际命中的程序，再按它的安装方式更新。不要靠列表中最高的版本号判断当前终端正在使用哪个版本。

```powershell
Get-Command claude,codex,node,npm -All -ErrorAction SilentlyContinue |
  Select-Object Name,CommandType,Source
claude --version
codex --version
```

只运行已安装工具对应的命令。macOS 或 Linux 可以用 `type -a claude codex`。在 WSL 内重复检查，不要把 Windows 的 PATH 当成 Linux 的 PATH。

如果选择 npm 安装 Claude Code，先执行 `npm view @anthropic-ai/claude-code@latest engines`。本次查到的 2.1.358 声明 Node.js ≥18。CC Switch 安装手册里举例的 22 是旧要求。建议选仍在支持期内、也符合当前 npm 要求的 LTS 版本。npm 12 跳过安装脚本的处理见 [Claude Code 安装排错](https://code.claude.com/docs/en/troubleshoot-install#fix-an-npm-12-install)。

## 3. 从空白配置到第一次成功请求

1. **保留现状**。保存目标工具的原配置，确认现在用的是官方账号还是自有网关。已用过 CC Switch 的机器另导出 SQL 备份。
2. **选应用**。在侧栏底部「应用」查看安装情况，显示所需工具。进入「设置 → 应用配置」核对它的配置目录。修改目录后重启，并让工具自己也读同一位置。
3. **先用直连**。在对应应用新增供应商。优先选匹配的预设，检查预设填写的区域、协议和模型。使用自定义服务时，按服务商给出的协议填地址和密钥。
4. **确认模型**。有列表接口就获取并勾选需要的模型。没有列表接口时手动添加服务商承认的模型 ID。改显示名或窗口数字不会增加上游能力。
5. **启用并检查**。按下表重启对应客户端。先发一句无敏感内容的短请求，再要求只读列出测试目录的文件。查看是否真的发生了工具调用，核对服务商后台对应的一条请求。
6. **记录结果**。留下应用名、配置目录、卡片名称、目标模型、验证时间和状态码即可。避免在截图中保留 Key、完整请求体或账号文件。

最容易误读的是卡片「更多 → 检测连通」。它向地址发送轻量请求，收到 401、403、404 甚至 5xx 也可能显示可达。耗时是收到响应头的时间。旧版 Stream Check 的说明不能用来验收鉴权、模型、首字速度或工具调用。

### 切换后什么时候重启

| 客户端 | 直连切换 | 路由或聚合变更 |
| --- | --- | --- |
| Claude Code | 按当前手册通常立即生效 | 列表更新后，已选过的聚合模型可能需要重新选一次 |
| Codex | CLI 退出重进，桌面版彻底退出再打开 | 仅换路由目标通常影响后续请求。聚合目录变化时，按提示重启共享守护进程或彻底重启桌面版 |
| Claude Desktop | 重启 | 路由和聚合下换供应商也要重启 |
| Gemini CLI、Grok Build | 退出后重新启动 | 改了模型时可能还要重启 |
| Antigravity | 核对新开的 agy 会话和桌面端 | 聚合列表在新 agy 会话生效，桌面端需重启 |

v4.0.60 起，检测到相应桌面程序后，成功提示中可以直接重启 Codex、Claude Desktop 或 Antigravity。重启共享 Codex 守护进程会打断其他终端的工作，先确认任务状态。

## 4. 什么时候需要本地路由

打开应用的「路由」页，确认当前供应商允许路由，再启动。默认监听 `127.0.0.1:15721`。如果终端在容器或 WSL 里，应在实际发请求的环境检查连接地址。看到本机回环地址先确认它指向哪个系统，避免为解决路径问题意外对局域网开放服务。

- **单一供应商**。先保持一张卡，验证流式响应、工具调用和错误返回。协议转换需要经过本地路由的供应商，不能只验证直连。
- **故障转移**。在支持的应用中添加备用卡，核对目标模型、配额和上游数据处理范围。服务 A 和 B 对同名模型、上下文和缓存的支持可能不同。不要让私有仓库数据自动转发给未经批准的服务。
- **官方登录**。Claude 官方订阅应走直连。Codex 的 OpenAI Official 是路由限制的例外，聚合时可作默认供应商，不能当普通成员加入。
- **退出应用**。正常退出时多数受管应用会回到直连，下次启动再接上。Claude Desktop 只在启动时读取配置，退出 CC Switch 不会替它改写，继续请求可能失败。准备长期停用时先显式回到直连并验证。

## 5. 在一个模型列表中使用多家供应商

在支持聚合的应用中选择默认供应商，再加入其他卡和实际可用的模型。一般情况下，不带前缀的请求由默认供应商处理，其他供应商通过 `ccs-` 前缀区分。Claude Desktop 有独立的显示和写入方式。Claude Code 聚合需要 2.1.243 或更高版本。

### v4.0.61 的 Claude Code 四档模型绑定

打开「聚合设置 → 模型绑定」，逐行核对实际目标。即使没有主动改过设置，升级后后台任务也可能换模型。

| 档位 | 常见用途 | 未手动指定时 |
| --- | --- | --- |
| Haiku | 生成标题等小任务、指定该档的子代理 | 优先使用默认供应商的 Haiku 映射，没有则用第一项 |
| Sonnet | 自动模式判断及指定该档的子代理 | 优先使用 Sonnet 映射，没有则用第一项 |
| Opus | 新会话 Default、指定该档的子代理 | 仍用默认供应商的第一个模型 |
| Fable | 显式选用该档的会话和子代理 | 优先使用 Fable 映射，没有则用第一项 |

这些是手册所列的典型用途，实际调用仍取决于 Claude Code 版本和会话设置。想控制成本时，先核对四档，再用同一条短任务比对请求记录。不要只看主对话显示的名字。

### Codex 旧会话问题

若新会话正常，只有从聚合切回直连的旧会话持续 404，先查默认供应商和当时选择的模型。v4.0.61 针对第三方默认供应商下用过 GPT 模型的会话修复了这一问题。升级前创建的会话，官方建议先在聚合里发一条消息再切回直连。已卡住时按发布说明换到当前可用模型发一条消息，再执行 `/compact` 并彻底重启。操作前保存工作，注意消息可能仍报错并产生请求。

## 6. 哪些字段由 CC Switch 管

| 位置 | 主要内容 | 更改办法 |
| --- | --- | --- |
| `~/.cc-switch/cc-switch.db` | 供应商、MCP、提示词、技能记录和用量等 | 用对应管理页面编辑，先备份 |
| `~/.cc-switch/settings.json` | 本机偏好、配置目录等 | 通过设置页核对，不能作为跨机模板整份覆盖 |
| `~/.cc-switch/live-state.json` | 当前模式和上次写入状态 | 只用于核对，避免手改 |
| `~/.cc-switch/backups/live-first-write/` | 各文件首次改写前的原件 | 每个文件仅备份一次，近期回退另存副本 |
| `~/.claude/settings.json` | Claude Code 连接、模型、权限、Hook 等 | 供应商连接字段改卡片，用户全局设置在工具侧维护 |
| `~/.codex/config.toml` | 当前供应商、模型、MCP、项目和环境策略 | 看当前生效字段，不能用文件中的第一个地址推断请求去向 |

切换式应用主要替换地址、凭据、模型、协议以及少数兼容选项。Codex 的推理档位、上下文窗口等也可能跟着变。用户原有的 MCP、项目表、注释和其他自定义供应商表通常保留。主动在 MCP 页同步或编辑全局配置则会另行写入。

Codex 官方登录在 `auth.json`，第三方密钥不写进这个文件。直连时「非接管切换时保留官方登录」默认关闭，切到第三方前会暂存官方登录至 `codex-login-stash.json`，切回官方时恢复。路由期间保留官方登录。不要把登录暂存或供应商配置发给别人。

## 7. 侧栏各项怎么用

- **MCP**。按应用勾选服务器，核对实际启动命令、参数、环境变量和传输方式。隐藏应用只改变界面，已写入的配置仍可能继续同步。
- **提示词**。先核对目标是 Claude 的指令文件、Codex 的 AGENTS.md 还是其他工具的提示文件。切换前保留项目已有约定。
- **Skills**。安装前审查来源和脚本。除 GitHub 外，新版也支持 GitLab、Gitea、Forgejo 等仓库。跨机后检查主副本与目标目录，特别是符号链接。
- **插件**。v4.0.36 加入统一入口，当前覆盖 Claude Code、Codex、Grok Build、OpenClaw、Pi、MiniMax Code、Antigravity。底层调用各工具自己的命令，MiniMax Code 暂无更新命令。
- **会话**。可按条件搜索历史和查看改动。开启正文搜索时会创建本地 `session-index.db`。不要把搜索索引当作原会话备份。
- **用量**。区分路由请求和会话日志导入。默认扫描支持的本地日志，直连也可能有记录。看不到费用时先查定价和来源。
- **授权中心**。多账号可分别对应供应商卡。关闭自动查询额度后按需刷新。账号登录、授权有效期和第三方密钥各自独立。
- **托盘和链接**。托盘操作随模式改变，聚合下切换的是默认供应商。使用 `ccswitch://` 导入前核对目标地址、服务商和要执行的命令。

## 8. 失败时如何退回

1. 先记录当前模式和最后可用卡片。用原卡复测，判断是单卡故障还是所有供应商都失败。
2. 如果不再依赖本地路由，先在应用页回到直连。需要官方账号时选择官方入口，再按客户端提示重启或登录。
3. 在新会话检查实际模型与一条无敏感内容的请求。仍失败时，先比对配置和环境变量。如果提示 JSON 或 TOML 解析失败，按行列位置修好语法，再重新切换。
4. 不要删除整份 `~/.claude/settings.json` 来退出中转。它可能还保存权限、Hook 和其他用户设置。恢复单项时先看备份差异，避免覆盖后续修改。

隐私过滤默认关闭，只在路由和聚合发往上游前生效。它不覆盖直连、图片或所有工具参数。若开启工具结果过滤，文件中的文本被替换后，精确编辑可能无法匹配。先用测试文件验证，分享日志前仍需脱敏。

## 9. 继续阅读

- [切换 Codex 后，如何判断 Node 故障属于哪一层](/articles/ai-ccswitch-codex-node-ccswitch-codexprovider-node-5922efbb)
- [接入中转与核对实际账单](/articles/ai-ccswitch-ccswitch-4cff94a4)
- [Claude Code 接入小米 MiMo Token Plan](/articles/ai-ccswitch-claudecode-mimotokenplan-736772f0)
- [跨电脑迁移、云同步和回退](/articles/ai-ccswitch-ccswitch-0c54d5c6)
- [导入后 MCP 仍指向旧电脑的排查办法](/articles/ai-ccswitch-ccswitch-2b997b92)

## 10. 从旧版升级时值得核对的变化

| 版本 | 需要检查的操作 |
| --- | --- |
| v4.0.32–4.0.39 | 后台更新、插件管理、异常条目保护、备份大小上限 |
| v4.0.40–4.0.49 | 新增 CodeBuddy、ZCode、Qoder CLI，Antigravity 路由和聚合，云同步加密，全部 19 款应用可选配置目录 |
| v4.0.50–4.0.56 | 授权中心账号卡、路由流式覆盖、应用安装来源和多份安装管理 |
| v4.0.57–4.0.60 | 新模型预设、请求思考强度、分时成本和桌面端重启入口 |
| v4.0.61 | Claude Code 四档绑定、Codex 工具缺失和旧会话 404 修复 |

## 资料与版本依据

- [CC Switch v4.0.61 正式版（2026-12-23）](https://github.com/farion1231/cc-switch/releases/tag/v4.0.61)
- [支持的应用与供应商模式](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/1-getting-started/1.1-introduction.md)
- [安装与平台要求](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/1-getting-started/1.2-installation.md)
- [供应商切换与重启条件](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/2-providers/2.2-switch.md)
- [应用路由](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/4-proxy/4.2-routing.md)
- [聚合模式与模型绑定](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/4-proxy/4.6-aggregation.md)
- [连通检测的判定条件](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/4-proxy/4.5-model-test.md)
- [各应用配置文件、写入范围与备份](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/5-faq/5.1-config-files.md)
- [插件管理](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/3-extensions/3.6-plugins.md)
- [Claude Code npm 当前包元数据](https://registry.npmjs.org/@anthropic-ai/claude-code/latest)
