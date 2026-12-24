#requires -Version 7.0
<#
.SYNOPSIS
  向 origin 同名分支普通推送固定提交，暂时性网络故障最多重试两次。默认只推送。
.PARAMETER DeployTarget
  仅在明确要求推送并上线时指定预检目标。成功推送或累计三次网络失败后复用预检包发布。
.PARAMETER PreviousFailures
  本任务此前已失败的推送次数。跨命令继续时必须扣除，累计三次即停止。
.PARAMETER TimeoutSeconds
  单次推送上限。大提交可在首次推送前调大。
.OUTPUTS
  打印分支、提交、每次耗时与结果。只推送时失败抛错。发布模式下单独报告远端同步状态。
  认证失败、分支冲突、未知错误和发布失败均抛错，不创建提交或修改远程配置。
#>
param(
  [ValidateRange(0, 3)][int]$PreviousFailures = 0,
  [ValidateRange(1, 600)][int]$TimeoutSeconds = 15,
  [ValidateSet('full', 'backend', 'frontend')][string]$DeployTarget
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ($PreviousFailures -ge 3) { throw '本任务已累计推送失败 3 次，禁止继续推送。' }

$ref = git -C $root symbolic-ref --quiet HEAD
if ($LASTEXITCODE -ne 0 -or $ref -cnotlike 'refs/heads/*') { throw '请先确认当前本地分支，不能从分离的 HEAD 推送。' }
$commit = git -C $root rev-parse --verify HEAD
if ($LASTEXITCODE -ne 0) { throw '无法确定要推送的提交。' }
$urls = @(git -C $root remote get-url --push --all origin)
if ($LASTEXITCODE -ne 0 -or $urls.Count -ne 1) { throw '需要唯一的 origin 推送地址。' }
$fetchUrl = git -C $root remote get-url origin
if ($LASTEXITCODE -ne 0 -or $fetchUrl -cne $urls[0]) { throw 'origin 读取与推送地址不一致，无法通过同一分支核对推送结果。' }
$branch = $ref.Substring('refs/heads/'.Length)
$upstream = git -C $root for-each-ref '--format=%(upstream)' $ref
if ($LASTEXITCODE -ne 0 -or ($upstream -and $upstream -cne "refs/remotes/origin/$branch")) {
  throw '当前分支的上游与 origin 同名分支不一致，请先核对推送目标。'
}

function Invoke-BoundedGit {
  param([switch]$ReadOnly)

  # 限制整个 Git 子进程树，把 DNS、握手和交互等待也计入本次预算。
  $start = [Diagnostics.ProcessStartInfo]::new('git')
  $start.WorkingDirectory = $root
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  $start.Environment['GIT_TERMINAL_PROMPT'] = '0'
  $start.Environment['LC_ALL'] = 'C'
  $arguments = if ($ReadOnly) {
    @('ls-remote', '--refs', 'origin', $ref)
  } else {
    @('-c', 'push.followTags=false', '-c', 'remote.origin.mirror=false',
      'push', '--porcelain', '--recurse-submodules=no', 'origin', "${commit}:$ref")
  }
  foreach ($argument in @('-c', 'credential.interactive=false') + $arguments) {
    $start.ArgumentList.Add($argument)
  }
  $process = [Diagnostics.Process]::Start($start)
  try {
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
      $process.Kill($true)
      if (-not $process.WaitForExit(2000)) { throw '无法确认上次推送进程已退出，停止重试。' }
      return @{ Success = $false; Retry = $true; Reason = "超过 $TimeoutSeconds 秒，远端结果待确认" }
    }
    if ($process.ExitCode -eq 0 -and -not $ReadOnly) { return @{ Success = $true; Reason = '已同步' } }

    # 输出可能含远端地址或凭据。仅报告故障类型，未知错误也不盲目重试。
    if (-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr), 1000)) {
      return @{ Success = $false; Retry = $false; Reason = '无法及时读取 Git 输出，请核对远端状态' }
    }
    if ($process.ExitCode -eq 0) {
      $fields = $stdout.Result.Trim() -split "`t"
      if ($fields.Count -ne 2 -or $fields[1] -cne $ref -or $fields[0] -cnotmatch '^[0-9a-f]{40}$') {
        throw "无法识别 origin/$branch 分支，停止部署。"
      }
      return @{ Success = $true; Commit = $fields[0] }
    }
    $message = $stdout.Result + "`n" + $stderr.Result
    $retry = $false
    $reason = switch -Regex ($message) {
      'non-fast-forward|fetch first' { '远端分支有新提交，请核对分支差异'; break }
      'authentication|permission denied|could not read (username|password)|access denied|HTTP 40[13]|error: 40[13]|repository not found' { '身份验证、仓库地址或权限错误'; break }
      'rejected|hook declined|protected branch|certificate|host key verification' { '远端拒绝、分支保护或证书校验失败'; break }
      'could not resolve (host|proxy)|failed to connect|connection (reset|refused|timed out|closed)|timed out|timeout was reached|network is unreachable|remote end hung up|unexpected disconnect|empty reply|early EOF|(?:HTTP|error:) 50[0234]' {
        $retry = $true
        "网络或远端暂时不可用（$($Matches[0])）"
        break
      }
      default { "Git 退出码 $($process.ExitCode)，原因未识别"; break }
    }
    return @{ Success = $false; Retry = $retry; Reason = $reason }
  } finally {
    $process.Dispose()
  }
}

