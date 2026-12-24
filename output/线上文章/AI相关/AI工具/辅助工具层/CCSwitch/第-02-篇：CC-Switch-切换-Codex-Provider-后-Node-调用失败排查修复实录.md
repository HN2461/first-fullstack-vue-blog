---
title: "第 02 篇：CC Switch 切换 Codex Provider 后 Node 调用失败排查修复实录"
slug: "ai-ccswitch-codex-node-ccswitch-codexprovider-node-5922efbb"
summary: "还原一次 CC Switch 3.x 切换 Codex 后 Node 能显示版本却无法执行脚本的故障。对照两份 Windows 实测报告，按 v4.0.61 和 Codex 0.180.0 区分工具缺失、路径错误与环境继承问题。"
category: "CCSwitch"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "辅助工具层"
  - "CCSwitch"
tags:
  - "故障排查"
  - "Codex"
  - "CCSwitch"
  - "Windows"
  - "Node.js"
  - "PowerShell"
  - "环境配置"
status: "published"
sortOrder: 20
cover: ""
originalId: "6a2d291d8a2b1c68f2cac050"
originalSlug: "ai-ccswitch-codex-node-ccswitch-codexprovider-node-5922efbb"
originalStatus: "published"
publishedAt: "2026-05-30T10:00:56.019Z"
updatedAt: "2026-11-14T08:00:00.000Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 02 篇：CC Switch 切换 Codex Provider 后 Node 调用失败排查修复实录

> 这是 2026 年 4 至 5 月的一次排障实录。2026-12-24 依据 CC Switch v4.0.61 和 Codex 0.180.0 的配置定义复核。两台机器的原始输出见文末。本文保留真实修复过程，另给出适用于现在的检查顺序。

[[toc]]

## 1. 先判断命令有没有执行

当时个人电脑上的 Codex 能执行 `node -v`，却在 `node -e` 时报 `ncrypto::CSPRNG(nullptr, 0)`。同一台电脑的外部 PowerShell 可以正常执行脚本。后来只补回进程缺少的基础环境变量，脚本就恢复了。这个对照比重装 Node 更有判断价值。

今天遇到“切换后 Node 用不了”，先区分下面四种表现。

| 实际现象 | 第一项检查 | 继续查什么 |
| --- | --- | --- |
| 模型只能回答，完全没有终端或改文件工具 | 同一目录下，自己打开 PowerShell 能否运行 Node | v4.0.61 修复了部分路由供应商下 Codex 缺少工具的问题。先查路由、模型工具能力和客户端权限 |
| 系统找不到 `node`，或两处命中不同文件 | `Get-Command node -All` 和 `where.exe node` | 启动 IDE 时继承的 PATH、多份安装、WSL 与 Windows 路径 |
| 版本可读，但脚本在 Node 初始化阶段失败 | 两处都运行同一条 `node -e` | 父进程环境、Codex 环境策略、进程启动参数、错误原文 |
| Node 脚本正常，只有 `npm`、`npx` 或 MCP 失败 | 看失败阶段和可执行文件类型 | PowerShell 脚本执行策略、代理、证书、缓存路径及 MCP 单独注入的变量 |

## 2. 可复制的双终端对照

先进入相同的工作目录，分别在**独立 PowerShell** 和 **Codex 实际执行命令的环境**里运行下段。不要把 IDE 里另开的一页终端当作 Codex 子进程。原记录提到的 `checkNodeRuntime.ps1` 属于当时的项目，下面的检查不依赖那个文件。

```powershell
Get-Command node,npm,npx -All -ErrorAction SilentlyContinue |
  Select-Object Name,CommandType,Source
where.exe node
node --version
node -e "console.log(process.execPath, 'node-runtime-ok')"
"nodeExitCode=$LASTEXITCODE"

$names = 'SystemRoot','ProgramData','ComSpec','APPDATA','LOCALAPPDATA',
         'USERPROFILE','HOME','HOMEDRIVE','HOMEPATH','TEMP','TMP','PATH',
         'NODE_OPTIONS','OPENSSL_CONF','NODE_EXTRA_CA_CERTS','npm_config_cache'
foreach ($name in $names) {
  $value = [Environment]::GetEnvironmentVariable($name, 'Process')
  [pscustomobject]@{ Name = $name; Present = -not [string]::IsNullOrWhiteSpace($value) }
}
```

