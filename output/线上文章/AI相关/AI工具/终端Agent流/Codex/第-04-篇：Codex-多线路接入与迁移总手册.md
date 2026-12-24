---
title: "第 04 篇：Codex 多线路接入与迁移总手册"
slug: "ai-agent-codex-codex-94189641"
summary: "对照 OpenAI、企业网关、Vertex AI、Bedrock 和本地模型的认证与配置，解释 Provider 绑定、用量接口、流式工具兼容和安全回退，整理三条历史线路的迁移检查。"
category: "Codex"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "Codex"
tags:
  - "Codex"
  - "OpenAI"
  - "Packy"
  - "rpcod"
  - "yunyi"
  - "多线路"
status: "published"
sortOrder: 40
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf66"
originalSlug: "ai-agent-codex-codex-94189641"
originalStatus: "published"
publishedAt: "2026-06-04T13:41:34.298Z"
updatedAt: "2026-11-17T15:01:25.211Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 04 篇：Codex 多线路接入与迁移总手册

> 2026-12-23 更新。先确定请求目标与身份，再切换服务。新版配置按官方固定版本校对，第三方套餐、地址和可用模型需要向自己的服务商确认。

[[toc]]

如果同一份代码在终端能跑，在 IDE 里报 401，先别换模型。先回答三个问题。**哪台机器发出的请求，发给谁，按什么身份发出？** 确认后才容易判断是登录、配置继承、网关兼容还是模型权限。本文以 Codex CLI 0.180.0 为基准。

## 1. 先区分四种“切换”

| 你想改变的事 | 应当查看 | 换完后怎么核对 |
|---|---|---|
| 同一服务下换模型或推理强度 | `/model`、`--model` 及模型允许的档位 | 新消息使用的模型、强度和额度 |
| 从 OpenAI 切到企业网关或其他 Provider | 用户层的 `model_provider` 和对应定义、登录与工作区策略 | 创建新会话，检查 `/status` 与 `/debug-config` |
| 从本机切到 Codex Cloud 或已连接的 app-server | `--cloud`、`--env`、`--remote` 和执行环境 | 在目标线程确认仓库、权限、运行时、依赖和网络 |
| 连接一个外部资料服务 | `mcp_servers`、插件或连接器 | `/mcp verbose`、服务账号和第一条只读调用 |

换模型服务不会自动把任务移到云端。连接 Cloud 也不会把本机环境变量、未提交文件或已授权的 MCP 全部复制过去。相同的模型名可能被不同服务映射到不同部署。

## 2. 在运行项目前先做选择

| 路线 | 适合谁 | 首先确认 | 需要单独承担的事 |
|---|---|---|---|
| OpenAI 直接登录 | 已获相应 ChatGPT 或 API 访问权限 | 登录方式、组织和模型权限 | 两类账户的用量、收费及功能范围分别核实 |
| 公司提供的网关 | 有统一审计、模型映射或费用分摊要求 | 管理员下发的地址、授权流程、模型 ID 和允许的数据范围 | 服务可能限制工具、模型、搜索、WebSocket 或压缩 |
| Amazon Bedrock / Google Vertex AI | 已有云身份、项目、区域及预算管理 | 云账号角色、服务区域、模型授权 | 使用各自身份与账单，不能套用 OpenAI 密钥模板 |
| Ollama / LM Studio | 本机或受控内网有兼容服务 | 服务是否已运行、模型是否安装、所需工具能力 | 内存、性能、上下文和工具兼容性由部署端决定 |
| 其他兼容服务 | 已核对服务商主体、使用条款和数据处理范围 | 接口协议、域名、凭据用途和最小可行测试 | 自行核实数据保留、日志、可用性、费用与退出方式 |

先用没有真实业务数据的测试仓库。提示词之外，工具结果、文件片段、路径和历史上下文也可能进入请求。公司代码、客户资料或含隐私的日志，只发到允许处理这些内容的服务。

## 3. 为什么修改了默认 Provider，旧线程仍在原线路

