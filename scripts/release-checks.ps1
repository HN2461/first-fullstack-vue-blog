# 此文件由 deploy-release.ps1 加载。所有本地验证共用一个入口，避免预检和部署分别维护两套规则。
function Invoke-ReleaseTests {
  param([string]$Project, [string[]]$TestFiles)

  Push-Location (Join-Path $PSScriptRoot "../$Project")
  try {
    if (-not $TestFiles.Count) {
      npm run test
    } else {
      $directory = if ($Project -eq 'frontend') { 'src' } else { 'tests' }
      # 仅选一个文件时也保持数组，否则 @filters 会按字符拆开路径，意外匹配整套测试。
      [string[]]$filters = foreach ($file in $TestFiles) {
        $relative = $file.Replace('\', '/') -replace '^\./', ''
        if ($relative -cnotmatch "^$directory/([\w.-]+/)*[\w.-]+\.test\.js$" -or
            $relative -match '/\.{1,2}/' -or -not (Test-Path -LiteralPath $relative -PathType Leaf)) {
          throw "无效的 $Project 定向测试文件：$file"
        }
        $relative
      }
      # 保留 npm 的 pretest/posttest（如后端字体清单核验）。前端默认允许空匹配，定向运行时必须关闭。
      if ($Project -eq 'frontend') {
        $scripts = (Get-Content package.json -Raw -Encoding utf8 | ConvertFrom-Json).scripts
        if ($scripts.pretest) {
          npm run pretest
          if ($LASTEXITCODE -ne 0) { throw '前端测试准备失败。' }
        }
        node node_modules/vitest/vitest.mjs run @filters
        if ($LASTEXITCODE -eq 0 -and $scripts.posttest) { npm run posttest }
      } else {
        npm run test -- @filters
      }
    }
    if ($LASTEXITCODE -ne 0) { throw "$Project 测试失败，停止发布。" }
  } finally {
    Pop-Location
  }
}

function Get-ReleaseTree {
  param([string]$Target, [switch]$RequireCommit)

  $PSNativeCommandUseErrorActionPreference = $false
  $project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
  # 预检可在提交前进行。git write-tree 在提交前后相同，包含新增、删除、改名和文件模式。
  $tree = git -C $project write-tree
  if ($LASTEXITCODE -ne 0 -or -not $tree) { throw '无法读取暂存区文件树。' }
  if ($RequireCommit) {
    $head = git -C $project rev-parse --verify 'HEAD^{tree}'
    if ($LASTEXITCODE -ne 0 -or $tree -ne $head) { throw '暂存区尚未提交，禁止复用发布包。' }
  }

  $paths = @('scripts')
  $inputs = @('scripts/deploy-release.ps1', 'scripts/deploy_remote.py', 'scripts/package-release.ps1', 'scripts/release-checks.ps1', 'scripts/check-encoding.ps1', 'scripts/recovery/release_retention.py')
  if ($Target -in 'frontend', 'full') {
    $inputs += 'scripts/recovery/frontend_assets.py'
    $paths += 'frontend'
    $inputs += @('frontend/src', 'frontend/public', 'frontend/scripts', 'frontend/index.html', 'frontend/package*.json', 'frontend/vite.config.js')
  }
  if ($Target -in 'backend', 'full') {
    $paths += 'backend'
    $inputs += @('backend/src', 'backend/tests', ':(exclude)backend/tests/.tmp', 'backend/package*.json',
      'backend/ecosystem.config.cjs', 'backend/README.md', 'backend/.env.example', 'backend/vitest.config.js')
  }
  git -C $project diff --quiet -- @paths
  if ($LASTEXITCODE -ne 0) { throw '发布范围内存在未暂存改动，请先核对差异。' }
  $untracked = @(git -C $project -c core.quotePath=false ls-files --others --exclude-standard -- @paths)
  if ($LASTEXITCODE -ne 0 -or $untracked.Count) { throw "发布范围内有未跟踪改动或无法核对工作区：$($untracked | Select-Object -First 3)" }
  # 直接打包的目录还要检查被 .gitignore 隐藏的文件，避免夹带本机源码和测试临时数据。
  $extra = @(git -C $project -c core.quotePath=false ls-files --others -- @inputs)
  if ($LASTEXITCODE -ne 0 -or $extra.Count) { throw "存在未纳入暂存区的发布文件或无法读取文件列表：$($extra | Select-Object -First 3)" }
  return $tree
}

function Get-ReleaseHashes {
  param([string]$Target)

  $hashes = [ordered]@{}
  foreach ($name in @('frontend-dist', 'backend-release')) {
    if ($Target -eq 'full' -or $name.StartsWith($Target)) {
      $path = Join-Path $PSScriptRoot "../release/$name.zip"
      $hashes[$name] = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
    }
  }
  return $hashes
}

function Get-ReleaseEnvironment([string]$Target) {
  # 环境文件通常被 Git 忽略，只保存构建输入的摘要，不能把配置明文放入发布清单。
  $inputs = @('node=' + (node --version))
  if ($LASTEXITCODE -ne 0) { throw '无法核对 Node.js 版本。' }
  foreach ($side in 'frontend', 'backend') {
    if ($Target -notin @('full', $side)) { continue }
    $folder = Join-Path $PSScriptRoot "../$side"
    $paths = @('node_modules/.package-lock.json')
    if ($side -eq 'frontend') {
      $paths += @('.env', '.env.local', '.env.production', '.env.production.local')
      $inputs += Get-ChildItem Env: | Where-Object Name -Match '^(VITE_|NODE_ENV$)' |
        Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" }
    }
    foreach ($name in $paths) {
      $path = Join-Path $folder $name
      if ([IO.File]::Exists($path)) { $inputs += "$side/$name=" + (Get-FileHash -LiteralPath $path).Hash }
    }
  }
  $bytes = [Text.Encoding]::UTF8.GetBytes(($inputs | ConvertTo-Json -Compress))
  return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
}

function Assert-PreparedRelease {
  param([string]$Target, [string]$Manifest, [string]$AfterThreePushFailures)

  $PSNativeCommandUseErrorActionPreference = $false
  $record = Get-Content -LiteralPath $Manifest -Encoding utf8 -Raw | ConvertFrom-Json -AsHashtable
  if ($record.version -ne 2 -or $record.target -ne $Target -or
      $record.tree -ne (Get-ReleaseTree -Target $Target -RequireCommit)) {
    throw '目标或代码与本次预检不一致，请重新预检。'
  }
  if ($record.environment -ne (Get-ReleaseEnvironment $Target)) { throw '构建环境有变化，请重新预检。' }
  $hashes = Get-ReleaseHashes -Target $Target
  foreach ($name in $hashes.Keys) {
    $side = $name.Split('-')[0]
    if (-not $record.tests[$side]) { throw "预检清单缺少 $side 测试范围。" }
    if ($hashes[$name] -ne $record.hashes[$name]) { throw "$name.zip 与预检内容不一致，禁止上传。" }
  }
  # 只有推送状态可以待确认。预检、当前提交和发布包仍须完全一致。
  $project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
  $branch = git -C $project branch --show-current
  if ($LASTEXITCODE -ne 0 -or -not $branch) { throw '无法确认推送分支。' }
  $commit = git -C $project rev-parse --verify HEAD
  if ($LASTEXITCODE -ne 0) { throw '无法确认本地提交。' }
  $pushed = git -C $project rev-parse --verify --quiet "refs/remotes/origin/$branch"
  if ($AfterThreePushFailures) {
    if ($commit -cne $AfterThreePushFailures) { throw '当前版本与推送失败的提交不一致，停止部署。' }
    if ($LASTEXITCODE -ne 0 -or -not $pushed) { throw "无法核对 origin/$branch 的跟踪记录，停止部署。" }
    git -C $project merge-base --is-ancestor $pushed $commit
    if ($LASTEXITCODE -ne 0) { throw "origin/$branch 已领先或分叉，停止部署。" }
    Write-Warning "已停止推送，按本地提交 $commit 发布。请单独核对 origin/$branch 的同步状态。"
  } elseif ($LASTEXITCODE -ne 0 -or $commit -ne $pushed) {
    throw "未确认 origin/$branch 已同步当前提交，停止部署。"
  }
  Write-Host "已确认 $Target 发布包与当前提交一致，预检测试范围：$($record.tests | ConvertTo-Json -Compress)"
  return @{ commit = $commit; hashes = $hashes }
}
