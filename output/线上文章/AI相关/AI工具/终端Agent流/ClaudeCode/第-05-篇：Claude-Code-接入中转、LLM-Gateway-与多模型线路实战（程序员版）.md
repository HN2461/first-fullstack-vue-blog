---
title: "第 05 篇：Claude Code 接入中转、LLM Gateway 与多模型线路实战（程序员版）"
slug: "ai-agent-claudecode-claudecode-llmgateway-66916234"
summary: "按 Claude Code 2.1.358 排查网关 401、模型映射和上下文错误，区分 Bearer 与 x-api-key，说明 5.6 切换、云服务商凭据、GitHub Actions 和自动审批的条件。"
category: "ClaudeCode"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "ClaudeCode"
tags:
  - "Claude Code"
  - "中转"
  - "LLM Gateway"
  - "Base URL"
  - "ANTHROPIC_BASE_URL"
  - "模型映射"
status: "published"
sortOrder: 50
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf36"
originalSlug: "ai-agent-claudecode-claudecode-llmgateway-66916234"
originalStatus: "published"
publishedAt: "2026-05-30T08:58:26.824Z"
updatedAt: "2026-11-17T15:21:29.513Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 05 篇：Claude Code 接入中转、LLM Gateway 与多模型线路实战（程序员版）

> 网关接入先核对请求地址、凭据来源和上游可用模型。首次请求通过后，再逐项验证流式响应、工具调用、长上下文与后台任务。
>
> 核验于 2026-12-24。npm `latest` 和 `next` 均为 `2.1.358`，`stable` 为 `2.1.352`。下文按官方文档及发布记录标明版本条件。本机 `2.1.346` 仅用于核对命令行帮助。

[[toc]]

## 0. 升级后先检查三类故障

### 0.1 原来可用的网关开始返回 401

从 [2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) 起，使用自定义 `ANTHROPIC_BASE_URL` 和 `ANTHROPIC_AUTH_TOKEN` 时，不能再指望同一个 token 自动兼任 `x-api-key`。先向管理员确认网关接受哪种请求头。

- 网关要求 `Authorization: Bearer …` 时使用 `ANTHROPIC_AUTH_TOKEN`。
- 要求 `x-api-key` 时使用 `ANTHROPIC_API_KEY`。`apiKeyHelper` 和明确配置的自定义请求头也会影响实际发出的头。
- `/status` 检查目标和凭据来源，网关侧核对请求头名称与响应码。日志不要记录凭据值。如果首个请求连 HTTP 状态都拿不到，检查代理证书链。2.1.347 起 TLS 校验会拒绝不满足 CA 条件或用途受限的根证书和中间证书。

### 0.2 升级后找不到模型或请求被拒绝

[2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354) 开始，许多线路上的 `opus` 和 `sonnet` 会转向 5.6。先用网关明确提供的模型 ID 做最小测试，再试别名。账号保存的 5.5 选择可能迁移，设置文件里写死的具体 ID 仍需自行核对。

| 线路或错误 | 先核对的内容 |
| --- | --- |
| Claude apps gateway | 5.6 需要管理员在 `models` 显式列出，仅开 `auto_include_builtin_models` 不够 |
| Microsoft Foundry | 默认 Sonnet 5.6，需要有对应部署或指定现有 `ANTHROPIC_DEFAULT_SONNET_MODEL` |
| Bedrock、Google Cloud | 检查地区、模型配额与实际 profile。地区受限时明确绑定允许的部署，避免误用跨区域路由 |
| Sonnet 5.6 拒绝 thinking | 检查 `CLAUDE_CODE_EXTRA_BODY`，移除与 5.6 不兼容的 `disabled` 或 `between_tools` 设置 |
| `max_tokens` 超过上游限制 | 2.1.329 已撤回按报错上限自动重试的行为，按上游限制设置 `CLAUDE_CODE_MAX_OUTPUT_TOKENS` |
| Opus 4.8 开着 fast mode 时报错 | 该快速模式已于 2026-11-30 移除。保留模型时用 `/fast off`，换模型时另查供应商支持与费用 |

