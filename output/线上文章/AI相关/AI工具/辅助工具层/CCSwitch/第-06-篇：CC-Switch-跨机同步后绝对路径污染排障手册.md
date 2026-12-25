---
title: "第 06 篇：CC Switch 跨机同步后绝对路径污染排障手册"
slug: "ai-ccswitch-ccswitch-2b997b92"
summary: "从 chrome-devtools MCP 指向旧电脑 npm 缓存的实案出发，按 CC Switch v4.0.61 核对 MCP、应用配置目录、WSL、设备状态和进程环境，附只输出文件名与行号的 PowerShell 检查。"
category: "CCSwitch"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "辅助工具层"
  - "CCSwitch"
tags:
  - "MCP"
  - "故障排查"
  - "Codex"
  - "CCSwitch"
  - "跨机同步"
  - "绝对路径"
status: "published"
sortOrder: 60
cover: ""
originalId: "6a2d291d8a2b1c68f2cac070"
originalSlug: "ai-ccswitch-ccswitch-2b997b92"
originalStatus: "published"
publishedAt: "2026-05-30T11:26:29.663Z"
updatedAt: "2026-12-25T13:29:05.478Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 06 篇：CC Switch 跨机同步后绝对路径污染排障手册

> 2026-12-24 核对，适用 CC Switch `v4.0.61`。导入后 Claude 和 Codex 都能正常对话，偏偏本地 MCP 启动不了。此时先查是谁启动了哪个程序、它拿到了哪条缓存路径。重填模型密钥很难解决一个本机目录权限错误。

[[toc]]

## 1. 一条旧路径如何影响另一台电脑

原故障发生在从公司电脑迁回个人电脑之后。`chrome-devtools` MCP 的环境里显式指定了 `npm_config_cache`，指向公司电脑用户目录。

```text
迁移来的缓存路径    C:\Users\Administrator\.codex\npm-cache
个人电脑用户目录    C:\Users\HN246
```

`npx` 启动 `chrome-devtools-mcp` 时会读取 npm 配置。在个人电脑上，旧目录不存在或当前用户不可写，工具可能在启动、准备包或列出工具时就失败。这个例子只能说明那条配置在目标机不合适。日志里看到别的用户名时，先确认它是否属于正在生效的条目。

这里还有一个容易混淆的事实。[个人电脑报告](/articles/ai-ccswitch-codex-node-node-laptop-5ap3767k-2026-04-30-525003e4)记录的 npm 用户级缓存位于 `.kiro\npm-cache`。独立 PowerShell 中的 `npm config get cache` 完全可能显示正确，MCP 子进程却有另一条环境变量覆盖。必须把两层分别检查。

## 2. 先根据失败位置分流

| 现象 | 优先检查 | 暂时不用做 |
| --- | --- | --- |
| 客户端能聊天，单个本地 MCP 启动失败 | 该条目的 command、args、env、工作目录和依赖 | 批量重装所有工具 |
| 独立 PowerShell 能运行 Node，Codex 里的脚本初始化失败 | 比对程序路径、环境继承和启动器，见[第二篇](/articles/ai-ccswitch-codex-node-ccswitch-codexprovider-node-5922efbb) | 修改模型、收费套餐或中转地址 |
| 导入后一个客户端始终看不到 MCP | 目录指向、是否勾选目标应用、是否写入成功、项目或插件来源 | 再覆盖整库 |
| 服务能启动，却在访问远端时返回 401、403 | 连接授权、凭据和目标服务权限 | 更改本机 npm 缓存 |
| 只有旧会话报 404，新会话正常 | 上次用的模型和聚合供应商，先看 v4.0.61 修复说明 | 删除会话与登录文件 |
| Windows 正常，WSL 失败 | 检查 Node、npx、用户目录和工作目录是否来自同一环境 | 复制 Windows 整份 PATH |

## 3. 找到真正生效的那份配置

### 3.1 三个位置分别负责什么

1. **工具自身配置目录**。v4.0.49 起 19 个受管应用均可在「设置 → 应用配置」指定目录。修改后重启并确认目标工具也读这个目录。WorkBuddy 和 Qoder CLI 的国内、国际版本各有目录。
2. **CC Switch 数据目录**。默认 `~/.cc-switch/cc-switch.db` 管理供应商、MCP、提示词等数据库记录。改过「设置 → 数据 → 存储位置」时，先看实际位置。应用不会替你搬走旧文件。
3. **本机状态**。`~/.cc-switch/settings.json`、`live-state.json`、`codex-login-stash.json` 和 `backups/live-first-write/` 仍留在本机。`live-state.json` 记录模式和上次写入，出现旧字符串不等于它正在启动 MCP。