0.168.0 的终端设置增加了 **Sessions → Model providers** 一类入口，支持浏览并为新会话选择提供方。0.169.0 继续扩充自定义 Provider 编辑和受支持的网关授权。0.174.0 的终端登录默认提供 Vertex AI 和自定义网关引导。界面是否出现受版本与组织管理影响。

已经保存的线程可以继续沿用原先的 Provider。切换后先开短小的新线程，再回头判断旧线程能否恢复。如果原线路已不可用，先保留历史，整理不含凭据、私密业务内容和无关日志的交接单，再在获准的目标服务中继续。

```text
来源环境    Windows 本地、仓库名、分支、已核实提交
本轮目的    查明为什么文章列表切换分类后页码没有回到第一页
已经确认    查询参数由列表组件生成，服务端按收到的页码返回
尚未确认    页码重置与请求先后顺序
允许范围    本轮只读相关组件和对应测试，禁止发起线上写入
验收证据    给出文件位置、可复现输入及最小修复建议
```

交接前逐项删掉目标服务无权看到的内容。旧线程可以保留用于复查，无需编辑内部数据库或搬运认证文件。

## 4. 留下可比较的基线

在同一台机器、同一个工作目录做两次检查。下面用于 Windows，Linux、macOS 和 WSL 可用 `command -v codex`、`pwd` 与相同 Git 命令。

```powershell
Get-Command codex -All | Select-Object Source
codex --version
codex login status
git rev-parse --show-toplevel
git rev-parse --short HEAD
git status --short --branch
codex doctor --network-only --summary
```

网络诊断会实际访问相关端点。若当前环境不允许，先检查静态配置和提供方文档。记录哪个 HTTP 或 WebSocket 检查失败，勿复制请求头或完整诊断包。登录状态通过不保证第三方服务能接受该身份。

### 检查使用的配置目录

```powershell
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
Join-Path $codexHome 'config.toml'
Test-Path Env:COMPANY_CODEX_API_KEY
```

最后一行只返回变量是否存在，不显示值，也不证明内容有效。关闭再启动扩展宿主或桌面客户端后，环境变量来源可能改变。不要把真实密钥写入 PowerShell 历史、项目 TOML、示例 JSON、启动参数或工单。

## 5. 理清一次请求的各个字段

| 字段 | 正确理解 | 最常见的配置错位 |
|---|---|---|
| `model_provider` | 选中一个 Provider ID | 写成显示名称，或放在会被过滤的项目配置里 |
| `[model_providers.company_gateway]` | 自定义 ID 对应的定义 | 表头和根键 ID 不一致，或误用保留名 |
| `name` | 服务显示名，自定义定义应有非空名称 | 只提供 `base_url`，未提供名称 |
| `model` | 该服务接受的模型或部署 ID | 把官方随包 ID 直接用于第三方别名 |
| `base_url` | 兼容接口的基础地址 | 把文档页面、完整请求路径或重复的 `/v1` 当基址 |
| `wire_api` | 0.180.0 的配置定义仅列 `responses` | 将只支持 Chat Completions 的服务当作兼容端 |
| `env_key` | 存放该服务专用 API Key 的变量名 | 把变量名写成密钥值，或 GUI 进程看不到变量 |
| `requires_openai_auth` | 是否要求 OpenAI 登录凭据 | 普通第三方密钥线路误设为 true |
| `gateway_oauth` | 网关本身声明的认证流程 | 把网关的令牌和模型账户、MCP 授权相互混用 |
| `model_catalog_url` | 明确指定的 Codex 原生模型目录地址 | 普通模型名数组不一定符合目录协议 |
| `usage_url` | 自定义服务当前用户的完整用量接口 | 填入用户控制台网址，或未经审核的统计域名 |

例如，服务说明明确给出最终端点为 `https://gateway.example.com/v1/responses`，通常将 `base_url` 填为 `https://gateway.example.com/v1`。有特殊代理前缀时应按该服务说明保留前缀，避免客户端再拼出 `/responses/responses`。这里的域名只作结构说明。

## 6. 每条路线用一个独立配置文件