### 0.3 普通对话正常，自动审批或后台恢复失败

检查网关是否按[协议指南](https://code.claude.com/docs/en/llm-gateway-protocol)保留服务端审查所需的 beta 头、`safeguards` 字段和返回结果。若检查无法完成，动作可能转为询问或被拒绝。先切回手动模式定位。官方预告 2027-02-16 起审批行为将调整，依赖 auto mode 的团队应提前核对 2.1.345+ 与服务端审查支持。

后台服务缺少原会话的网关地址或凭据时，恢复可能在模型请求发出前停止。先恢复原启动环境，再核对 `/status` 与计费组织。Code Mode 支持部分云服务直连，仍不支持网关。MCP OAuth 和模型网关也各自认证。


---

## 先给结论

Claude Code 接入中转或 LLM Gateway，最小闭环是：

```text
确认网关协议 → 设置 Base URL → 设置凭据 → 用 /status 验证 → 发一条最小请求 → 再配置模型映射和长期存储
```

有五条当前规则：

1. Anthropic 兼容网关通常需要 `ANTHROPIC_BASE_URL` 加一个凭据变量；只改 Base URL 不会自动完成认证。
2. `ANTHROPIC_AUTH_TOKEN` 会作为 `Authorization: Bearer ...` 使用；`ANTHROPIC_API_KEY` 走 `x-api-key`，不要混用后再猜网关需要哪个 header。
3. Bedrock、Vertex、Foundry、Claude Platform on AWS 有自己的 `*_BASE_URL` 和认证开关，不能把 Anthropic 兼容示例原样复制过去。
4. 网关必须正确转发 Anthropic Messages API、流式响应、版本 header、工具调用、缓存/上下文能力和错误码；“能返回一句话”不等于适合 Claude Code。
5. CC Switch、LiteLLM、One API 等第三方工具可以切换或路由配置，但它们不改变 Claude Code 官方的权限、设置优先级和模型能力判断。

---

## 1. 先判断你属于哪种线路

| 线路 | Claude Code 入口 | 主要差异 |
| --- | --- | --- |
| Anthropic API/订阅直连 | OAuth、`ANTHROPIC_API_KEY` | 官方能力和文档最完整 |
| Anthropic 兼容 Gateway | `ANTHROPIC_BASE_URL` + token/key | 网关负责上游 Provider、计费和审计 |
| Amazon Bedrock | `CLAUDE_CODE_USE_BEDROCK=1` | AWS 凭据、region、inference profile |
| Google Cloud Agent Platform | `CLAUDE_CODE_USE_VERTEX=1` | GCP project、region、模型版本 |
| Microsoft Foundry | `CLAUDE_CODE_USE_FOUNDRY=1` | Foundry endpoint 和 API key |
| Claude Platform on AWS | `CLAUDE_CODE_USE_ANTHROPIC_AWS=1` | workspace 和 AWS 平台认证 |
| 本地切换器/桌面管理器 | 写入上述变量或 settings | 必须确认它实际写了哪个文件/进程环境 |

先在 Claude Code 里运行 `/status`：

- `Anthropic base URL` 出现且指向你的网关，说明 Base URL 已生效。
- `Auth token`、`API key` 或 `apiKeyHelper` 行说明凭据来源。
- 应走自有网关凭据却只看到 claude.ai 登录时，先确认令牌是否已注入启动进程，或 API key 是否已经交互确认。

---

## 2. Anthropic 兼容网关的最小配置

下列示例假定组织已通过安全的凭据管理工具把短期令牌注入当前进程的 `GATEWAY_KEY`。示例域名必须替换为已核准的网关。不同线路请用独立终端验证，避免继承上一个供应商的配置。

### 2.1 Bash/Zsh

```bash
export ANTHROPIC_BASE_URL='https://llm-gateway.example.com'
export ANTHROPIC_AUTH_TOKEN="${GATEWAY_KEY:?请先注入网关令牌}"
claude
```

### 2.2 PowerShell

```powershell
$env:ANTHROPIC_BASE_URL = 'https://llm-gateway.example.com'
if (-not $env:GATEWAY_KEY) { throw '请先注入网关令牌' }
$env:ANTHROPIC_AUTH_TOKEN = $env:GATEWAY_KEY
claude
```

### 2.3 通过 settings.json 配置

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "https://llm-gateway.example.com"
  }
}
```

用户设置可保存上面的地址，凭据通过启动环境或获准的 helper 提供。交互式首次启动时，项目级 `.claude/settings.json` 和 `.claude/settings.local.json` 中的 `env` 要等首次引导与信任确认后才生效。若此时提示登录，先检查启动 shell 或组织托管配置。

### 2.4 Key 和 Token 怎么选

| 变量 | 默认发送方式 | 适合 |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | `x-api-key` | 网关模拟 Anthropic API Key |
| `ANTHROPIC_AUTH_TOKEN` | `Authorization: Bearer` | 网关发放 Bearer token |
| `apiKeyHelper` | 默认可同时发送 Bearer 和 `x-api-key` | 先核对网关协议，再用于轮换凭据 |
| `ANTHROPIC_CUSTOM_HEADERS` | 额外自定义 header | 组织路由、租户、非标准认证 |

使用自定义网关时，`ANTHROPIC_AUTH_TOKEN` 会直接生效。交互式会话要先批准 API key 才会替代订阅登录。非交互的 `-p` 不弹出这次确认。先清理非预期的凭据来源，再测试同一身份。

---

## 3. 先验证网关协议，再启动复杂任务

### 3.1 最小 Messages API 请求

下面按 Bearer 网关演示，`claude-sonnet-5-6` 仅作示例，先替换为管理员确认的模型 ID。对 API key 网关，把认证头改为 `x-api-key` 并使用对应变量。测试会发出真实请求，可能计费。

```bash
curl -sS -w '\n%{http_code}\n' -X POST "$ANTHROPIC_BASE_URL/v1/messages" \
  -H "Authorization: Bearer $ANTHROPIC_AUTH_TOKEN" \
  -H 'anthropic-version: 2023-06-01' \
  -H 'content-type: application/json' \
  -d '{"model":"claude-sonnet-5-6","max_tokens":64,"messages":[{"role":"user","content":"."}]}'
