---
title: "第 04 篇：Claude Code 对接小米 MiMo Token Plan 配置说明"
slug: "ai-ccswitch-claudecode-mimotokenplan-736772f0"
summary: "按小米 MiMo 官方指南和 CC Switch v4.0.61 预设配置 Claude Code。区分个人版 tp-、团队版 ttp- 与按量 sk-，核对区域端点、MiMo-V2.6-Pro、1M 上下文和实际扣费来源。"
category: "CCSwitch"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "辅助工具层"
  - "CCSwitch"
tags:
  - "Claude Code"
  - "CCSwitch"
  - "Provider"
  - "MiMo"
  - "Token Plan"
  - "中转配置"
status: "published"
sortOrder: 40
cover: ""
originalId: "6a2d291d8a2b1c68f2cac062"
originalSlug: "ai-ccswitch-claudecode-mimotokenplan-736772f0"
originalStatus: "published"
publishedAt: "2026-05-24T14:10:38.110Z"
updatedAt: "2026-12-25T13:29:05.558Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 04 篇：Claude Code 对接小米 MiMo Token Plan 配置说明

> 2026-12-24 核对。以下以 Claude Code 通过 Anthropic 兼容协议使用 MiMo 为例。开始前在[套餐管理页](https://mimo.mi.com/platform/console/plan-manage)确认所属空间、密钥和服务区域。文中没有使用真实套餐做扣费测试。

[[toc]]

## 1. 先确认是哪一笔额度

同一个小米账号可以有不同计费入口。最常见的配置错误是只替换模型，保留了上一条线路的密钥或基础地址。

| 线路 | 典型密钥前缀 | 从哪里取得 | 用量看哪里 |
| --- | --- | --- | --- |
| 个人 Token Plan | `tp-` | 个人套餐管理页 | 个人套餐的当期 Credits |
| 团队 Token Plan | `ttp-` | 已获分配的团队席位 | 该席位的当期额度 |
| 普通按量 API | `sk-` | [API Keys](https://mimo.mi.com/platform/console/api-keys) | 按量账户的用量和余额 |

团队成员要先接受邀请、获得席位。更换使用者时，已用席位的本周期消耗不会清零。某一席位额度耗尽会暂停该席位，不会把其他仍有额度的席位一起停掉。个人版月度额度耗尽时服务停止，不自动改扣赠金或现金余额。若决定切到按量计费，要同时切换凭据和端点。

小米对套餐用途有约束。这里讨论在获准的编程工具中使用，不能把套餐令牌直接放到自建服务后端、自动化批处理或供他人共享的网关里。具体范围以订阅条款为准。

## 2. Claude Code 该填哪条地址

| 服务区域或产品 | Anthropic 兼容 Base URL |
| --- | --- |
| 中国集群 | `https://token-plan-cn.xiaomimimo.com/anthropic` |
| 新加坡集群 | `https://token-plan-sgp.xiaomimimo.com/anthropic` |
| 欧洲集群 | `https://token-plan-ams.xiaomimimo.com/anthropic` |
| 按量 API | `https://api.xiaomimimo.com/anthropic` |

以控制台为该密钥列出的区域为准。不要根据本地 IP、语言或延迟自行挑选集群。小米快速接入页也列出了以 `/v1` 结尾的 OpenAI 兼容地址，Claude Code 的这套配置使用 `/anthropic`。基础地址不要再手工追加 `/v1/messages`。

## 3. 已用 CC Switch 时，直接编辑卡片

1. 在「应用」检查 Claude Code 的实际安装路径和版本。打开「设置 → 应用配置」确认正在使用的 Claude 配置目录。
2. 进入 Claude Code 的直连页面，新增供应商。`Xiaomi MiMo` 对应按量地址，`Xiaomi MiMo Token Plan (China)` 对应中国套餐地址。新加坡和欧洲用户按控制台改成各自端点，保存前再核对一次。
3. 用密钥输入框填写当前空间的凭据。给卡片起一个能看出计费范围的名字，例如 `MiMo-个人套餐-新加坡`。名称里不要包含令牌。
4. 核对主模型和三项默认映射。v4.0.61 的两张 Claude 预设使用 `mimo-v2.6-pro[1m]`。旧卡片若仍指向 2.5，先确认套餐可用模型，再主动修改。不要假设新预设会覆盖自己保存过的值。
5. 启用卡片，重新打开 Claude Code，用 `/status` 核对实际连接和模型。再按第 6 节完成一条真实请求。

切换时，`ANTHROPIC_*`、部分顶层模型与鉴权选项会跟着卡片变化。希望长期保留的连接设置要保存到对应卡片。手改当前文件里的一个地址可能在下一次切卡时被替换。使用聚合时还要到「聚合设置 → 模型绑定」检查四档实际指向，尤其是未单独指定的后台模型。

## 4. 只用 Claude Code 时的最小配置

### 4.1 先验证安装

```powershell
Get-Command claude -All | Select-Object Name,Source
claude --version
```

macOS 和 Linux 用 `command -v claude`。原生安装不要求先装 Node.js。只有选择 npm 安装时才需要核对 Node.js 和 npm 安装脚本策略。Windows 可以使用原生客户端，Git Bash、PowerShell 与 WSL 的程序路径和用户目录各自核对。

### 4.2 合并用户设置

默认配置在 macOS/Linux 的 `~/.claude/settings.json` 或 Windows 的 `$HOME\.claude\settings.json`。设置了 `CLAUDE_CONFIG_DIR` 时先确认客户端实际读哪一份。以下是小米官方一般示例的中国套餐版本，令牌位置是占位符。**已有文件只合并对应字段**，保留其他 `env`、权限、Hook 和插件。不要将含真实密钥的设置提交到仓库或写入共享工作区。

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "https://token-plan-cn.xiaomimimo.com/anthropic",
    "ANTHROPIC_AUTH_TOKEN": "<由当前套餐提供的密钥>",
    "ANTHROPIC_MODEL": "mimo-v2.6-pro",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "mimo-v2.6-pro",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "mimo-v2.6-pro",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "mimo-v2.6-pro"
  }
}
```

如果由受控启动环境注入 `ANTHROPIC_AUTH_TOKEN`，删去 JSON 中相应占位行。不要同时保留另一条线路的 `ANTHROPIC_API_KEY` 或旧的 `apiKeyHelper`。核对变量只看有无，不要把整份进程环境打印到聊天窗口。

```powershell
'ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','ANTHROPIC_BASE_URL','CLAUDE_CONFIG_DIR' |
  ForEach-Object {
    [pscustomobject]@{
      Name = $_
      Present = -not [string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($_, 'Process'))
    }
  }