下面示例相互独立。把各段分别放在 `$CODEX_HOME` 对应的 `<名字>.config.toml` 文件里。使用 `codex --profile 名字` 选取，不带后缀。它叠加于用户主配置，未覆盖的端点、工具和环境设置仍可能继承。切线路前先检查用户层和管理员设置，尤其是 `openai_base_url`、环境变量和自定义 HTTP 头。不要从原配置文件复制未理解的认证项。

### 6.1 OpenAI 直连

假设用户已通过正常方式登录，建立 `official_read.config.toml`，先不指定模型。

```toml
model_provider = 'openai'
sandbox_mode = 'read-only'
approval_policy = 'never'
web_search = 'disabled'
```

```powershell
codex --profile official_read
```

进入后看 `/status` 和 `/model`。如果你的环境强制使用企业网关，请按组织安排处理。使用直连前，先确认没有把内置服务地址改到另一台机器。

### 6.2 自定义 HTTPS 服务，使用独立环境变量

建立 `company_read.config.toml`，把域名、模型名和变量名换成服务方确认的实际值。这里的示例刻意不能直接连接。变量由组织或本机受保护的凭据管理方式提供。

```toml
model_provider = 'company_gateway'
model = 'replace-with-provider-model-id'
sandbox_mode = 'read-only'
approval_policy = 'never'
web_search = 'disabled'

[model_providers.company_gateway]
name = 'Company Gateway'
base_url = 'https://gateway.example.com/v1'
wire_api = 'responses'
env_key = 'COMPANY_CODEX_API_KEY'
requires_openai_auth = false
```

```powershell
codex --profile company_read --strict-config
```

不要让一个新地址在尚未更换身份配置时接收旧服务的凭据。把地址、可信域名和独立认证方式当成一组进行审阅。若服务方只给出通用聊天接口，先问清 Responses 的流式事件与工具调用支持情况。

### 6.3 受管网关或 OAuth

若管理员提供引导，优先使用客户端支持的登录向导。手工维护 `[model_providers.<键>.gateway_oauth]` 时，0.180.0 的定义要求 `authorization_url`、`token_url` 和 `client_id`。是否需要 `device_authorization_url`、`redirect_port`、`resource`、`scopes`、`delivery` 或 `openai_delivery` 取决于网关契约。

1. 从同一可信来源核对授权页、令牌端点、回调及模型请求基址。
2. 确认这是网关独立认证，还是管理员管理的双重身份流程。不要自行拼接两个服务的认证头。
3. 只在自己发起的登录中输入设备码。普通 API Key 服务不一定实现设备码认证。
4. 在新会话完成一次最小请求。遇到 401 先确认报错来自哪个服务，再按该服务流程处理。

### 6.4 Google Cloud Vertex AI

内置 Provider ID 为 `gcp`。以下只示意如何指定项目和区域。应用默认凭据（ADC）应由实际执行主机按 Google Cloud 的组织流程准备。

```toml
model_provider = 'gcp'
sandbox_mode = 'read-only'
approval_policy = 'never'

[model_providers.gcp]
project_id = 'replace-with-project-id'
location = 'global'
```

`project_id`、`location` 分别优先于 `GOOGLE_CLOUD_PROJECT`、`GOOGLE_CLOUD_LOCATION`。若确有文件型 ADC 需求，`credential_file` 必须是目标主机上的绝对路径。不要将文件提交到仓库。区域、项目、配额和模型可用性分别核实。旧文引用的 `incremental_tools_legacy_gcp` 不在本版直接功能属性中，不再放入新配置。

### 6.5 Amazon Bedrock

内置标识为 `amazon-bedrock` 和 `amazon-bedrock-runtime`。先确认组织采用哪一个、允许哪个区域和模型，以及使用什么 AWS 身份。下面选择 Runtime，只示意覆盖本机已配置的 AWS profile 与区域。

```toml
model_provider = 'amazon-bedrock-runtime'
sandbox_mode = 'read-only'
approval_policy = 'never'

[model_providers.amazon-bedrock-runtime.aws]
profile = 'replace-with-approved-profile'
region = 'us-east-1'
```