```

PowerShell：

```powershell
Invoke-RestMethod -Method Post -Uri "$env:ANTHROPIC_BASE_URL/v1/messages" `
  -Headers @{ Authorization = "Bearer $env:ANTHROPIC_AUTH_TOKEN"; 'anthropic-version' = '2023-06-01' } `
  -ContentType 'application/json' `
  -Body '{"model":"claude-sonnet-5-6","max_tokens":64,"messages":[{"role":"user","content":"."}]}'
```

然后在 Claude Code 中：

```text
/status
请只读列出当前目录的顶层文件，不要修改任何内容。
```

### 3.2 网关兼容性检查清单

- Anthropic Messages 协议要求 `/v1/messages`。`/v1/messages/count_tokens` 可选，缺少它时 `/context` 可能显示估算值。
- `Authorization`/`x-api-key`、`anthropic-version`、`anthropic-beta` 和 `content-type` 正确转发。
- 流式 SSE 事件顺序、工具调用、图片/文档内容块、extended thinking、prompt caching 不被吞掉。
- 429、529、5xx、超时和 `retry-after` 能被网关保留；不要把所有错误改成 200。
- 1M context、effort、fast mode、自动 fallback 等能力必须有明确的模型能力映射。
- 模型 discovery 或 `/model` picker 需要稳定的模型列表接口时，按官方 Gateway Protocol 实现。
- 审计日志要脱敏 prompt、Key、Cookie 和项目机密。

只返回一段文本的“兼容接口”通常无法稳定支持 MCP、工具调用、流式输出和长上下文。

---

## 4. 多模型映射：alias、真实 ID、能力声明分开

### 4.1 Anthropic API 或兼容网关

```json
{
  "model": "sonnet",
  "fallbackModel": ["haiku"],
  "env": {
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "gateway/claude-opus-5-6",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "gateway/claude-sonnet-5-6",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "gateway/claude-haiku-5-5",
    "ANTHROPIC_DEFAULT_FABLE_MODEL": "gateway/claude-fable-5-2"
  }
}
```

