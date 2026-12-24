#requires -Version 7.0
# 只用临时仓库和本地裸仓库。既不读取部署配置，也不向本项目的远端写入。
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$source = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$lab = Join-Path $temp "blog-release-$([guid]::NewGuid().ToString('N'))"
$repo = Join-Path $lab 'work'
$origin = Join-Path $lab 'origin.git'

function Assert-Stopped([scriptblock]$Action, [string]$Expected) {
  try {
    & $Action
  } catch {
    if ($_.Exception.Message -like "*$Expected*") { return }
    throw
  }
  throw "未拦截异常情况：$Expected"
}

function Save-FixtureCommit {
  git -C $repo diff --cached --stat
  git -C $repo diff --cached --check
  git -C $repo -c user.name=ReleaseTest -c user.email=test@example.invalid -c commit.gpgSign=false commit -qm '验证本地发布流程'
}

function Set-TestHook([string]$Body) {
  [IO.File]::WriteAllText("$repo/.git/hooks/pre-push", "#!/bin/sh`n$Body`nexit 1`n")
}

try {
  git init -q --initial-branch=main $repo
  git init -q --bare $origin
  git -C $repo remote add origin "$origin"
  git -C $repo config core.hooksPath .git/hooks
  git -C $repo config core.autocrlf input
  foreach ($dir in 'scripts','backend/src','backend/tests/.tmp','frontend/dist/assets','release','.git/hooks') {
    [void][IO.Directory]::CreateDirectory("$repo/$dir")
  }
  foreach ($script in 'push-current','package-release','check-encoding','release-checks','deploy-release','get-release-plan') {
    Copy-Item -LiteralPath "$source/$script.ps1" -Destination "$repo/scripts/"
  }
  $push = "$repo/scripts/push-current.ps1"
  $deploy = "$repo/scripts/deploy-release.ps1"
  $manifest = "$repo/release/prepared.json"
  . "$repo/scripts/release-checks.ps1"
  Set-Content "$repo/.gitignore" "release/`ndist/`n.env`n.tmp/`nnode_modules/`nscripts/deploy.local.ps1"
  # 只有通过完整本地校验才会读到这个替身。到此停止，不向任何服务器发请求。
  Set-Content "$repo/scripts/deploy.local.ps1" 'throw "模拟发布入口 $Target $($verified.commit) 先上线提交=<$AfterThreePushFailures>"'
  foreach ($file in 'src/中文.js','package.json','package-lock.json','ecosystem.config.cjs','tests/example.test.js','.env.example') {
    Set-Content "$repo/backend/$file" '{}'
  }
  Set-Content "$repo/backend/package.json" '{"scripts":{"pretest":"node prepare.mjs","test":"node node_modules/vitest/vitest.mjs run"}}'
  Set-Content "$repo/backend/prepare.mjs" "import fs from 'node:fs'`nfs.writeFileSync('tests/.tmp/ran-pretest', 'ok')"
  Set-Content "$repo/backend/.env" 'test'
  Set-Content "$repo/backend/tests/.tmp/upload" 'test'
  Set-Content "$repo/frontend/dist/index.html" 'test'
  Set-Content "$repo/frontend/dist/assets/app.js" 'test'
  Set-Content "$repo/release/history.zip" 'test'
  git -C $repo add .gitignore scripts backend
  Save-FixtureCommit

  # 模拟断连、明确的权限错误、超时和跨命令的剩余次数。钩子不会在本项目安装。
  Set-TestHook 'echo fail >> .git/attempts; echo "Failed to connect" >&2'
  Assert-Stopped { & $push } '失败 3 次'
  if (@(Get-Content "$repo/.git/attempts").Count -ne 3) { throw '推送次数不符合上限' }
  Assert-Stopped { & $push -PreviousFailures 3 } '禁止继续推送'
  Set-TestHook 'echo "Authentication failed" >&2'
  Assert-Stopped { & $push } '失败 1 次'
  Set-TestHook 'sleep 6'
  Assert-Stopped { & $push -TimeoutSeconds 1 -PreviousFailures 2 } '失败 3 次'
  Remove-Item -LiteralPath "$repo/.git/hooks/pre-push"
  & $push
  if ((git -C $origin rev-parse refs/heads/main) -ne (git -C $repo rev-parse HEAD)) { throw '推送内容不一致' }

  $timeline = 'backend/src/data/projectTimeline/2026-12'
  [void][IO.Directory]::CreateDirectory("$repo/$timeline")
  Set-Content "$repo/$timeline/2026-12-22.json" '{}'
  git -C $repo add $timeline
  if ((& "$repo/scripts/get-release-plan.ps1").Target -ne 'none') { throw '台账不应触发部署' }
  Set-Content "$repo/frontend/index.html" 'test'
  git -C $repo add frontend/index.html
  if ((& "$repo/scripts/get-release-plan.ps1").Target -ne 'frontend') { throw '前端与台账误判' }
  git -C $repo rm --quiet backend/src/中文.js
  if ((& "$repo/scripts/get-release-plan.ps1").Target -ne 'full') { throw '未识别后端删除' }
  Set-Content "$repo/backend/src/main.js" '{}'
  git -C $repo add backend/src/main.js

  Assert-Stopped { & $deploy -PrepareOnly -SkipChecks } '不可搭配'
  Assert-Stopped { & $deploy -SkipPackage } '成对指定'
  $busy = [IO.File]::Open("$repo/release/.workflow.lock", 'OpenOrCreate', 'ReadWrite', 'None')
  try { Assert-Stopped { & $deploy -PrepareOnly -Target backend } '.workflow.lock' }
  finally { $busy.Dispose() }
  Assert-Stopped { & $deploy -Target backend -PrepareOnly -RunDatabaseTasks } '不可搭配'
  Assert-Stopped { & $deploy -Target frontend -PrepareOnly -FrontendTestFiles 'src/missing.test.js' } '无效的'
  if (Test-Path -LiteralPath $manifest) { throw '失败的预检留下成功标记' }
  # 用最小的参数接收脚本确认单文件过滤器不被拆成逐字符的多个参数。
  [void][IO.Directory]::CreateDirectory("$repo/backend/node_modules/vitest")
  Set-Content "$repo/backend/node_modules/vitest/vitest.mjs" "if (process.argv.slice(2).join('|') !== 'run|tests/example.test.js') process.exit(1)"
  Invoke-ReleaseTests -Project backend -TestFiles 'tests/example.test.js'
  if (-not (Test-Path "$repo/backend/tests/.tmp/ran-pretest")) { throw '漏跑 npm pretest' }
  [IO.File]::WriteAllBytes("$repo/中文.md", [byte[]](239,187,191,65))
  Assert-Stopped { & "$repo/scripts/check-encoding.ps1" } '编码检查失败'
  Remove-Item -LiteralPath "$repo/中文.md"
  Set-Content "$repo/backend/src/.env" 'test'
  Assert-Stopped { Get-ReleaseTree backend } '未纳入暂存区'
  Remove-Item -LiteralPath "$repo/backend/src/.env"

  & "$repo/scripts/package-release.ps1" -Target full
  $zip = [IO.Compression.ZipFile]::OpenRead("$repo/release/backend-release.zip")
  try {
    if (($zip.Entries.FullName -match '^\.env$|\.tmp/|node_modules/|uploads/') -or
        $zip.Entries.FullName -notcontains '.env.example' -or $zip.Entries.FullName -notcontains 'src/main.js') {
      throw '后端白名单内容不正确'
    }
  } finally { $zip.Dispose() }
  $hash = (Get-ReleaseHashes frontend)['frontend-dist']
  & "$repo/scripts/package-release.ps1" -Target backend
  if (-not (Test-Path "$repo/release/history.zip") -or $hash -ne (Get-ReleaseHashes frontend)['frontend-dist']) {
    throw '打包覆盖了历史包或另一端产物'
  }
  @{ version = 2; environment = Get-ReleaseEnvironment full; target = 'full'; tree = Get-ReleaseTree full; hashes = Get-ReleaseHashes full; tests = @{ frontend = 'all'; backend = 'all' } } |
    ConvertTo-Json | Set-Content $manifest
  Assert-Stopped { Assert-PreparedRelease full $manifest } '暂存区尚未提交'
  Save-FixtureCommit
  $pending = git -C $repo rev-parse HEAD
  $previous = git -C $repo rev-parse origin/main
  Assert-Stopped { Assert-PreparedRelease full $manifest } '未确认 origin'
  Assert-Stopped { & $deploy -Target full -AfterThreePushFailures $pending } '只允许通过 -UsePrepared'
  Assert-Stopped { & $deploy -Target full -UsePrepared -AfterThreePushFailures $previous } '推送失败的提交不一致'
  Assert-Stopped { & $deploy -Target full -UsePrepared -AfterThreePushFailures $pending -RunDatabaseTasks } '不可搭配'
  Assert-Stopped { & $deploy -Target backend -UsePrepared -AfterThreePushFailures $pending } '目标或代码'
  Assert-Stopped { & $push -PreviousFailures 3 -DeployTarget full } '禁止继续推送'
  Set-TestHook 'echo "Authentication failed" >&2'
  Assert-Stopped { & $push -PreviousFailures 2 -DeployTarget full } '身份验证'
  Set-TestHook 'echo "non-fast-forward" >&2'
  Assert-Stopped { & $push -DeployTarget full } '远端分支有新提交'
  Set-TestHook 'echo "unknown error" >&2'
  Assert-Stopped { & $push -DeployTarget full } '原因未识别'
  Set-TestHook 'echo fail >> .git/deploy-attempts; echo "Failed to connect" >&2'
  Assert-Stopped { & $push -DeployTarget full } "模拟发布入口 full $pending 先上线提交=<$pending>"
  if (@(Get-Content "$repo/.git/deploy-attempts").Count -ne 3 -or
      (git -C $origin rev-parse refs/heads/main) -ne $previous -or (git -C $repo rev-parse origin/main) -ne $previous) {
    throw '先上线时推送次数不正确或错误更新了远端记录'
  }
  Set-TestHook 'sleep 6'
  # 本地裸仓库只读查询也断连时，仍可根据已知跟踪引用验证发布。
  git -C $repo config remote.origin.uploadpack 'echo "Connection reset" >&2 && exit 1'
  try {
    Assert-Stopped { & $push -PreviousFailures 2 -TimeoutSeconds 1 -DeployTarget full } "模拟发布入口 full $pending 先上线提交=<$pending>"
  } finally { git -C $repo config --unset remote.origin.uploadpack }
  # 跨命令恢复只复用原提交，不重新推送。即使远端暂不可用也要检查本地已知分叉。
  Assert-Stopped { & $deploy -Target full -UsePrepared -AfterThreePushFailures $pending } "模拟发布入口 full $pending 先上线提交=<$pending>"
  $other = git -C $repo -c user.name=ReleaseTest -c user.email=test@example.invalid commit-tree 'HEAD^{tree}' -p $previous -m '模拟并行提交'
  git -C $repo update-ref refs/remotes/origin/main $other
  Assert-Stopped { Assert-PreparedRelease full $manifest $pending } '已领先或分叉'
  git -C $repo update-ref refs/remotes/origin/main $previous
  Remove-Item -LiteralPath "$repo/.git/hooks/pre-push"
  Assert-Stopped { & $push -DeployTarget full } "模拟发布入口 full $pending 先上线提交=<>"
  Assert-PreparedRelease full $manifest
  $env:VITE_RELEASE_TEST = 'changed'
  try {
    Assert-Stopped { Assert-PreparedRelease full $manifest } '构建环境有变化'
    Assert-Stopped { Assert-PreparedRelease full $manifest $pending } '构建环境有变化'
  }
  finally { $env:VITE_RELEASE_TEST = $null }
  Assert-Stopped { Assert-PreparedRelease backend $manifest } '目标或代码'
  Add-Content "$repo/backend/src/main.js" 'test'
  Assert-Stopped { Assert-PreparedRelease full $manifest } '未暂存改动'
  Assert-Stopped { Assert-PreparedRelease full $manifest $pending } '未暂存改动'
  git -C $repo add backend/src/main.js
  Save-FixtureCommit
  Assert-Stopped { Assert-PreparedRelease full $manifest } '目标或代码'
  $record = Get-Content $manifest -Raw | ConvertFrom-Json
  $record.tree = Get-ReleaseTree full
  $record | ConvertTo-Json | Set-Content $manifest
  Add-Content "$repo/release/backend-release.zip" 'test'
  Assert-Stopped { Assert-PreparedRelease full $manifest } '禁止上传'
  Assert-Stopped { Assert-PreparedRelease full $manifest (git -C $repo rev-parse HEAD) } '禁止上传'
  Write-Host '本地发布流程测试通过。'
} finally {
  if ((Test-Path -LiteralPath $lab) -and (Resolve-Path -LiteralPath $lab).Path -eq $lab -and
      [IO.Path]::GetRelativePath($temp, $lab) -match '^blog-release-[a-f0-9]{32}$') {
    Remove-Item -LiteralPath $lab -Recurse -Force
  }
}