### 3.2 MCP 常见落地文件

| 应用 | 默认用户级位置 | 重点 |
| --- | --- | --- |
| Claude Code | `~/.claude.json` 的 `mcpServers` | 和 `~/.claude/settings.json` 分开，再核对项目根 `.mcp.json` |
| Codex | `~/.codex/config.toml` 的 `[mcp_servers]` | 先确认 `CODEX_HOME` 与实际启动目录 |
| Gemini CLI | `~/.gemini/settings.json` 的 `mcpServers` | Windows 与 WSL 分开 |
| Antigravity | `~/.gemini/config/mcp_config.json` | 不要按 Gemini CLI 的路径查 |
| OpenCode | `~/.config/opencode/opencode.json` 的 `mcp` | 先核对客户端正在读的配置 |

进入 CC Switch 的 MCP 页面时，程序会只读扫描支持的应用用户级配置并提示未纳管项。这个扫描不覆盖项目级或插件提供的 MCP。隐藏应用只改变显示，已同步条目仍可能保留。发现重名服务器时，先判断当前调用来自用户配置、项目、插件还是已有托管条目。

## 4. Windows 上先做只读检查

### 4.1 确定程序与缓存

在实际出问题的系统和工作目录执行。下列结果可能包含本机路径，仅在本机查看。

```powershell
$HOME
Get-Location
Get-Command node,npm,npx -All -ErrorAction SilentlyContinue |
  Select-Object Name,Source,CommandType
node -e "console.log(process.execPath, 'node-runtime-ok')"
npm config get userconfig
npm config get cache
npm config get prefix
```

如果这里已经失败，先把 Node 和 npm 自身的问题处理好。这里正常也要继续核对 MCP 表单里的变量。服务启动前的宿主进程、系统用户、终端 profile 和 GUI 启动环境可能不同。

### 4.2 查找旧用户名，避免打印配置整行

把下面的旧用户名替换为迁移来源的用户名。示例同时考虑单反斜杠、JSON 双反斜杠和正斜杠。只扫描列出的文本文件，输出命中的路径与行号。自定义目录或不同工作区需要手动补入实际路径。

```powershell
$oldUser = 'Administrator'
$pattern = '(?i)[a-z]:[\\/]+Users[\\/]+' +
  [regex]::Escape($oldUser) + '(?:[\\/]+|$)'
$codexRoot = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$claudeRoot = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }
$paths = @(
  (Join-Path $codexRoot 'config.toml')
  (Join-Path $claudeRoot 'settings.json')
  (Join-Path $HOME '.claude.json')
  (Join-Path $HOME '.gemini/settings.json')
  (Join-Path $HOME '.cc-switch/settings.json')
  (Join-Path $HOME '.npmrc')
  (Join-Path (Get-Location) '.mcp.json')
  (Join-Path (Get-Location) '.npmrc')
)
foreach ($file in $paths) {
  if (Test-Path -LiteralPath $file -PathType Leaf) {
    Select-String -LiteralPath $file -Pattern $pattern -Encoding utf8 |
      Select-Object Path,LineNumber
  }
}
```

这个检查只识别形如盘符加 `Users` 的路径，不检查数据库、网络共享、Linux 家目录或由变量拼接的路径。没有命中时，继续到 MCP 表单内查实际值。命中也不要整文件替换，历史备注和有意保留的跨用户目录都可能匹配。

### 4.3 优先看的字段

| 字段 | 常见问题 | 修正原则 |
| --- | --- | --- |
| `command` | 旧机器上的 `node.exe`、`npx.cmd` 或 Python 路径 | 先验证目标机能解析程序，参数在独立字段逐项填写 |
| `args` | 旧项目根目录、脚本文件、浏览器可执行文件 | 查目标文件存在性及所属系统，保留实际需要的参数 |
| `npm_config_cache`、`npm_config_prefix` | 旧用户名、盘符、只有管理员可写的目录 | 没有专项需求时移除多余覆盖，确需单独目录时使用本机可写位置 |
| `cwd`、配置文件和日志路径 | 目录不存在、WSL 挂载点不同 | 在执行程序的系统内验证 |
| `PATH`、`TEMP`、`TMP` | 复制了另一台机器的整份变量 | 去掉无意引入的覆盖，保留本机必要配置 |