上面的 `gateway/claude-fable-5-2` 是示例 ID，只有网关明确提供该映射时才可使用。真实 ID 必须是网关可识别并接受的名称。`opus`、`sonnet`、`haiku`、`fable` 是 Claude Code alias；它们不会因为你设置了 Base URL 就自动映射到网关的任意字符串。

### 4.2 Provider 专用映射

仅在网关要求客户端使用对应供应商协议并由网关接管上游认证时才使用以下片段。`SKIP_*_AUTH` 只改变云端认证流程，网关自身仍需要凭据。下面分别演示独立配置。

Amazon Bedrock 的网关自发 Bearer 凭据场景中，还需确认启动环境没有设置 `AWS_BEARER_TOKEN_BEDROCK`，否则该值会优先进入认证头。

```bash
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://llm-gateway.example.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1
export ANTHROPIC_AUTH_TOKEN="${GATEWAY_KEY:?请先注入网关令牌}"
export ANTHROPIC_DEFAULT_OPUS_MODEL='your-approved-inference-profile'
```

Google Cloud 的 Agent Platform：

```bash
export CLAUDE_CODE_USE_VERTEX=1
export ANTHROPIC_VERTEX_BASE_URL='https://llm-gateway.example.com/vertex'
export ANTHROPIC_VERTEX_PROJECT_ID='your-gcp-project-id'
export CLOUD_ML_REGION='us-east5'
export CLAUDE_CODE_SKIP_VERTEX_AUTH=1
export ANTHROPIC_AUTH_TOKEN="${GATEWAY_KEY:?请先注入网关令牌}"
```

Vertex 各模型可以使用对应 `VERTEX_REGION_CLAUDE_*` 变量；无法被当前 Claude Code 识别的模型 ID，需要用 `ANTHROPIC_DEFAULT_*_MODEL_SUPPORTED_CAPABILITIES` 声明 `effort`、`xhigh_effort`、`thinking`、`adaptive_thinking` 等能力。

Microsoft Foundry：

```bash
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_BASE_URL='https://llm-gateway.example.com/foundry'
export ANTHROPIC_FOUNDRY_API_KEY="${GATEWAY_KEY:?请先注入网关密钥}"
```

Claude Platform on AWS：

```bash
export CLAUDE_CODE_USE_ANTHROPIC_AWS=1
export ANTHROPIC_AWS_BASE_URL='https://llm-gateway.example.com/anthropic-aws'
export ANTHROPIC_AWS_WORKSPACE_ID='wrkspc_01ABCDEFGHIJKLMN'
export CLAUDE_CODE_SKIP_ANTHROPIC_AWS_AUTH=1
export ANTHROPIC_AUTH_TOKEN="${GATEWAY_KEY:?请先注入网关令牌}"
```

每种 Provider 的环境变量、region、认证和模型 ID 要以当前官方 Provider 页面为准；不要把 Bedrock inference profile ARN 当成 Anthropic API 的 model ID。

### 4.3 1M context 和自定义模型

Opus 5.6 与 Sonnet 5.6 原生支持 1M。旧版 4.6 只有在上游仍提供扩展窗口时才适合显式加后缀，例如以下命令。

```text
/model claude-sonnet-4-6[1m]
```

自定义模型可加入 `/model` picker：

```bash
export ANTHROPIC_CUSTOM_MODEL_OPTION='gateway/claude-opus-5-6'
export ANTHROPIC_CUSTOM_MODEL_OPTION_NAME='Opus via Gateway'
export ANTHROPIC_CUSTOM_MODEL_OPTION_DESCRIPTION='Internal gateway deployment'
```

