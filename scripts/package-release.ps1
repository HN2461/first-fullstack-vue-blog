param(
  [ValidateSet('full', 'backend', 'frontend')]
  [string]$Target = 'full'
)

$ErrorActionPreference = 'Stop'
$Target = $Target.ToLowerInvariant()

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$frontendDir = Join-Path $root 'frontend'
$backendDir = Join-Path $root 'backend'
$releaseDir = Join-Path $root 'release'
$frontendZip = Join-Path $releaseDir 'frontend-dist.zip'
$backendZip = Join-Path $releaseDir 'backend-release.zip'
$includeFrontend = $Target -in @('full', 'frontend')
$includeBackend = $Target -in @('full', 'backend')

# 直接写入同目录下的临时 ZIP，成功关闭后只替换本目标。历史包和另一端产物必须保留。
function New-ReleaseArchive {
  param([string]$Source, [string]$Destination, [string[]]$Entries)

  $temporary = Join-Path $releaseDir ([IO.Path]::GetRandomFileName())
  try {
    $archive = [IO.Compression.ZipFile]::Open($temporary, 'Create')
    try {
      foreach ($entry in $Entries) {
        $path = Join-Path $Source $entry
        $item = Get-Item -LiteralPath $path -Force
        if ($item.LinkType) { throw "白名单入口不能是链接：$entry" }
        $files = if ($item.PSIsContainer) {
          if ($entry -eq 'tests') {
            # 不遍历集成测试生成的上传目录，即使其中有大量临时原件。
            Get-ChildItem -LiteralPath $path -Force | Where-Object Name -ne '.tmp' | ForEach-Object {
              if ($_.LinkType) { throw "测试目录不能包含链接：$($_.Name)" }
              if ($_.PSIsContainer) { Get-ChildItem -LiteralPath $_.FullName -Recurse -File -Force } else { $_ }
            }
          } else {
            Get-ChildItem -LiteralPath $path -Recurse -File -Force
          }
        } else {
          $item
        }
        foreach ($file in $files) {
          $name = [IO.Path]::GetRelativePath($Source, $file.FullName).Replace('\', '/')
          if ($file.LinkType -or ($file.Name -like '.env*' -and $file.Name -ne '.env.example')) {
            throw "发布包中不允许包含链接或私有配置：$name"
          }
          [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $name)
        }
      }
    } finally {
      $archive.Dispose()
    }
    [IO.File]::Move($temporary, $Destination, $true)
  } finally {
    if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
  }
}

if ($includeFrontend -and -not (Test-Path -LiteralPath (Join-Path $frontendDir 'dist\index.html'))) {
  throw "未找到 frontend/dist/index.html。请先执行：cd frontend; npm run build"
}

if ($includeFrontend) {
  $frontendIndex = Get-Item -LiteralPath (Join-Path $frontendDir 'dist\index.html')
  $staleFrontendAssets = Get-ChildItem -LiteralPath (Join-Path $frontendDir 'dist\assets') -File |
    Where-Object {
      $_.Extension -in @('.js', '.css') -and
      $_.LastWriteTimeUtc -lt $frontendIndex.LastWriteTimeUtc.AddMinutes(-2)
    }
  if ($staleFrontendAssets) {
    $staleNames = ($staleFrontendAssets | Select-Object -First 5 -ExpandProperty Name) -join '、'
    throw "检测到旧前端构建分块（$staleNames）。请删除 frontend/dist 后重新执行 npm run build，禁止混合发布多次构建产物。"
  }
}

[void][IO.Directory]::CreateDirectory($releaseDir)
$generated = @()
if ($includeFrontend) {
  Write-Host "正在打包前端发布包（目标：$Target）..."
  New-ReleaseArchive -Source (Join-Path $frontendDir 'dist') -Destination $frontendZip -Entries '.'
  $generated += $frontendZip
}

if ($includeBackend) {
  Write-Host "正在按白名单打包后端（目标：$Target）..."
  $entries = @('package.json', 'package-lock.json', 'ecosystem.config.cjs', 'src')
  foreach ($name in @('.env.example', 'README.md', 'vitest.config.js', 'tests')) {
    if (Test-Path -LiteralPath (Join-Path $backendDir $name)) { $entries += $name }
  }
  New-ReleaseArchive -Source $backendDir -Destination $backendZip -Entries $entries
  $generated += $backendZip
}

Write-Host '发布包生成完成：'
Get-Item -LiteralPath $generated | Select-Object FullName, Length, LastWriteTime | Format-Table -AutoSize
Write-Host '自动部署将校验本轮独立上传包，完成后回收服务器传输文件。'