不要假定所有 MCP 程序都会展开 `%USERPROFILE%`、`~` 或 `$HOME`。表单通常把字符串交给目标进程，是否展开由宿主或程序决定。需要按机器解析的目录时，优先让应用使用自己的默认值。

## 5. 修一次，验证三次

### 5.1 安全备份

先暂停云端自动上传。导出 SQL，保留待修改的原配置文件，再记录受影响的应用、服务器名、启用状态和失败时间。不要在公开日志里粘贴请求头、环境变量值和完整 JSON。

### 5.2 按来源修正

- **CC Switch 纳管的 MCP**。在 MCP 页找到对应条目，检查 command、参数、环境变量和目标应用。只移除失效的缓存覆盖，或填入核对过的本机目录。保存后确认目标文件写入成功。
- **项目或插件提供的 MCP**。从对应项目配置或插件选项修改。只改同名的用户级条目，可能根本没有触及故障进程。
- **供应商连接字段**。到供应商卡片编辑地址、凭据和模型。普通 4.x 切卡通常不会改 Codex 的 `[mcp_servers]`。如果 MCP 旧值反复出现，检查重新同步、配置导入、工具自身或插件写入的时间。
- **本机设置或 WSL**。对照应用自定义目录、启动命令和实际用户。Windows 上的 CC Switch 不会自动识别所有 WSL 配置。需要时显式选择发行版内的目录，并确认 CLI 实际使用它。

例如，一个服务本来只需要 `npx` 和它自己的参数，迁移后多出一个指向旧用户的缓存变量。先只去掉这个覆盖，命令、参数和其他环境变量都保持原样。这样下一次复测才有解释力。

### 5.3 分三次复测

1. **立即验证**。重启相应客户端或 MCP 进程，检查服务器能否启动、能否列出工具，再执行一条获准的只读调用。只看到 connected 还不够。
2. **切换后验证**。在可控的测试环境中切回原卡，重新检查同一条目。记录旧值首次出现的动作，避免把普通切卡和重新导入混为一谈。
3. **跨机验证**。在 B 备份后，按[第五篇](/articles/ai-ccswitch-ccswitch-0c54d5c6)核对来源和快照方向。确认下载不会带回旧机器专属路径，再恢复自动上传。

## 6. 为什么不直接改数据库

旧记录里出现过供应商表、MCP 配置和应用设置等线索。当前版本的表结构与字段可能已经改变。普通修复优先从管理界面和原生配置入口完成，避免直接修改 `cc-switch.db`、`live-state.json` 或任何登录暂存文件。

如果界面显示无法解析条目，先保存错误、版本与来源，检查是否由更高版本写入。发生导入警告时，核对哪些供应商没能落地。需要回退就暂停上传，选择导入前的备份，再逐项确认原生文件。历史备份里有旧路径不等于该路径仍在使用。

## 7. 可以直接复用的排障说明

```text
请只读定位当前机器的 MCP 启动故障。
先区分是模型没有工具、Node 无法执行、MCP 子进程启动失败，还是远端拒绝请求。
核对运行系统、实际程序路径、应用配置目录、服务器来源、参数和 npm 缓存。
只报告脱敏后的文件名、字段名、行号与错误类型，不输出完整配置或令牌。
不要修改数据库、登录文件、系统 PATH，也不要上传或导入快照。
给出一个最小修改方案、三步复测办法和对应回退位置。
```

[公司电脑原始样本](/articles/ai-ccswitch-codex-node-node-desktop-oap8vid-2026-04-30-69678b25) · [个人电脑原始样本](/articles/ai-ccswitch-codex-node-node-laptop-5ap3767k-2026-04-30-525003e4) · [Node 初始化故障实录](/articles/ai-ccswitch-codex-node-ccswitch-codexprovider-node-5922efbb)

## 资料与版本依据

- [CC Switch v4.0.61 正式版（2026-12-23）](https://github.com/farion1231/cc-switch/releases/tag/v4.0.61)
- [应用目录、数据与授权中心](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/1-getting-started/1.5-settings.md)
- [各应用配置文件、写入范围与备份](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/5-faq/5.1-config-files.md)
- [MCP 服务器配置和同步位置](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/3-extensions/3.1-mcp.md)
- [环境变量冲突](https://github.com/farion1231/cc-switch/blob/v4.0.61/docs/user-manual/zh/5-faq/5.4-env-conflict.md)
- [npm 配置项与优先级](https://docs.npmjs.com/cli/v11/using-npm/config/)