识别不了的模型 ID 可能缺少 effort、thinking 等能力。按真实部署用 `modelOverrides` 映射，或用 `*_SUPPORTED_CAPABILITIES` 声明已验证的能力。对于无法匹配的第三方模型 ID，2.1.323 起客户端可能按 1M 估算。上游只支持更小窗口时，请按[模型配置说明](https://code.claude.com/docs/en/model-config)核对 `CLAUDE_CODE_MAX_CONTEXT_TOKENS` 的适用条件。

---

## 5. 各使用界面的配置差异

| 界面 | 推荐方式 | 易错点 |
| --- | --- | --- |
| 终端 CLI | shell 环境变量或 settings | 新终端不会继承临时 `$env:`，检查 `/status` |
| VS Code | `claudeCode.environmentVariables` | 扩展终端和系统终端环境不同 |
| Desktop | 管理员下发；本地开发者模式配置 | SSH 会话需要 `sshHostAllowlist`，远端主机访问网关 |
| GitHub Actions | 在步骤的 `env` 中注入网关地址和 Secret | 移除会覆盖环境变量的 `anthropic_api_key` 输入，Bearer 网关另见下文 |
| Agent SDK | TypeScript 合并 `process.env`；Python `env` 继承 | TS 的 `options.env` 会替换整个环境，忘记展开会丢 PATH/凭据 |
| Cloud / Remote Control | 云端单独配置环境，Remote Control 需要 claude.ai 身份 | 用网关密钥替代账号登录时不可用 Remote Control |

官方 GitHub Action 的启动检查需要 `ANTHROPIC_API_KEY`。若使用 Bearer 网关，按[官方说明](https://code.claude.com/docs/en/llm-gateway-connect)在步骤环境中把 `ANTHROPIC_API_KEY` 与 `ANTHROPIC_AUTH_TOKEN` 指向同一份受控网关 Secret。该要求适用于这个 Action，不要直接套到普通终端。

VS Code 面板示例只保存 URL。凭据由启动 VS Code 的环境或用户级受控配置提供。

```json
{
  "claudeCode.environmentVariables": [
    { "name": "ANTHROPIC_BASE_URL", "value": "https://llm-gateway.example.com" }
  ]
}
```

Agent SDK TypeScript：

```ts
const result = query({
  prompt: '...',
  options: {
    env: {
      ...process.env,
      ANTHROPIC_BASE_URL: 'https://llm-gateway.example.com',
      ANTHROPIC_AUTH_TOKEN: process.env.GATEWAY_KEY
    }
  }
})
```

---

## 6. 额外配置：只在网关管理员要求时使用

### 自定义 header

```bash
export ANTHROPIC_CUSTOM_HEADERS='X-Org-Route: prod
X-Tenant: example'
```

### 凭据轮换

```json
{
  "apiKeyHelper": "powershell -NoProfile -File C:\\scripts\\get-gateway-key.ps1"
}
```

`apiKeyHelper` 只输出凭据，不要输出日志。需要轮换自定义请求头时，2.1.341+ 可用 `customHeadersHelper`，其标准输出须为请求头名称到字符串值的 JSON 对象。两种脚本都应放在可信目录，失败时明确报错。

### 关闭网关以外的非必要流量

```bash
export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
```

该变量会关闭自动更新、部分 fast mode 可用性检查和非必要遥测/feature flags；它不等于“所有请求都只走网关”，例如 WebFetch 的域名安全预检仍可能访问 Anthropic。关闭后要建立自己的升级路径，并确认你需要的 `/skills` 同步、功能开关和模型 discovery 不会受影响。

### 路由确认

```text
/status
```

Provider 专用路由应看到类似：

```text
API provider: Amazon Bedrock
Bedrock base URL: https://llm-gateway.example.com/bedrock
AWS auth skipped
```

---

## 7. 用 CC Switch、LiteLLM 等工具时的自查

第三方切换器常见职责：保存多个 provider 配置、写入 settings/env、做模型映射、测速和故障切换。使用它们时每次切换后都检查：

1. 它写入了哪个 `settings.json`、哪个 shell profile 或哪个进程环境。
2. 旧的 `ANTHROPIC_*`、`CLAUDE_CODE_USE_*`、`BASE_URL` 是否仍然残留。
3. 当前 CLI 实际版本、`/status` 的 provider、模型和 auth 来源。
4. 它是否会把项目配置、凭据或自定义 header 回写到 Git 工作树。
5. 失败重试、fallback、计费和上下文窗口是否由网关实现，而不是 Claude Code 本身保证。

CC Switch 官方仓库：https://github.com/farion1231/cc-switch

LiteLLM、One API 等兼容层适合统一多 Provider，但其模型名、Responses/Messages 转换和工具调用支持会随版本变化；部署前用真实 MCP/tool-use、流式和长上下文请求验证。第三方工具不能绕过组织的 `allowedProviders`、`availableModels`、权限模式和 Managed settings。

---

## 8. 高频排障

| 症状 | 可能原因 | 处理顺序 |
| --- | --- | --- |
| CLI 能启动但首个请求 401 | token header 错、旧登录覆盖、网关需要 API key | `/status` → 清理冲突变量 → curl 验证 header |
| 改了 Base URL 仍走旧线路 | 终端未重开、设置层级被覆盖、切换器回写 | `Get-Command/which`、`/status`、检查 User/Project/Managed |
| 模型不支持 | 网关只接受自定义 ID、alias 未映射、Provider 需要 ARN/部署名 | 直接用真实 ID → `ANTHROPIC_DEFAULT_*_MODEL` → `modelOverrides` |
| 工具调用失败 | 网关丢 tool schema、流式事件或 beta header | Gateway Protocol 检查，先用最小 tool-use 请求 |
| 1M 或 effort 不可用 | 上游限额、ID 识别错误、能力未声明 | 分别检查模型窗口与能力映射，用 `/context` 和 `/effort status` 验证 |
| 频繁 529/429 | 上游过载或网关限流 | 保留 429/529 和 retry-after，配置 fallback/重试预算 |
| Remote Control 不可用 | 网关凭据替代了 claude.ai 登录 | 先确认当前认证方式是否支持该功能，云端任务另查运行环境 |
| 费用和订阅显示不一致 | 网关按自己的计费；API Key 覆盖订阅 | `/usage` 与网关账单分开核对 |
| 切换后设置又被改回 | CC Switch/MDM/登录同步回写 | 关闭自动回写，确认最终生效文件和优先级 |

不要用 `--dangerously-skip-permissions` 来修复网关问题；权限模式和网络认证是两条独立链路。

---

## 9. 推荐的安全上线顺序

1. 让网关管理员提供 Base URL、凭据类型、支持的 model ID、上下文/工具/流式能力和审计策略。
2. 在临时 shell 环境设置变量，用 curl 验证 `/v1/messages`。
3. 启动 Claude Code，确认 `/status` 的 provider、Base URL、模型和 auth 来源。
4. 先做只读任务，再做一个小编辑和 MCP/tool-use 任务。
5. 验证 429/529、超时、fallback、1M/effort、图片/文档和长响应。
6. 确认日志脱敏、密钥轮换和关闭线路后的恢复方式。
7. 个人配置稳定后再写 settings；团队配置用 Managed settings 或安全分发，不把 token 提交进仓库。

---

## 10. 参考资料

- [选择网关](https://code.claude.com/docs/en/gateways)、[连接已有网关](https://code.claude.com/docs/en/llm-gateway-connect)、[协议兼容性](https://code.claude.com/docs/en/llm-gateway-protocol)
- [组织部署](https://code.claude.com/docs/en/llm-gateway-rollout)、[模型映射](https://code.claude.com/docs/en/model-config)、[快速模式](https://code.claude.com/docs/en/fast-mode)
- [权限模式](https://code.claude.com/docs/en/permission-modes)、[环境变量](https://code.claude.com/docs/en/env-vars)、[设置参考](https://code.claude.com/docs/en/settings-reference)
- [Amazon Bedrock](https://code.claude.com/docs/en/amazon-bedrock)、[Google Cloud](https://code.claude.com/docs/en/google-vertex-ai)、[Microsoft Foundry](https://code.claude.com/docs/en/microsoft-foundry)
- [Claude Platform on AWS](https://code.claude.com/docs/en/claude-platform-on-aws)
- [官方更新日志](https://code.claude.com/docs/en/changelog)、[GitHub Releases](https://github.com/anthropics/claude-code/releases)、[npm 版本与渠道](https://registry.npmjs.org/@anthropic-ai/claude-code)
