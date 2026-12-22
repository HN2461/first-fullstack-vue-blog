$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$extensions = @(
  '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.vue',
  '.json', '.md', '.css', '.html', '.env', '.example',
  '.ps1', '.py', '.sh', '.yaml', '.yml', '.toml', '.xml', '.properties', '.sql'
)

# 只扫描 Git 工作集中的相关文本文件，避免把 uploads、backups、构建产物和历史临时目录
# 每次都递归读一遍。--others 让尚未提交的新文件也会被检查，--exclude-standard 遵循 .gitignore。
# 禁用 Git 对中文路径的八进制转义，否则带引号的扩展名会被过滤掉。
$trackedPaths = & git -C $root.Path -c core.quotePath=false ls-files --cached --others --exclude-standard
if ($LASTEXITCODE -ne 0) {
  throw '无法读取 Git 工作集，编码检查未执行。'
}

$bomFiles = @()
$buffer = [byte[]]::new(3)
$checked = 0
foreach ($relativePath in $trackedPaths) {
  if ([string]::IsNullOrWhiteSpace($relativePath)) {
    continue
  }

  $extension = [System.IO.Path]::GetExtension($relativePath).ToLowerInvariant()
  if ($extensions -notcontains $extension) {
    continue
  }

  # 每个文件只读一次文件头，避免为数千个路径分别创建 PowerShell 文件对象。
  $absolutePath = [IO.Path]::Combine($root.Path, $relativePath)
  if (-not [IO.File]::Exists($absolutePath)) { continue }
  $stream = [IO.File]::OpenRead($absolutePath)
  try {
    $checked++
    if ($stream.Read($buffer, 0, 3) -eq 3 -and
        $buffer[0] -eq 0xEF -and $buffer[1] -eq 0xBB -and $buffer[2] -eq 0xBF) {
      $bomFiles += $absolutePath
    }
  } finally {
    $stream.Dispose()
  }
}

if ($bomFiles.Count -gt 0) {
  Write-Host '发现 UTF-8 BOM 文件：'
  $bomFiles | ForEach-Object { Write-Host $_ }
  throw '编码检查失败。'
}

Write-Host "编码检查通过：扫描 $checked 个文件，未发现 UTF-8 BOM。"
