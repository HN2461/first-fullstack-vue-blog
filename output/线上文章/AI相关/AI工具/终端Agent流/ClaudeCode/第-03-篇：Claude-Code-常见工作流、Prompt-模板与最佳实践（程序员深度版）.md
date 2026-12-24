---
title: "第 03 篇：Claude Code 常见工作流、Prompt 模板与最佳实践（程序员深度版）"
slug: "ai-agent-claudecode-claudecode-8b6661f9"
summary: "用可复现的 Prompt 组织开发、审查和交付，更新 /loop 的 30 天期限、会话恢复、/ship 与 /steward 的写入范围，以及非交互 JSON 多轮结果的验收。"
category: "ClaudeCode"
categoryPath:
  - "AI相关"
  - "AI工具"
  - "终端Agent流"
  - "ClaudeCode"
tags:
  - "Claude Code"
  - "工作流"
  - "Prompt 模板"
  - "Debug"
  - "Refactor"
  - "Verify"
status: "published"
sortOrder: 30
cover: ""
originalId: "6a2d291d8a2b1c68f2cabf22"
originalSlug: "ai-agent-claudecode-claudecode-8b6661f9"
originalStatus: "published"
publishedAt: "2026-05-30T08:58:26.838Z"
updatedAt: "2026-11-17T15:21:29.478Z"
exportedAt: "2026-10-18T11:58:42.583Z"
---
# 第 03 篇：Claude Code 常见工作流、Prompt 模板与最佳实践（程序员深度版）

> 把目标、文件范围、验证命令和需要人工确认的动作写进任务说明。下面从读仓库开始，一直讲到如何判断后台工作和 CI 是否真正完成。
>
> 核验于 2026-12-24。npm `latest` 和 `next` 均为 `2.1.358`，`stable` 为 `2.1.352`。下文按官方文档及发布记录标明版本条件。本机 `2.1.346` 仅用于核对命令行帮助。

[[toc]]

## 0. 升级后，先复查自动化任务

### 0.1 无人值守：拒绝需要批准的动作，仍要验收任务结果

2.1.319 新增 `permissions.denyInsteadOfPrompting`。它让本来需要等待批准的工具调用直接被拒绝，回合继续；已经被规则、权限模式或 auto 分类器批准的动作仍可执行。该设置来自用户/managed 或 `--settings`，仓库不能替用户开启。

```json
{
  "permissions": {
    "denyInsteadOfPrompting": true
  }
}
```

单次 `-p` 运行也可使用 `--permission-prompts none`。但这不会替你回答初始项目信任或项目 MCP 审批；开启后 AskUserQuestion 和部分计划工具也不可用。必须在任务说明中写清遇到拒绝时如何汇报。

2.1.353 起，后台工作引发额外回合时，`--output-format json` 的 `result` 只包含最后一轮文字。较早的回答在 `earlier_results` 数组中，旧版可能没有这个字段。先检查进程退出码和 `is_error`，再查拒绝记录、测试报告与实际产物。第 10 节给出读取示例。

### 0.2 定时任务的 Skill 调用应显式收敛范围

2.1.325 起，定时任务和 `/loop` 调用声明 `allowed-tools` 或 hooks 的 Skill 可能等待批准。若已审阅一个名为 `daily-check` 的 Skill，确实要让它自动执行，可在合适的 settings 层添加：

```json
{
  "permissions": {
    "allow": ["Skill(daily-check)"]
  }
}
```

先在前台手动运行一次。再用下面的提示验证调度和停止条件。

```text
/loop 5m 只读检查当前分支的 CI 状态。通过或失败后报告链接并停止，不推送、不重试失败的工作流。
```