覆盖内置服务的允许字段有限。0.180.0 的 Provider 校验拒绝把 `aws` 和普通 `env_key`、直写 bearer、另一套 `auth`、`requires_openai_auth = true` 或 `supports_websockets = true` 混用。`aws.credential_export` 与 `aws.profile` 也不能同时声明。不要把 OpenAI 模型 ID 直接当作账户已授权的 AWS inference profile。

### 6.6 本地部署

```powershell
codex --oss --local-provider ollama
codex --oss --local-provider lmstudio
```

这两条择一执行。先确保对应服务正在运行，模型已经下载，并能按所需协议工作。旧名 `ollama-chat` 已移除。本地推理也可能调用外部 MCP 或其他网络服务，涉及严格离线要求时，需要额外核对所有工具和网络策略。

## 7. Packy、yunyi、rpcod 旧配置怎么迁

旧文章留下的三条线路具有不同来源。下表用于识别旧配置，不能证明今日域名、价格、套餐或模型授权。本文未登录这些服务，也没有向其发出模型请求。

| 旧标记 | 从旧文件能看出什么 | 迁移时先解决什么 |
|---|---|---|
| Packy / `packy` / `packycode` | 旧资料出现过不同 ID、计费入口和地址 | 先核对当前控制台的接口产品，再核对协议和专用变量。同一品牌的历史域名不能混拼 |
| yunyi | 历史样例常见内联 bearer、`preferred_auth_method` 和额外激活脚本 | `preferred_auth_method` 不在当前顶层定义。先取得服务方支持的独立授权方式，不把未知激活脚本设成必经步骤 |
| rpcod / 旧自定义 `codex` ID | 过去有人手工改认证文件并复用通用名称 | 用明确的独立 ID 和受支持的凭据方式。不要覆盖官方登录文件或为解决认证错误扩大文件权限 |

若其中任一服务明确支持独立 API Key 与 Responses，就按 6.2 的结构另建一个专属配置。只把已核实的模型、基址和认证方式填进去。若依赖服务专有登录或受管配置，通用模板可能完全不适用。无法核实数据去向时，保留原来的可信环境。

