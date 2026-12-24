param(
  [ValidateSet('full', 'backend', 'frontend')]
  [string]$Target = 'full',
  [string[]]$BackendTestFiles = @(),
  [switch]$SkipChecks,
  [switch]$SkipPackage,
  [switch]$RunDatabaseTasks,
  [switch]$RunMediaCategoryHierarchyMigration,
  [switch]$RunArticleRevisionIndex,
  [switch]$RunFeedbackMigration,
  [switch]$ResetBookmarkData,
  [switch]$ClearQuestionBankHistory,
  [string[]]$FrontendTestFiles = @(),
  [switch]$PrepareOnly,
  [switch]$UsePrepared,
  # 同一提交已因网络问题推送失败三次时，使用完整提交号恢复已授权的普通发布。
  [ValidatePattern('^[0-9a-f]{40}$')][string]$AfterThreePushFailures
)

$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$Target = $Target.ToLowerInvariant()
$includeFrontend = $Target -in @('full', 'frontend')
$includeBackend = $Target -in @('full', 'backend')
$manifest = Join-Path $root 'release/prepared.json'
. (Join-Path $PSScriptRoot 'release-checks.ps1')

$databaseActions = $RunDatabaseTasks -or $RunMediaCategoryHierarchyMigration -or $RunArticleRevisionIndex -or $RunFeedbackMigration -or $ResetBookmarkData -or $ClearQuestionBankHistory
if ($AfterThreePushFailures -and -not $UsePrepared) {
  throw '三次推送失败后只允许通过 -UsePrepared 复用已验证的发布包。'
}
if ($databaseActions -and -not $includeBackend) {
  throw '数据库任务、分类层级迁移、书签重置和题库历史清理必须和 backend 或 full 发布目标一起使用。'
}
if ($FrontendTestFiles.Count -gt 0 -and -not $includeFrontend) {
  throw '-FrontendTestFiles 只能与 frontend 或 full 发布目标一起使用。'
}
if (($PrepareOnly -or $UsePrepared) -and ($SkipChecks -or $SkipPackage -or $databaseActions -or ($PrepareOnly -and $UsePrepared))) {
  throw '本地预检和复用必须分开执行，不可搭配跳过检查、跳过打包或数据库操作。'
}
if (($UsePrepared -or $SkipChecks) -and ($FrontendTestFiles.Count -or $BackendTestFiles.Count)) {
  throw '请在实际执行检查时指定测试文件。'
}
if ($BackendTestFiles.Count -gt 0 -and -not $includeBackend) {
  throw '-BackendTestFiles 只能与 backend 或 full 发布目标一起使用。'
}

if ($SkipChecks -or $SkipPackage) {
  if (-not ($SkipChecks -and $SkipPackage) -or $databaseActions) {
    throw '旧参数须成对指定且仅用于复用普通预检包，请优先使用 -UsePrepared。'
  }
  $UsePrepared = $true
}

function Invoke-Step {
  param(
    [Parameter(Mandatory = $true)][string]$Title,
    [Parameter(Mandatory = $true)][scriptblock]$Action
  )

  Write-Host ''
  Write-Host "== $Title =="
  $watch = [Diagnostics.Stopwatch]::StartNew()
  try {
    & $Action
  } finally {
    Write-Host ('{0}用时 {1:N2} 秒' -f $Title, $watch.Elapsed.TotalSeconds)
  }
}