这段只显示关键变量是否存在。`process.execPath` 用于确认真正运行的文件。`where.exe` 搜索 PATH，PowerShell 还会解析别名、函数和脚本，所以两种结果不一定一样。对外发报告前，把路径里的用户名、项目名脱敏。

如果两处 Node 都能运行，再比较 npm。先确认实际调用的是 `npm.ps1` 还是 `npm.cmd`。只在当前电脑查看这些输出，内部仓库 URL 也可能包含身份信息。

```powershell
npm --version
npm config get userconfig
npm config get registry
npm config get cache
npm config get prefix
npm config get strict-ssl
```

如果只有 npm 脚本被 PowerShell 拦截，先查看 `Get-ExecutionPolicy -List` 和组织要求。若只有安装包时报证书错误，应核对受信任的 CA 和代理配置。不要从另一台电脑照搬 `strict-ssl=false`。

## 3. 两份样本实际说明了什么

| 2026-04-30 采样项 | 公司电脑 DESKTOP-OAP8VID | 个人电脑 LAPTOP-5AP3767K |
| --- | --- | --- |
| 采样时间（UTC+8） | 09:30:55 | 20:14:02 |
| Node / npm | v24.12.0 / 11.6.2 | v24.12.0 / 11.6.2 |
| Node 可执行文件 | `D:\DevEnv\nodejs\node.exe` | `E:\DevEnv\nodejs\node.exe` |
| 该份报告中的 `node -e` | 返回 `node-runtime-ok` | 返回 `node-runtime-ok` |
| npm 源 | registry.npmjs.org | registry.npmmirror.com |
| 缓存 | D 盘 Node 目录下的 node_cache | 用户目录下的 `.kiro\npm-cache` |
| 全局前缀 | `D:\DevEnv\nodejs\node_global` | `E:\DevEnv\nodejs\node_global` |
| TLS 严格检查 | false，历史设置，不建议沿用 | true |
| npm doctor | 版本检查有 Not ok | 版本和默认仓库检查有 Not ok |

两个样本都能执行 Node 脚本，也都输出了随机数检查结果和 146 个内置根证书。这个数字只反映当时的运行时，不能验证目标网站证书链。`npm doctor` 能执行完也不等于所有检查都通过。

个人电脑的报告记录了能运行的环境。实际出错的是另一条启动链里由 Codex 创建的命令进程。两份报告可以证明当时有可工作的安装，不能证明故障进程也拿到了同样的环境。

## 4. 当年的修复过程

### 4.1 只改环境，保持程序不变

故障进程中还能看到 PATH、TEMP、TMP、USERNAME，却缺少当时正常终端具备的多项 Windows 基础变量。

- `SystemRoot`
- `ProgramData`
- `COMSPEC`
- `APPDATA`
- `LOCALAPPDATA`
- `HOME`
- `HOMEDRIVE`
- `HOMEPATH`

在同一台机器上临时补回这一组变量后，`node -e` 恢复，期间没有重装 Node、修改注册表或更换 npm 源。因此可以把这次问题缩小到会话环境差异。由于实验一次补回多项，不能据此断定只有某个特定变量是唯一原因。

### 4.2 配置从哪里来

当时使用的 CC Switch 3.x 会保存更大范围的供应商配置快照。个人电脑中名为 `mycodex-1777115900072` 的历史 Provider 快照和当时生效的 `config.toml` 都有下面的设置。

```toml
[shell_environment_policy]
inherit = "core"
```

当时抽查的其他卡片并非全部包含这个设置。旧快照说明为何问题可能在换卡后重现。仅凭快照无法推断最初是谁添加的。修好落地文件后，如果仍使用原先的 3.x 客户端，还应检查原供应商保存的配置。

### 4.3 当时有效的修订

当事人在个人电脑上把上面的继承方式改成了以下值，完全退出并重开 Codex 后复测成功。

```toml
[shell_environment_policy]
inherit = "all"
```

**这是当年的实验结果。** 使用 `all` 会扩大可继承的环境范围。父进程里可能有代理、云服务凭据或其他任务的配置。先核对团队允许的变量和启动环境，不要把这段设成所有机器的统一模板。

## 5. 当前版本怎么定位

### 5.1 检查 Codex 配置来源

默认用户配置在 `~/.codex/config.toml`。如果设置了 `CODEX_HOME`，到实际目录核对。另查受信任项目中的 `.codex/config.toml`、当前 profile、启动参数及组织要求。在 CC Switch 的「设置 → 应用配置 → Codex」确认写入目录与 Codex 读取目录一致。