旧的 [Packy 教程](https://docs.packyapi.com/docs/cli/3-codex.html)、[rpcod 资料](https://ncnnujysujcj.feishu.cn/wiki/KaQZwRaE6ivzlOku5rwcRdTHnPf) 和 [yunyi 资料](https://dcnp82fx8qqw.feishu.cn/wiki/Iq8KwRLF7i9pg4kN83HckdOVnUc)只作迁移出处，访问可能要求授权。

## 8. 可选能力按需一项一项验证

### 模型列表、限流与费用

0.174.0 起，部分兼容 HTTPS 网关可通过 `/models` 填充模型选择器。明确指定 `model_catalog_url` 时还要遵守该选项要求的目录格式。模型列表能读到某个 ID，只代表完成了发现步骤。发出一次获准的简单请求，检查实际模型和用量，再判断账户是否可用。

0.175.0 的 `/status` 可显示自定义服务报告的限流信息。0.178.0 为支持的服务增加月支出和 70%、85% 警告。`usage_url` 只支持相应自定义 Provider，通常类似 `/v1/usage/me` 的完整 URL。它和目录地址都可能使用服务凭据，保持缺省比猜测地址更合适。没有支出栏不能解读为免费或不限额。

### 流式、工具调用和压缩

| 能力 | 用什么小任务验证 | 怎么判断 |
|---|---|---|
| 基本文本 | 只让模型返回一个短语 | 是否得到完整回复以及结束事件 |
| 流式响应 | 请求列出三步计划，观察是否有最终状态 | 能收到首段不代表能正常结束 |
| 文件工具 | 在脱敏仓库只读一个明确文件 | 工具参数、实际执行结果和返回内容是否一致 |
| 结构化输出 | 请求极小的 JSON 对象并在调用端校验 | JSONL 事件和最后一条消息是不同输出 |
| 上下文管理 | 用逐步增加的非敏感样例核实长任务 | 先查窗口与输出预算，再查托管压缩是否实现 |

只有确认服务支持相应能力时，再添加最后一张表。下方完整示例基于第 6.2 节，表示没有实时网页访问且服务端不支持托管压缩。已写入基础配置的读者只合并最后一张表，避免重复定义。

```toml
model_provider = 'company_gateway'
model = 'replace-with-provider-model-id'
sandbox_mode = 'read-only'
approval_policy = 'never'
web_search = 'disabled'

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

`remote_compaction` 的另一可选值是 `v2`。客户端声明不会为远端实现接口。`request_max_retries`、`stream_max_retries`、`stream_idle_timeout_ms` 和 `websocket_connect_timeout_ms` 属于不同阶段，先找出失败发生在哪一段。服务返回 Retry-After 时优先按其要求退避。

## 9. 一次可以回退的迁移演练

1. 在旧环境记下版本、模型、Provider ID、目录、分支、身份类型和可运行的只读用例。把主配置备份在本机受保护位置。
2. 为目标服务准备一份新 profile。只在核实地址和认证配置后启动。保留原文件，避免影响现有任务。
3. 在同一脱敏测试目录新开目标会话，先问一个不需要工具的问题，再读一个确定存在的文件。记录首个失败点。
4. 用 `/status` 核对模型、服务方、访问范围和用量。确认会话实际运行在本地、Cloud 还是远程服务。
5. 在 IDE 和 App 各自确认相同项目、宿主、工作区和配置根。CLI 一次性的 `--profile` 不会自动传给已经打开的另一端。
6. 迁移通过后再把目标设成新会话默认。回退时退出新会话，恢复已验证的配置组合，检查环境变量和端点覆盖，再开新线程复测。

如果旧线程不能继续，不要反复重发可能已经完成的提交、部署、上传或计费请求。先查目标端的实际状态。

## 10. 按错误特征缩小范围

| 现象 | 第一轮只做什么 | 避免误判 |
|---|---|---|
| `Ignored unsupported project-local config keys` | 查用户文件与项目文件 | 受信任项目也会过滤 `model_provider` 和 `model_providers` |
| 401 | 核对发出请求的主机是否拥有对应授权 | 一个服务登录成功不能授权另一个服务 |
| 403 | 查组织范围、目标模型或区域 | 不用更宽沙箱解决服务侧拒绝 |
| 404 | 查基址拼接、部署 ID 和 Responses | 先查接口再换模型 |
| 429 | 区分瞬时限流与账单额度 | 不要无界重试 |
| `stream disconnected before completion` | 查是否已经收到结束事件，核对代理和流超时 | WebSocket 与普通 HTTP 可以表现不同 |
| 只读问答成功，工具调用失败 | 核对模型、工具协议、审批和实际路径 | 先分开测工具，不先调整全局网络 |
| 同一机器两端结果不同 | 比较实际进程、用户目录、分支和线程 | 扩展宿主可能在 WSL，桌面任务可能在另一工作树 |

## 11. 资料与延伸

- OpenAI 发布说明　[0.168.0](https://github.com/openai/codex/releases/tag/rust-v0.168.0)、[0.169.0](https://github.com/openai/codex/releases/tag/rust-v0.169.0)、[0.174.0](https://github.com/openai/codex/releases/tag/rust-v0.174.0)、[0.175.0](https://github.com/openai/codex/releases/tag/rust-v0.175.0)、[0.177.3](https://github.com/openai/codex/releases/tag/rust-v0.177.3)、[0.178.0](https://github.com/openai/codex/releases/tag/rust-v0.178.0)、[0.180.0](https://github.com/openai/codex/releases/tag/rust-v0.180.0)
- 0.180.0 固定版本　[配置字段定义](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)、[命令入口](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/cli/src/main.rs)
- [Provider 标识、协议与校验](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/model-provider-info/src/lib.rs)、[网关认证要求](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/model-provider-info/src/gateway_oauth.rs)、[保留名称和用户配置校验](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/config/src/config_toml.rs)。
- 完整字段见 [第 03 篇：Codex 配置总手册（config.toml、字段字典、HN246 本机版）](/console/articles/ai-agent-codex-codex-edeadb5e)。三端的对照实验见 [第 05 篇：Codex CLI、插件、App 三端联动实战](/console/articles/ai-agent-codex-codex-cli-app-afad6d17)。