Write-Host "推送 $branch -> origin/$branch，固定提交 $commit"
for ($attempt = $PreviousFailures + 1; $attempt -le 3; $attempt++) {
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $result = Invoke-BoundedGit
  Write-Host ('第 {0}/3 次，{1:N2} 秒，{2}' -f $attempt, $watch.Elapsed.TotalSeconds, $result.Reason)
  if ($result.Success) { break }
  if (-not $result.Retry) {
    throw "本任务推送失败 $attempt 次，$($result.Reason)。停止推送和部署，保留本地 $branch $commit。"
  }
  if ($attempt -lt 3) { Start-Sleep -Seconds $attempt }
}

if (-not $DeployTarget) {
  if ($result.Success) { return }
  throw "本任务推送失败 3 次，停止推送。保留本地 $branch $commit。仅推送任务不部署。"
}

$options = @{ Target = $DeployTarget; UsePrepared = $true }
if (-not $result.Success) {
  # 超时可能发生在远端已接收提交之后。只读查询最多一次，不再调用 push，也不改写跟踪引用。
  Write-Warning '本任务推送失败 3 次，停止推送。只读核对远端分支，继续已授权的普通发布。'
  $remote = Invoke-BoundedGit -ReadOnly
  if ($remote.Success) {
    if ($remote.Commit -cne $commit) {
      git -C $root merge-base --is-ancestor $remote.Commit $commit
      if ($LASTEXITCODE -ne 0) { throw "origin/$branch 已领先、分叉或无法核对，停止部署。" }
    }
    Write-Host "只读核对 origin/$branch = $($remote.Commit)"
  } elseif ($remote.Retry) {
    Write-Warning "只读核对未完成，$($remote.Reason)。origin/$branch 待确认。"
  } else {
    throw "只读核对失败，$($remote.Reason)。停止部署。"
  }
  $options.AfterThreePushFailures = $commit
}
if ((git -C $root symbolic-ref --quiet HEAD) -cne $ref -or (git -C $root rev-parse --verify HEAD) -cne $commit) {
  throw '推送期间本地分支或提交变化，停止部署。'
}
& (Join-Path $PSScriptRoot 'deploy-release.ps1') @options
if (-not $result.Success) {
  if ($remote.Success -and $remote.Commit -ceq $commit) {
    Write-Host "部署已完成，只读核对确认 origin/$branch 已收到 $commit，无需补推。"
  } else {
    Write-Warning "部署已完成，origin/$branch 待同步或待确认。后续只需核对并补推 $commit，不重复部署。"
  }
}