- **有效期**。2.1.330 起新建的周期任务最长 30 天。旧版创建的固定周期任务保留原来的 7 天上限，升级不会延长它们。
- **停止**。固定间隔任务要明确请 Claude 取消，或在 `/tasks` 里选中对应任务再确认停止。仅按 Esc 或 Ctrl+C 不会取消固定周期。自定间隔的循环可在等待时于空输入框按 Esc 停下。
- **离线运行**。本地循环只在会话运行且空闲时触发。`/schedule` 管理云端定时任务，旧别名 `/routines` 仍有效。云端需单独准备仓库权限、依赖和运行环境。

### 0.3 长任务、后台执行和恢复

- 2.1.317 起，不同模型的子代理/队友使用各自保存的 effort 或模型默认值；2.1.316 的 `CLAUDE_CODE_SUBAGENT_EFFORT` 可为未显式指定的情况设默认值。
- 用 `/tasks` 区分正在执行、等待权限和已结束的工作。2.1.354 起，如果同一会话仍在别处打开，终端恢复时会提醒。两个窗口无法同步彼此的新操作，继续改文件前先确认哪边在写。
- 2.1.326 修复后台服务缺少启动 shell 的网关/认证配置时误用其他登录态的问题：缺少关键网关状态会在发模型请求前停止。恢复失败时先恢复预期启动环境。
- `/rewind` 不保证恢复 shell/MCP 造成的所有改动；新版本会把无法跟踪的变更显示为 `Code changes unknown`。发布回滚仍依赖 Git、数据库及文件备份。

空闲压缩默认只在满足条件时运行：自动压缩开启、使用一小时缓存 TTL、上下文达到默认 200,000 token 门槛、空闲约一小时且电脑保持唤醒。`idleCompaction=false` 可以关闭它；不能把一次空闲后摘要理解成历史文件丢失。

### 0.4 适合复制的升级验收提示

```text
先读取仓库约定和当前差异，确认本次允许的文件与命令。
完成一个可复现的小改动，执行项目已有验证。
遇到权限拒绝、后台失败或缺少网关配置时，说明失败步骤与剩余工作。
最终给出实际变更、执行过的检查、失败项与可复现证据。
```

