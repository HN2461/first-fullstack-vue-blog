<#
.SYNOPSIS
  只读比较已审阅的代码范围，列出建议发布目标和需复核的数据库相关路径。
.PARAMETER Base
  已确认的基线提交。默认 HEAD 仅用于本次暂存区检查，不代表线上版本。
.PARAMETER To
  指定目标提交时比较两个提交，否则比较基线与暂存区。未暂存文件不参与判断。
.OUTPUTS
  返回范围、目标和复核清单。读取 Git 失败即停止，脚本不提交、不推送、不部署。
#>
param([string]$Base = 'HEAD', [string]$To)

$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
function Resolve-PlanCommit([string]$Revision) {
  $id = git -C $project rev-parse --verify --end-of-options "$Revision^{commit}"
  if ($LASTEXITCODE -ne 0) { throw "无法确定比较版本：$Revision" }
  return $id
}

$from = Resolve-PlanCommit $Base
$range = if ($To) { @($from, (Resolve-PlanCommit $To)) } else { @('--cached', $from) }
# 改名按删除和新增两条路径判断，避免跨端移动时漏掉原端的删除。
$paths = @(git -C $project -c core.quotePath=false diff --name-only --no-renames @range --)
if ($LASTEXITCODE -ne 0) { throw '无法比较发布范围。' }

$timeline = '^backend/src/data/projectTimeline/\d{4}-\d{2}/\d{4}-\d{2}-\d{2}\.json$'
$front = @($paths -cmatch '^frontend/' -cnotmatch '^frontend/(README\.md|\.env\.example|src/.*\.test\.js)$')
$back = @($paths -cmatch '^backend/(src/|package(-lock)?\.json$|ecosystem\.config\.cjs$)' -cnotmatch $timeline)
$review = @($paths -cnotmatch '^(frontend/|backend/(src/|tests/|package(-lock)?\.json$|ecosystem\.config\.cjs$|vitest\.config\.js$|README\.md$|\.env\.example$)|docs/|README\.md$|AGENTS\.md$)')
$target = if ($front.Count -and $back.Count) { 'full' }
          elseif ($front.Count) { 'frontend' }
          elseif ($back.Count) { 'backend' }
          else { 'none' }

[pscustomobject]@{
  Range = "$Base -> $(if ($To) { $To } else { '暂存区' })"
  Target = $target
  Frontend = $front.Count
  Backend = $back.Count
  Timeline = @($paths -cmatch $timeline).Count
  DatabaseReview = ($back -cmatch '^backend/src/(modules/.+/(models|services|validators|constants)/|scripts/|constants/)' -join "`n")
  ManualReview = ($review -join "`n")
}