Codex 0.180.0 的配置定义允许 `inherit` 取 `core`、`all` 或 `none`。`core` 是平台核心集合，`all` 从完整父环境起步，`none` 不继承父进程变量。后面仍有筛选、默认排除和显式设置。父进程原本没有的值不会凭空出现。

新版支持按变量名模式配置 `[shell_environment_policy.filters]`，值为 `include` 或 `exclude`。同一策略里，`filters` 不能与旧的 `include_only` 或 `exclude` 数组混写。过窄的包含列表同样可能让基础变量消失。定位时只记录规则名称，不复制 `set` 中的实际值。

### 5.2 把切卡动作和其他写入分开

v4.0.61 切换 Codex 时主要改当前供应商表、请求地址、模型、推理档位及少数兼容项。`shell_environment_policy` 不属于手册列出的常规替换项。做一次对照时，先备份配置，在本机仅比较策略段，切换一次、重新打开，再观察下面三种结果。

- **策略没变，进程环境变了**。对照启动器、Windows/WSL、工作目录和父进程环境。先从一个已知正常且受信任的终端启动 Codex。
- **策略确实变了**。记录客户端版本、切换时间、触发步骤和变动的键。检查是否同时做了配置导入、编辑或旧版恢复，再判断写入者。
- **只有模型工具不见了**。检查路由协议、模型声明和客户端版本。没有发起命令时修改 npm 缓存无法解决问题。

若使用路由，配置里可能只有顶层 `openai_base_url` 指向本地，也可能出现 `model_provider = "custom"`。按实际启用的表判断，不能取文件里第一个 `base_url`。统一会话历史会影响供应商标识，不能修复 Windows 变量。

### 5.3 最小改动与复测

1. 备份当前实际生效的 TOML。与工作正常的同机环境比较，只修已证明错误的路径、筛选或启动配置。组织托管的限制由管理员确认。
2. 保存任务，完全退出相关客户端，再从相同目录启动。聚合模型目录发生变化时，按提示重启 Codex 守护进程，先确认不会打断其他会话。
3. 重跑第 2 节，记录退出码、程序路径与必要变量。再运行项目实际需要的一条测试命令。
4. 若故障与切换有关，再做一次 A → B → A，确认每次切换前后 Node 都能运行。任何一步变差，恢复本次改动前的配置并记录该步。

当年的最终复测记录如下。旧仓库的脚本名、E 盘路径、Corepack 和证书数量只用于回看当时的环境。

- `scripts/checkNodeRuntime.ps1` 通过
- `node -v` 通过
- `node -e "console.log('node-runtime-ok')"` 通过
- `crypto.randomBytes()` 通过
- `npm -v` 通过
- `npx -v` 通过
- `corepack --version` 通过
- `process.execPath` 命中 `E:\DevEnv\nodejs\node.exe`
- `tls.rootCertificates.length` 正常返回 `146`
- `where.exe` 与 `Get-Command` 都命中正确的 Node / npm / npx / corepack

## 6. 如何继续排查

如果 `node -e` 在所有终端都失败，保留完整错误及退出码，再查系统安装、运行时和本机策略。如果仅 MCP 启动失败，尤其是日志出现另一台电脑的用户名，接着看[跨设备路径排查](/articles/ai-ccswitch-ccswitch-2b997b92)。

两台机器的原始记录分别见[公司电脑样本](/articles/ai-ccswitch-codex-node-node-desktop-oap8vid-2026-04-30-69678b25)与[个人电脑样本](/articles/ai-ccswitch-codex-node-node-laptop-5ap3767k-2026-04-30-525003e4)。分享新样本时只给必要字段，不上传完整 `.npmrc`、`auth.json`、数据库或环境变量转储。

## 资料与版本依据

- [CC Switch v4.0.61 正式版（2026-12-23）](https://github.com/farion1231/cc-switch/releases/tag/v4.0.61)
- [各应用配置文件、写入范围与备份](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/5-faq/5.1-config-files.md)
- [应用目录、数据与授权中心](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/1-getting-started/1.5-settings.md)
- [供应商切换与重启条件](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/2-providers/2.2-switch.md)
- [Codex 0.180.0 配置 Schema](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/core/config.schema.json)
- [Codex 配置参考](https://developers.openai.com/codex/config-reference/)
- [npm 配置项与优先级](https://docs.npmjs.com/cli/v11/using-npm/config/)
- [Node.js 版本与支持周期](https://nodejs.org/en/about/previous-releases)