```

这里查的是启动终端，不包含 Claude Code 后来才从文件读到的值。小米接入指南还列出用户目录下 `.claude.json` 的 `hasCompletedOnboarding` 字段。它只涉及首次引导，无法验证套餐授权。已完成引导的客户端无需整份替换这个文件。

## 5. 模型映射与 1M 上下文

`ANTHROPIC_MODEL` 指定主模型，另外三项对应 Claude Code 的 Sonnet、Opus 和 Haiku 别名。初次排查时先按官方示例把它们指向同一已获授权的模型，便于区分模型映射错误与认证错误。后台小任务也可能因此使用同一高成本模型，稳定后再根据实际能力和费用细分。

小米指南使用基础 ID `mimo-v2.6-pro`，对支持扩展窗口的型号给出 `mimo-v2.6-pro[1m]`。CC Switch 当前预设已经带后缀。需要显式指定时修改以下四项，保留原来的地址和认证。

```json
{
  "env": {
    "ANTHROPIC_MODEL": "mimo-v2.6-pro[1m]",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "mimo-v2.6-pro[1m]",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "mimo-v2.6-pro[1m]",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "mimo-v2.6-pro[1m]"
  }
}
```

重启后执行 `/context`。它能显示客户端当前认定的窗口。仅看到 1M 不能证明该部署一定接受接近上限的请求，实际容量还要对照服务商限制。`[1m]` 是客户端选择窗口的写法，不能直接视为小米接口里的另一个计费型号。日常验证用短输入即可。

## 6. 验证链路和实际计费

在受信任的测试目录中启动 `claude`。逐项操作，避免把下列步骤一起当成 shell 命令执行。

1. `/status` 核对账号来源、模型和端点。处于路由或聚合模式时，看到本机地址是可能的，另从路由日志确认转发目标。
2. `/model` 检查旧会话是否还固定了其他模型。必要时在全新会话测试。
3. `/context` 查看窗口，记录测试前的时间和对应套餐剩余额度。
4. 输入“写一个只接受正整数的 JavaScript 校验函数，给出两个边界例子。只在回答中展示代码，不改文件”。确认返回完整，再到实际计费空间复核那条用量。
5. 计费可能延迟显示。v4.0.61 已调整 MiMo 额度进度的周期计算，卡片显示的消耗节奏用于观察，实际扣费以小米控制台为准。先等记录刷新，不要连续重发。

## 7. VS Code 面板和终端结果不一致

先检查系统终端、集成终端、扩展面板使用的用户目录和启动环境。优先复用已有的 Claude 用户设置。若扩展单独配置过 `claudeCode.selectedModel` 或 `claudeCode.environmentVariables`，核对其中是否仍固定了旧模型或另一套地址。修改启动环境后，彻底退出并重新打开 VS Code。不要在团队共享的 `.vscode/settings.json` 中保存密钥。

| 现象 | 建议先查 |
| --- | --- |
| 401 或 403 | 个人、团队、按量密钥是否与地址匹配，团队席位是否已分配，密钥是否有效 |
| 404 | 路径是否重复，是否误用 OpenAI 端点，模型 ID 是否属于当前套餐 |
| 返回内容正常但消耗了按量余额 | 卡片是否选了按量预设，IDE 是否覆盖 CLI，聚合的实际目标是否正确 |
| 额度看似充足仍被限流 | 计费周期、席位剩余额度、并发与限速提示，分别核实 |
| 退出 CC Switch 后失败 | 检查是否还依赖本机路由，回到直连并重读配置 |

要恢复原线路，先保存本次改动，切回原先可用的卡片或恢复用户设置中改过的字段。重新核对 `/status`，保留其他项目的权限和插件。更多账单排查见[第三篇](/articles/ai-ccswitch-ccswitch-4cff94a4)。

## 资料与版本依据

- [CC Switch v4.0.61 正式版（2026-12-23）](https://github.com/farion1231/cc-switch/releases/tag/v4.0.61)
- [小米 MiMo Claude Code 配置](https://mimo.mi.com/docs/zh-CN/integration/claudecode)
- [Token Plan 快速接入与三地端点](https://mimo.mi.com/docs/zh-CN/tokenplan/Token%20Plan/quick-access)
- [个人版额度规则](https://mimo.mi.com/docs/zh-CN/tokenplan/Token%20Plan/subscription)
- [团队版席位与用途规则](https://mimo.mi.com/docs/zh-CN/tokenplan/Token%20Plan/team)
- [CC Switch v4.0.61 Claude 预设](https://github.com/farion1231/cc-switch/blob/v4.0.61/src/config/claudeProviderPresets.ts)
- [Claude Code 原生与 npm 安装](https://code.claude.com/docs/en/setup)
- [Claude Code 模型配置](https://code.claude.com/docs/en/model-config)
- [VS Code 扩展设置](https://code.claude.com/docs/en/vs-code-settings)