function Invoke-ReleaseWorkflow {
  if ($PrepareOnly) {
    # 失败的预检不能沿用同一目录上次的成功标记。
    if ([IO.File]::Exists($manifest)) { [IO.File]::Delete($manifest) }
    $tree = Get-ReleaseTree -Target $Target
    $environment = Get-ReleaseEnvironment $Target
  } elseif ($UsePrepared) {
    $verified = Assert-PreparedRelease -Target $Target -Manifest $manifest -AfterThreePushFailures $AfterThreePushFailures
  }

  if (-not $UsePrepared) {
    Invoke-Step -Title '编码检查' -Action {
      & (Join-Path $root 'scripts\check-encoding.ps1')
    }
    if ($includeFrontend) {
      Invoke-Step -Title '前端测试' -Action {
        Invoke-ReleaseTests -Project frontend -TestFiles $FrontendTestFiles
      }
      Invoke-Step -Title '前端构建' -Action {
        Push-Location (Join-Path $root 'frontend')
        try {
          npm run build
          if ($LASTEXITCODE -ne 0) { throw '前端构建失败，停止发布。' }
        } finally {
          Pop-Location
        }
      }
    } else {
      Write-Host '跳过前端构建：当前发布目标为 backend。'
    }

    if ($includeBackend) {
      Invoke-Step -Title '后端测试' -Action {
        Invoke-ReleaseTests -Project backend -TestFiles $BackendTestFiles
      }
    } else {
      Write-Host '跳过后端测试：当前发布目标为 frontend。'
    }
  }

  if (-not $UsePrepared) {
    Invoke-Step -Title '生成发布包' -Action {
      & (Join-Path $root 'scripts\package-release.ps1') -Target $Target
    }
  }

  if ($PrepareOnly) {
    if ($tree -ne (Get-ReleaseTree -Target $Target)) { throw '预检期间暂存区变化，请重新验证。' }
    if ($environment -ne (Get-ReleaseEnvironment $Target)) { throw '预检期间依赖或构建环境有变化。' }
    $tests = @{}
    if ($includeFrontend) { $tests.frontend = if ($FrontendTestFiles.Count) { $FrontendTestFiles } else { 'all' } }
    if ($includeBackend) { $tests.backend = if ($BackendTestFiles.Count) { $BackendTestFiles } else { 'all' } }
    @{
      version = 2
      environment = $environment
      target = $Target
      tree = $tree
      tests = $tests
      hashes = Get-ReleaseHashes -Target $Target
      preparedAt = [datetime]::UtcNow.ToString('o')
    } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $manifest -Encoding utf8NoBOM
    Write-Host "本地预检完成，未连接服务器。提交后，已要求推送并上线时使用 scripts/push-current.ps1 -DeployTarget $Target。"
    return
  }

  # 预检和 npm 子进程均无需访问本地部署凭据。
  $localConfig = Join-Path $PSScriptRoot 'deploy.local.ps1'
  if (Test-Path -LiteralPath $localConfig) {
    . $localConfig
  }
  if (-not $env:DEPLOY_HOST -or -not $env:DEPLOY_USER -or -not $env:DEPLOY_PASSWORD) {
    throw '缺少部署凭据。请在 scripts/deploy.local.ps1 中设置 DEPLOY_HOST、DEPLOY_USER、DEPLOY_PASSWORD。'
  }

  $env:DEPLOY_PROJECT_ROOT = $root.Path
  $env:DEPLOY_TARGET = $Target
  $env:DEPLOY_RELEASE_ID = Get-Date -Format 'yyyyMMdd-HHmmss'
  $env:DEPLOY_RESET_BOOKMARK_DATA = $(if ($ResetBookmarkData) { '1' } else { '0' })
  $env:DEPLOY_CLEAR_QUESTION_BANK_HISTORY = $(if ($ClearQuestionBankHistory) { '1' } else { '0' })
  $env:DEPLOY_RUN_DATABASE_TASKS = $(if ($RunDatabaseTasks) { '1' } else { '0' })
  $env:DEPLOY_RUN_MEDIA_CATEGORY_HIERARCHY_MIGRATION = $(if ($RunMediaCategoryHierarchyMigration) { '1' } else { '0' })
  $env:DEPLOY_RUN_ARTICLE_REVISION_INDEX = $(if ($RunArticleRevisionIndex) { '1' } else { '0' })
  $env:DEPLOY_RUN_FEEDBACK_MIGRATION = $(if ($RunFeedbackMigration) { '1' } else { '0' })

  # 直接发布未证明 Git 提交与产物完全一致，不把猜测的 HEAD 写成线上版本。
  $env:DEPLOY_VERIFIED_COMMIT = if ($UsePrepared) { $verified.commit } else { '' }
  $hashes = if ($UsePrepared) { $verified.hashes } else { Get-ReleaseHashes $Target }
  $env:DEPLOY_HASHES = ConvertTo-Json -InputObject $hashes -Compress
  $env:PYTHONIOENCODING = 'utf-8'
  Invoke-Step -Title '上传、切换、验收与备份轮转' -Action {
    python -B (Join-Path $PSScriptRoot 'deploy_remote.py')
    if ($LASTEXITCODE -ne 0) { throw "部署流程中断，先核对最近成功阶段和线上版本。退出码 $LASTEXITCODE" }
  }
}

# 同一工作区共享 dist、发布包和清单，预检或复用时不能让另一个发布任务替换产物。
$directory = [IO.Directory]::CreateDirectory((Join-Path $root 'release'))
$lock = [IO.File]::Open((Join-Path $directory.FullName '.workflow.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
try {
  Invoke-ReleaseWorkflow
} finally {
  $lock.Dispose()
}