参见 [非交互输出](https://code.claude.com/docs/en/headless)、[会话定时任务](https://code.claude.com/docs/en/scheduled-tasks)、[2.1.330](https://github.com/anthropics/claude-code/releases/tag/v2.1.330)、[2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353)。


---

## 先给一条主线

```text
定位目标 → 只读研究 → 明确计划 → 小步实施 → 运行验证 → 检查 diff → 记录剩余风险
```

这条主线可以映射到 Claude Code 的入口：

| 阶段 | 推荐入口 |
| --- | --- |
| 定位和只读研究 | 普通提示、`plan` 模式、Explore subagent、`/deep-research` |
| 计划 | `/plan`、`claude --permission-mode plan` |
| 小步实施 | `default` / `acceptEdits`，明确文件范围 |
| 并行 | `/subtask`、`/fork`、Agent Teams、`/batch` |
| 验证 | `/run`、`/verify`、项目测试、构建和真实启动 |
| 长会话维护 | `/compact`、`/context`、`/goal`、`/resume` |
| 交付 | `/diff`、`/code-review`、`gh pr create` 或平台集成 |

---

## 1. 接任务前先决定四件事

每次输入前先写清：

1. **结果**：最终要看到什么文件、行为或报告。
2. **范围**：允许读取、修改和运行哪些目录/命令。
3. **约束**：兼容性、编码、性能、权限、不能改的接口。
4. **证据**：什么测试、构建、截图、日志或 diff 才算完成。

模糊输入：

```text
帮我优化这个项目。
```

可执行输入：

```text
目标：把登录接口的超时从偶发 30 秒降低到 3 秒以内。
范围：只检查 backend/src/auth 和相关测试，不改数据库 schema。
约束：保持现有错误响应格式，使用项目现有日志工具。
步骤：先只读定位和给计划，批准后再修改。
完成证据：运行 auth 测试、构建后端，展示关键 diff 和仍未覆盖的风险。
```

---

## 2. 第一次读陌生仓库

### 2.1 最小可用 prompt

```text
请只读检查当前仓库：
1. 说明技术栈和启动入口；
2. 列出主要目录及职责；
3. 找出认证、数据访问、前端路由和测试入口；
4. 读取 package.json/构建脚本，给出正确的安装、开发、测试、构建命令；
5. 输出你不确定的地方。
不要修改文件，不要安装依赖，不要启动长期服务。
```

### 2.2 大仓库的分层探索

先让主会话看目录和入口，再把局部问题交给 Explore subagent：

```text
先找出所有处理“订单取消”的文件、接口、数据库模型和测试。只读，返回文件路径、调用链和关键风险，不要修改文件。
```

如果研究会产生大量日志，用 subagent 或 `/subtask` 隔离上下文；如果要跨很多文件做重复审计，可使用 `/batch`，让它先拆分并等待计划批准。

### 2.3 用 Code Intelligence 而不是盲目全文搜索

当前 Claude Code 可以通过语言服务器提供符号级跳转、引用和实时诊断。类型语言的大仓库优先安装对应 code intelligence plugin；纯文本搜索仍然适合配置、模板、日志和跨语言目录。不要为了“看起来高级”给所有项目安装一堆插件，先确认它能减少读取量和误报。

---

## 3. 修 bug：先复现，再修改

### 3.1 稳定模板

```text
请修复这个 bug。

现象：<完整错误或错误截图的文字转录>
复现：<命令、输入、预期、实际>
范围：<允许改动的目录>
约束：保持公共接口和现有数据格式不变。
步骤：
1. 先读取相关实现和测试，确认根因；
2. 给出最小修复计划，不要立即修改；
3. 我批准后实现；
4. 增加能失败于旧行为的回归测试；
5. 运行最小测试，再运行受影响模块的完整测试；
6. 展示 diff、测试输出和未验证风险。
```

### 3.2 已有日志时不要只贴最后一行

把命令、退出码、堆栈、环境（Node/Python/数据库版本）、第一次出现时间和最近一次改动一起提供。让 Claude 区分：

- 真正根因与连锁错误。
- 代码问题与环境/依赖问题。
- 必现与偶发。
- 可以自动修复与需要人工确认的外部状态。

### 3.3 让它验证修复而不是“解释修复”

```text
不要只说明为什么修复看起来正确。请实际运行 `npm test -- --run auth`，再运行一次原始复现命令；如果环境不足，明确列出缺失条件和未执行的命令。
```

`/verify` bundled skill 会引导 Claude 构建、启动并观察应用；它和“只跑单元测试”不同，适合前端交互、路由、编译产物或服务启动问题。

---

## 4. 重构：用 plan、边界和可回退步骤

重构最容易失控，建议先进入计划模式：

```bash
claude --permission-mode plan
```

Prompt：

```text
请把 `src/services/legacyUserService.ts` 拆成数据访问、业务规则和序列化三个职责。
先只读分析：列出所有调用方、公共导出、测试、循环依赖和行为风险。
给出分 3 个可回退步骤的计划，每一步都包含受影响文件和验证命令。
保持导出的函数签名和错误码不变，不要顺手升级依赖。
```

批准后按步骤推进，每一步都检查：

- 公共 API 和序列化格式是否保持。
- 旧测试是否继续覆盖真实行为。
- 新增抽象是否被多个调用方复用。
- 是否出现“为了降行数而拆文件”的无意义结构。

需要对很多近似文件执行同一迁移时，`/batch migrate ...` 会先研究、拆成 5～30 个独立单元、等待计划批准，然后在隔离 worktree 中并行执行；没有 Git 仓库或 WorktreeCreate hook 时要先解决隔离条件。

---

## 5. 补测试：要求覆盖行为和边界

```text
请为 `NotificationsService` 补测试：
- 先阅读实现、现有测试和项目测试约定；
- 列出未覆盖的分支和边界；
- 只新增有行为断言的测试，不写重复实现的测试；
- 覆盖成功、超时、空数据、重复调用、权限失败和下游异常；
- 先运行新增测试，再运行受影响测试集；
- 如果无法稳定构造某个边界，说明原因，不要伪造测试通过。
```

让 Claude 解释“为什么这条测试能在旧代码上失败”比单纯要求“加几个测试”更能避免样板。

---

## 6. 文档、README 和笔记

### 6.1 先确认读者和证据

```text
请把这份 README 改成面向第一次部署的开发者文档。
读者：熟悉 Node.js，但不了解本仓库。
必须包含：系统要求、安装、环境变量（只能列变量名和示例占位符）、开发、测试、构建、部署、排障。
所有命令先从 package.json 和脚本中核验，不要猜。
保留现有有效说明，删除已经不存在的命令，并在结尾列出你无法验证的步骤。
```

文章型内容要把“事实、经验、推测”分开；如果资料来自外部网站，记录 URL、访问日期和版本，不要用旧截图证明当前行为。

### 6.2 修改文档前先做链接和版本检查

要求 Claude 搜索官方 changelog、当前命令参考和项目实际脚本，再改文案。涉及 CLI、配置、SDK 或服务时，优先查询官方一手资料，第三方资料只用于补充部署经验。

---

## 7. PR、Diff 和安全审查

本地改动完成后按顺序执行：

```text
/diff
/code-review medium
/security-review
```

`/code-review` 默认侧重正确性。需要看细节意见或旧问题可加 `--include-nits`、`--include-pre-existing`，也能用 `--max-findings n` 限制条数。`--fix` 会应用修复，`--comment` 会向 PR 或 MR 发表评论。`ultra` 会发起深度云审查。只想在本地读意见时，先用上面的 `medium`，重用与简化问题另用 `/simplify`。

### 交付时分清审查、推送和持续跟进

| 任务 | 入口 | 会发生什么 |
| --- | --- | --- |
| 看当前改动 | `/diff`、`/code-review medium` | 先自行筛选发现，保留提交决定权 |
| 准备 PR 并跟进 | `/ship` | 满足条件时会提交、推送、开 PR，随后审查并持续推送修复 |
| 已有 PR，跳过首轮审查 | `/steward 123` | 直接跟进反馈和失败检查，也可能推送修复 |

[官方使用条件](https://code.claude.com/docs/en/ship-command)要求 Git 2.38+。GitHub 需要 Claude Code 2.1.333+，GitLab、Bitbucket、Azure DevOps 需要 2.1.348+。原生 Windows 持续跟进另需 Git for Windows 及 2.1.339+。公开仓库等场景有额外限制，例如 `/ship` 不会替你提交公开仓库的未提交改动。运行前先审查 `git status` 和已暂存差异，确认拥有推送授权。结束跟进用 `/ship stop` 或 `/steward stop`，已推送的提交仍在远端。

Prompt 例子：

```text
请只审查当前分支相对 origin/main 的差异。
重点：认证绕过、越权、注入、敏感数据泄露、并发竞态和回滚风险。
每条发现给出严重性、文件/行号、触发条件和修复建议，不要因为风格偏好制造低价值问题。
不要修改文件。
```

高风险动作（生产部署、迁移、强制推送、批量删除、把秘密发送到外部系统）应在人工批准点执行，即使当前处于 `auto` 或后台会话。

---

## 8. 并行、worktree、subagent、agent team 怎么选

| 场景 | 推荐方式 | 原因 |
| --- | --- | --- |
| 小型研究或单文件定位 | 主会话 | 上下文简单，沟通成本最低 |
| 研究会产生大量日志 | `/subtask` 或 Explore subagent | 只把摘要回传主会话 |
| 需要保留当前方向、尝试另一条方案 | `/branch` | 分支会话可随时 `/resume` |
| 同一个仓库的独立改动 | 分别用 `claude --worktree <name>` 启动 | 用 Git 工作树隔离写入，单独 `/fork` 仍可能操作同一批文件 |
| 多个角色互相沟通 | Agent Team | lead 与 teammate 可消息协作 |
| 大量重复单元、可暂停/恢复 | Workflow 或 `/batch` | 脚本协调并行、结果汇总 |
| 单个长命令 | `Ctrl+B` | 后台运行该命令。`/background` 移走的是整个会话 |

`/fork` 是复制会话到后台；`/subtask` 是结果回传主会话的 forked subagent。二者都不是 Git 分支本身。`claude --worktree feature-name` 才是创建隔离 Git worktree 的 CLI 入口。

Agent Team 默认关闭。启用后的默认显示为 in-process；tmux/iTerm2 分屏不支持 Windows Terminal、VS Code 集成终端。不要因为终端上出现多个窗口就以为它们已经共享任务状态，先检查 `/list-agents`、任务清单和消息。

---

## 9. 长会话和上下文管理

### `/compact`

适合目标不变、上下文太长的会话：

```text
/compact 保留当前修复目标、已确认的根因、已运行的测试和未解决风险
```

### `/context`

查看规则、Skill、MCP、工具输出和对话占用；如果某个扩展消耗异常，先停用或改为 subagent。

### `/goal`

目标可以让 Claude 跨多个 turn 继续工作：

```text
/goal 直到 auth 回归测试通过并且 git diff 只包含本次修复
```

长时间目标必须给停止条件、预算和安全边界；不要用 `/goal` 代替人工批准生产动作。

### `/resume`、`/clear`、`/rewind`

- `/resume`：恢复一个仍有上下文的会话。
- `/clear`：开启空上下文的新会话，可给旧会话命名。
- `/rewind`：回到对话或代码检查点，适合撤回本轮误改。
- `/branch`：从当前消息分出另一条对话方向。

---

## 10. 计划、权限和验证的最小组合

| 任务风险 | 模式 | 验证 |
| --- | --- | --- |
| 只读分析 | `plan` 或 `default` | 文件路径、调用链、无 diff |
| 小功能 | `default` / `acceptEdits` | 单测 + diff |
| 跨模块重构 | `plan` → 手动批准 | 分步测试 + 构建 |
| 批量迁移 | `/batch` | 每个 worktree 测试 + 汇总审查 |
| 线上修复 | `plan` + 人工执行部署 | 回归、监控、回滚方案 |
| 无人值守 CI | `-p` 配合 `--permission-prompts none`，有审批服务时才接入 `--permission-prompt-tool` | 结构化输出、退出码、预算 |

下面的 Bash 示例需要 `jq` 和已更新的 `origin/main`。它把当前分支已提交的差异传入，适合小型变更。先确认 diff 可以发给所选模型。`--tools ""` 关闭内置工具，MCP、插件和已配置的 Hook 仍需单独管理。

```bash
set -euo pipefail
diff_text=$(git diff --no-ext-diff origin/main...HEAD)
if [[ -z "$diff_text" ]]; then
  echo '当前分支没有待审查的已提交差异'
  exit 0
fi

report=$(printf '%s\n' "$diff_text" | claude -p \
  --tools "" --permission-prompts none --output-format json \
  "只审查输入的 diff。逐条指出行为变化、证据和遗漏的测试。")
jq -e '.is_error == false and (.result | type == "string")' <<<"$report" >/dev/null
jq -r '.earlier_results[]?, .result' <<<"$report"
```

这里的 JSON 是 CLI 外层结果。最后一条命令按顺序读出早期和末轮文字，不能根据最后一段文字直接判定 CI 成功。

需要严格 JSON 时使用 `--json-schema`；需要跟踪 subagent 和 hook 事件时使用 `--output-format stream-json --verbose` 与对应的 `--include-hook-events`、`--forward-subagent-text`。

---

## 11. 任务模板收藏

### 模板一：研究但不修改

```text
只读研究 <目标>。请先列出搜索范围、已读取文件、证据和不确定性。
禁止写文件、安装依赖、提交、推送和调用外部副作用工具。
最后给出最小建议和下一步验证命令。
```

### 模板二：计划后实施

```text
目标：<结果>
范围：<目录/文件>
约束：<兼容性、编码、安全、性能>
先进入 plan，列出步骤、风险、回滚点和验证命令。
等待我批准后再修改；实施后展示 diff 和实际验证结果。
```

### 模板三：严格限制改动

```text
只允许修改：<文件列表>。
不要重命名、移动、格式化无关文件，不要升级依赖，不要修改生成物。
如果必须扩大范围，先停止并说明原因。
```

### 模板四：修复并证明

```text
先复现旧行为，保存失败证据；实现最小修复；补一个会在旧实现失败的回归测试；
运行最小测试、完整受影响测试和构建；最后列出仍未覆盖的环境差异。
```

### 模板五：文档更新

```text
请搜索官方文档、当前版本发布说明和至少一个可靠的第三方实现资料。
逐条标记旧内容、当前事实、版本门槛和来源 URL；然后更新正文。
不要把未核实的推测写成稳定 API。
```

### 模板六：要求承认不确定性

```text
每个结论都标记为“已从代码/命令验证”“来自官方文档”或“推测”。
无法执行的命令不要声称已执行；如果资料之间冲突，保留冲突并说明采用哪一份及原因。
```

---

## 12. 常见误区

1. **一句话要求大改**：没有范围和验证，返工概率最高。
2. **把 plan 当成只读沙盒**：计划模式仍会读取和分析，批准后可能继续执行。
3. **把 `auto` 当成安全开关**：它会减少提示，但高风险动作和组织策略仍可能拒绝。
4. **把 `/fork` 当成 Git 分支**：需要代码隔离时显式使用 worktree。
5. **并行修改同一文件**：先划清文件边界，否则合并成本抵消并行收益。
6. **只生成测试不运行**：测试文件存在不代表行为被验证。
7. **长篇规则重复写三遍**：重复会消耗上下文并制造冲突。
8. **把第三方网关当官方模型行为**：模型 alias、上下文、计费和 fallback 取决于 Provider 与 gateway 实现。
9. **只信成功退出码**：检查 hook、MCP、插件加载错误和结构化输出中的 `is_error`。
10. **没有停止条件的 `/goal` 或后台任务**：要给预算、时间和明确完成条件。

---

## 13. 参考资料

- [常用工作流](https://code.claude.com/docs/en/common-workflows)、[最佳实践](https://code.claude.com/docs/en/best-practices)、[非交互模式](https://code.claude.com/docs/en/headless)
- [命令行参数](https://code.claude.com/docs/en/cli-reference)、[交互快捷键](https://code.claude.com/docs/en/interactive-mode)、[会话定时任务](https://code.claude.com/docs/en/scheduled-tasks)
- [云端定时任务](https://code.claude.com/docs/en/routines)、[后台会话](https://code.claude.com/docs/en/agent-view)、[检查点](https://code.claude.com/docs/en/checkpointing)
- [本地审查](https://code.claude.com/docs/en/code-review-local)、[PR 跟进](https://code.claude.com/docs/en/ship-command)、[并行工作流](https://code.claude.com/docs/en/workflows)
- [子代理](https://code.claude.com/docs/en/sub-agents)、[代理团队](https://code.claude.com/docs/en/agent-teams)
- [官方更新日志](https://code.claude.com/docs/en/changelog)、[GitHub Releases](https://github.com/anthropics/claude-code/releases)、[npm 版本与渠道](https://registry.npmjs.org/@anthropic-ai/claude-code)
