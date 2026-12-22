#requires -Version 7.0
<#
.SYNOPSIS
  只向 origin 同名分支普通推送一次已确认的提交，暂时性网络故障最多重试两次。
.PARAMETER PreviousFailures
  本任务此前已失败的推送次数。跨命令继续时必须扣除，累计三次即停止。
.PARAMETER TimeoutSeconds
  单次推送上限。大提交可在首次推送前调大。
.OUTPUTS
  打印分支、提交、每次耗时与结果。失败抛错，不创建提交、不改远程配置、不部署。
#>
param(
  [ValidateRange(0, 3)][int]$PreviousFailures = 0,
  [ValidateRange(1, 600)][int]$TimeoutSeconds = 15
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

function Invoke-BoundedPush {
  # 限制整个 Git 子进程树，把 DNS、握手和交互等待也计入本次预算。
  $start = [Diagnostics.ProcessStartInfo]::new('git')
  $start.WorkingDirectory = $root
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  $start.Environment['GIT_TERMINAL_PROMPT'] = '0'
  $start.Environment['LC_ALL'] = 'C'
  foreach ($argument in @(
    '-c', 'credential.interactive=false', '-c', 'push.followTags=false',
    '-c', 'remote.origin.mirror=false', 'push', '--porcelain', '--recurse-submodules=no',
    'origin', "${commit}:$ref"
  )) {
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
    if ($process.ExitCode -eq 0) { return @{ Success = $true; Reason = '已同步' } }

    # 输出可能含远端地址或凭据。仅报告故障类型，未知错误也不盲目重试。
    if (-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr), 1000)) {
      return @{ Success = $false; Retry = $false; Reason = '无法及时读取 Git 输出，请核对远端状态' }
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
  $result = Invoke-BoundedPush
  Write-Host ('第 {0}/3 次，{1:N2} 秒，{2}' -f $attempt, $watch.Elapsed.TotalSeconds, $result.Reason)
  if ($result.Success) { return }
  if (-not $result.Retry -or $attempt -eq 3) {
    throw "本任务推送失败 $attempt 次，停止推送。保留本地 $branch $commit。请核对 origin/$branch 状态，勿自动部署。"
  }
  Start-Sleep -Seconds $attempt
}
