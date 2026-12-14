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
  [switch]$ClearQuestionBankHistory
)

$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$includeFrontend = $Target -in @('full', 'frontend')
$includeBackend = $Target -in @('full', 'backend')

if (($RunDatabaseTasks -or $RunMediaCategoryHierarchyMigration -or $RunArticleRevisionIndex -or $RunFeedbackMigration -or $ResetBookmarkData -or $ClearQuestionBankHistory) -and -not $includeBackend) {
  throw '数据库任务、分类层级迁移、书签重置和题库历史清理必须和 backend 或 full 发布目标一起使用。'
}
if ($BackendTestFiles.Count -gt 0 -and -not $includeBackend) {
  throw '-BackendTestFiles 只能与 backend 或 full 发布目标一起使用。'
}
$localConfig = Join-Path $PSScriptRoot 'deploy.local.ps1'

if (Test-Path -LiteralPath $localConfig) {
  . $localConfig
}

if (-not $env:DEPLOY_HOST -or -not $env:DEPLOY_USER -or -not $env:DEPLOY_PASSWORD) {
  throw '缺少部署凭据。请在 scripts/deploy.local.ps1 中设置 DEPLOY_HOST、DEPLOY_USER、DEPLOY_PASSWORD。'
}

function Invoke-Step {
  param(
    [Parameter(Mandatory = $true)][string]$Title,
    [Parameter(Mandatory = $true)][scriptblock]$Action
  )

  Write-Host ''
  Write-Host "== $Title =="
  & $Action
}

if (-not $SkipChecks) {
  if ($includeFrontend) {
    Invoke-Step -Title '前端测试与构建' -Action {
      if (Test-Path -LiteralPath (Join-Path $root 'frontend\dist')) {
        Remove-Item -LiteralPath (Join-Path $root 'frontend\dist') -Recurse -Force
      }
      Push-Location (Join-Path $root 'frontend')
      try {
        npm run test
        if ($LASTEXITCODE -ne 0) { throw '前端测试失败，停止发布。' }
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
      Push-Location (Join-Path $root 'backend')
      try {
        if ($BackendTestFiles.Count -gt 0) {
          foreach ($testFile in $BackendTestFiles) {
            if (-not (Test-Path -LiteralPath (Join-Path (Get-Location) $testFile))) {
              throw "指定的后端测试文件不存在：$testFile"
            }
          }
          npm run test -- --run @BackendTestFiles
        } else {
          npm run test
        }
        if ($LASTEXITCODE -ne 0) { throw '后端测试失败，停止发布。' }
      } finally {
        Pop-Location
      }
    }
  } else {
    Write-Host '跳过后端测试：当前发布目标为 frontend。'
  }

  Invoke-Step -Title '编码检查' -Action {
    & (Join-Path $root 'scripts\check-encoding.ps1')
  }
}

if (-not $SkipPackage) {
  Invoke-Step -Title '生成发布包' -Action {
    & (Join-Path $root 'scripts\package-release.ps1') -Target $Target
  }
}

$frontendZip = Join-Path $root 'release\frontend-dist.zip'
$backendZip = Join-Path $root 'release\backend-release.zip'
$env:DEPLOY_PROJECT_ROOT = $root.Path
$env:DEPLOY_TARGET = $Target
$env:DEPLOY_RELEASE_ID = Get-Date -Format 'yyyyMMdd-HHmmss'
$env:DEPLOY_RESET_BOOKMARK_DATA = $(if ($ResetBookmarkData) { '1' } else { '0' })
$env:DEPLOY_CLEAR_QUESTION_BANK_HISTORY = $(if ($ClearQuestionBankHistory) { '1' } else { '0' })
$env:DEPLOY_RUN_DATABASE_TASKS = $(if ($RunDatabaseTasks) { '1' } else { '0' })
$env:DEPLOY_RUN_MEDIA_CATEGORY_HIERARCHY_MIGRATION = $(if ($RunMediaCategoryHierarchyMigration) { '1' } else { '0' })
$env:DEPLOY_RUN_ARTICLE_REVISION_INDEX = $(if ($RunArticleRevisionIndex) { '1' } else { '0' })
$env:DEPLOY_RUN_FEEDBACK_MIGRATION = $(if ($RunFeedbackMigration) { '1' } else { '0' })

if (($includeFrontend -and -not (Test-Path -LiteralPath $frontendZip)) -or
    ($includeBackend -and -not (Test-Path -LiteralPath $backendZip))) {
  throw "未找到 $Target 发布目标所需的发布包，请先执行 scripts/package-release.ps1 -Target $Target。"
}

Invoke-Step -Title '上传并部署到服务器' -Action {
  @'
import os
import re
import sys
import time
import paramiko

host = os.environ['DEPLOY_HOST']
user = os.environ['DEPLOY_USER']
password = os.environ['DEPLOY_PASSWORD']
root = os.environ['DEPLOY_PROJECT_ROOT']
target = os.environ.get('DEPLOY_TARGET', 'full')
publish_frontend = target in ('full', 'frontend')
publish_backend = target in ('full', 'backend')
reset_bookmark_data = os.environ.get('DEPLOY_RESET_BOOKMARK_DATA') == '1'
clear_question_bank_history = os.environ.get('DEPLOY_CLEAR_QUESTION_BANK_HISTORY') == '1'
run_database_tasks = publish_backend and os.environ.get('DEPLOY_RUN_DATABASE_TASKS') == '1'
run_media_category_hierarchy_migration = publish_backend and os.environ.get('DEPLOY_RUN_MEDIA_CATEGORY_HIERARCHY_MIGRATION') == '1'
release_id = os.environ.get('DEPLOY_RELEASE_ID', '')

local_files = []
if publish_frontend:
    local_files.append((os.path.join(root, 'release', 'frontend-dist.zip'), '/www/personal-blog/backups/frontend-dist.zip'))
if publish_backend:
    local_files.append((os.path.join(root, 'release', 'backend-release.zip'), '/www/personal-blog/backups/backend-release.zip'))

script = r"""set -euo pipefail

RELEASE_DIR=/www/personal-blog/backups/release-__RELEASE_ID__
mkdir -m 700 "$RELEASE_DIR"
PUBLISH_FRONTEND=__PUBLISH_FRONTEND__
PUBLISH_BACKEND=__PUBLISH_BACKEND__
BACKUP_RUNTIME_DATA=__BACKUP_RUNTIME_DATA__
FRONTEND_NEXT="$RELEASE_DIR/frontend-next"
FRONTEND_CURRENT="$RELEASE_DIR/frontend-current"
echo "RELEASE_DIR=$RELEASE_DIR"

if [ "$PUBLISH_BACKEND" = "1" ]; then
  echo "[1/20] MongoDB backup"
  mongodump --uri="mongodb://127.0.0.1:27017/personal_fullstack_blog" --out="$RELEASE_DIR/mongodb-before"
  test -d "$RELEASE_DIR/mongodb-before/personal_fullstack_blog"
else
  echo "[1/20] MongoDB backup skipped; frontend-only deployment cannot modify the database"
fi

echo "[2/20] File backups"
if [ "$PUBLISH_FRONTEND" = "1" ]; then
  cp -a /www/personal-blog/frontend "$RELEASE_DIR/frontend-before"
fi
if [ "$BACKUP_RUNTIME_DATA" = "1" ]; then
  cp -a /www/personal-blog/uploads "$RELEASE_DIR/uploads-before"
  # 永久私有资源与密码箱同样属于运行数据，必须与公开上传目录一起备份。
  if [ -d /www/personal-blog/uploads-private ]; then
    cp -a /www/personal-blog/uploads-private "$RELEASE_DIR/uploads-private-before"
  else
    mkdir -p "$RELEASE_DIR/uploads-private-before"
  fi
  if [ -d /www/personal-blog/work-journal-private ]; then
    cp -a /www/personal-blog/work-journal-private "$RELEASE_DIR/work-journal-private-before"
  else
    mkdir -p "$RELEASE_DIR/work-journal-private-before"
  fi
fi
if [ "$PUBLISH_BACKEND" = "1" ]; then
  test -f /www/personal-blog/backend/.env
  cp /www/personal-blog/backend/.env "$RELEASE_DIR/backend.env.before-release"
fi
if [ "$PUBLISH_BACKEND" = "1" ]; then
  test -f /etc/nginx/conf.d/personal-blog.conf
  cp /etc/nginx/conf.d/personal-blog.conf "$RELEASE_DIR/personal-blog.nginx.before-release.conf"
fi

if [ "$PUBLISH_FRONTEND" = "1" ]; then
  echo "[3/20] Verify frontend release archive"
  unzip -tq /www/personal-blog/backups/frontend-dist.zip >/dev/null
fi

if [ "$PUBLISH_BACKEND" = "1" ]; then
  echo "[4/20] Publish backend"
  unzip -tq /www/personal-blog/backups/backend-release.zip >/dev/null
  BACKEND_BEFORE="$RELEASE_DIR/backend-before"
  mv /www/personal-blog/backend "$BACKEND_BEFORE"
  rollback_backend() {
    code=$?
    if [ "$code" -ne 0 ] && [ -d "$BACKEND_BEFORE" ]; then
      echo "Backend deployment failed; restoring the previous backend"
      pm2 delete personal-blog-api >/dev/null 2>&1 || true
      rm -rf /www/personal-blog/backend
      mv "$BACKEND_BEFORE" /www/personal-blog/backend
      (cd /www/personal-blog/backend && pm2 startOrReload ecosystem.config.cjs --update-env)
    fi
    exit "$code"
  }
  trap rollback_backend EXIT
  mkdir -p /www/personal-blog/backend
  unzip -oq /www/personal-blog/backups/backend-release.zip -d /www/personal-blog/backend
  cp "$RELEASE_DIR/backend.env.before-release" /www/personal-blog/backend/.env
  chmod 600 /www/personal-blog/backend/.env
  test -f /www/personal-blog/backend/package.json
  echo "BACKEND_BEFORE=$BACKEND_BEFORE"
fi

if [ "$PUBLISH_BACKEND" = "1" ]; then
  echo "[5/20] Install backend dependencies"
  cd /www/personal-blog/backend
  npm install --omit=dev --no-audit --no-fund
fi

__DATABASE_TASKS__

__MEDIA_CATEGORY_HIERARCHY_MIGRATION__

echo "[12/20] Optional question bank history cleanup"
__QUESTION_BANK_HISTORY_STEP__

echo "[13/20] Optional bookmark data reset"
__BOOKMARK_RESET_STEP__

__NGINX_SETUP__

if [ "$PUBLISH_BACKEND" = "1" ]; then
  echo "[15/20] Start or reload PM2"
  pm2 startOrReload ecosystem.config.cjs --update-env

  echo "[16/20] PM2 status"
  pm2 jlist | node -e "let s=''; process.stdin.on('data',d=>s+=d); process.stdin.on('end',()=>{const apps=JSON.parse(s); const app=apps.find(a=>a.name==='personal-blog-api'); if(!app){console.error('PM2 app missing'); process.exit(2)} const status={name:app.name,status:app.pm2_env.status,restarts:app.pm2_env.restart_time,pid:app.pid,maxMemoryRestart:app.pm2_env.max_memory_restart}; console.log(JSON.stringify(status, null, 2)); if(app.pm2_env.status!=='online') process.exit(3); if(Number(app.pm2_env.max_memory_restart)!==536870912){console.error('PM2 memory restart threshold missing');process.exit(5)}})"

  echo "[17/20] Local health"
  for i in 1 2 3 4 5; do
    if curl --max-time 4 -fsS http://127.0.0.1:3001/api/ready; then echo; break; fi
    sleep 2
    if [ "$i" = "5" ]; then exit 4; fi
  done
  trap - EXIT
fi

if [ "$PUBLISH_FRONTEND" = "1" ]; then
  echo "[18/20] Prepare and verify frontend"
  mkdir -p "$FRONTEND_NEXT"
  unzip -oq /www/personal-blog/backups/frontend-dist.zip -d "$FRONTEND_NEXT"
  test -s "$FRONTEND_NEXT/index.html"
  test -d "$FRONTEND_NEXT/assets"
  python3 - "$FRONTEND_NEXT" <<'PY'
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
html = (root / 'index.html').read_text(encoding='utf-8')
assets = re.findall(r'(?:src|href)="([^" ]+\.(?:js|css))"', html)
missing = [asset for asset in assets if not asset.startswith(('http://', 'https://', '//', 'data:')) and not (root / asset.lstrip('/')).is_file()]
if missing:
    raise SystemExit('Frontend release references missing assets: ' + ', '.join(missing))
if not assets:
    raise SystemExit('Frontend index.html does not reference any JS or CSS assets')
print(f'FRONTEND_ASSETS_VERIFIED={len(assets)}')
PY

  echo "[18/20] Switch frontend with rollback copy"
  rollback_frontend() {
    code=$?
    if [ "$code" -ne 0 ] && [ -d "$FRONTEND_CURRENT" ]; then
      echo "Frontend deployment failed; restoring the previous frontend"
      rm -rf /www/personal-blog/frontend
      mv "$FRONTEND_CURRENT" /www/personal-blog/frontend
    fi
    exit "$code"
  }
  trap rollback_frontend EXIT
  mv /www/personal-blog/frontend "$FRONTEND_CURRENT"
  if ! mv "$FRONTEND_NEXT" /www/personal-blog/frontend; then
    mv "$FRONTEND_CURRENT" /www/personal-blog/frontend
    exit 1
  fi
  test -s /www/personal-blog/frontend/index.html
fi

__POST_DATABASE_CHECKS__

echo "RETAINED_RELEASES"
find /www/personal-blog/backups -mindepth 1 -maxdepth 1 -type d -name 'release-*' -printf '%TY-%Tm-%Td %TH:%TM %p\n' | sort
echo "[20/20] Finalize deployment and sizes"
if [ "$PUBLISH_BACKEND" = "1" ]; then
  pm2 save
  nginx -T 2>&1 | grep -A24 'location = /api/admin/media {'
fi
ls -lh /www/personal-blog/frontend/index.html /www/personal-blog/backend/package.json
df -h /www
echo "DONE_RELEASE_DIR=$RELEASE_DIR"
trap - EXIT
"""

bookmark_reset_step = 'npm run bookmark:reset:apply' if reset_bookmark_data else "echo 'Bookmark reset skipped'"
script = script.replace('__BOOKMARK_RESET_STEP__', bookmark_reset_step)
question_bank_history_step = 'npm run question-bank:history:clear:apply' if clear_question_bank_history else "echo 'Question bank history cleanup skipped'"
script = script.replace('__QUESTION_BANK_HISTORY_STEP__', question_bank_history_step)
script = script.replace('__PUBLISH_FRONTEND__', '1' if publish_frontend else '0')
if not re.fullmatch(r'[0-9]{8}-[0-9]{6}', release_id):
    raise ValueError('Invalid release id')
script = script.replace('__RELEASE_ID__', release_id)
script = script.replace('__PUBLISH_BACKEND__', '1' if publish_backend else '0')
script = script.replace('__BACKUP_RUNTIME_DATA__', '1' if run_database_tasks else '0')
nginx_setup = r"""echo "[14/20] Ensure large upload proxy configuration"
python3 - <<'PY'
from pathlib import Path
import re

path = Path('/etc/nginx/conf.d/personal-blog.conf')
content = path.read_text(encoding='utf-8')
# 这两个 location 由本脚本独占维护：先删除旧版本（包括上次失败留下的重复块），再一次性写入标准配置。
content = re.sub(r'    # BEGIN managed resource isolation.*?    # END managed resource isolation\n\n', '', content, flags=re.S)
content = re.sub(r'    location(?: =)? /api/admin/media(?:-uploads|-downloads)?/? \{.*?    \}\n\n', '', content, flags=re.S)
marker = '    location /api/ {'
if marker not in content:
    raise SystemExit('Cannot find generic API location in Nginx config')
locations = '''    # BEGIN managed resource isolation
    location ^~ /uploads/resources/ { return 404; }
    location ^~ /uploads/discussions/ { return 404; }
    location ^~ /uploads/resumes/ { return 404; }
    location ^~ /uploads/feedback/ { return 404; }
    location ^~ /uploads/work-journal/ { return 404; }
    location ^~ /uploads/vault/ { return 404; }
    location ^~ /uploads/uploads-private/ { return 404; }
    location ^~ /uploads/.generated-thumbnails/ { return 404; }
    # END managed resource isolation

    location = /api/admin/media {
        proxy_pass http://127.0.0.1:3001/api/admin/media;
        proxy_http_version 1.1;
        proxy_request_buffering off;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location = /api/admin/media-uploads {
        proxy_pass http://127.0.0.1:3001/api/admin/media-uploads;
        proxy_http_version 1.1;
        proxy_request_buffering off;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location /api/admin/media-downloads/ {
        proxy_pass http://127.0.0.1:3001/api/admin/media-downloads/;
        proxy_http_version 1.1;
        proxy_buffering off;
        proxy_request_buffering off;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

'''
path.write_text(content.replace(marker, locations + marker, 1), encoding='utf-8')
PY
nginx -t
systemctl reload nginx"""
if not publish_backend:
    nginx_setup = "echo 'Nginx configuration unchanged; backend was not published'"
script = script.replace('__NGINX_SETUP__', nginx_setup)
database_steps = r'''echo "[5b/11] Ensure work journal indexes"
npm run work-journal:indexes:apply
npm run work-journal:indexes:verify

echo "[5c/11] Migrate legacy work journal evidence into media assets"
npm run work-journal:media-migrate -- --apply

echo "[6/11] Preview and apply media category ownership migration"
npm run media-categories:dry-run
npm run media-categories:apply
npm run media-categories:verify

echo "[7/11] Reconcile saved article content images"
npm run article-media-bindings:dry-run
npm run article-media-bindings:apply
npm run article-media-bindings:dry-run

echo "[8/11] Ensure reading progress indexes"
npm run reading-progress:indexes:apply
npm run reading-progress:indexes:verify

echo "[9/11] Ensure article share indexes"
npm run article-share:indexes:apply
npm run article-share:indexes:verify

echo "[9b/11] Ensure site profile and first deployment anniversary"
npm run site-profile:dry-run
npm run site-profile:apply
npm run site-profile:dry-run

echo "[10/11] Seed question bank"
npm run question-bank:seed:apply

echo "[11/11] Configure menu page cache"
npm run menu:page-cache:apply
npm run menu:page-cache:dry-run'''
if not run_database_tasks:
    database_steps = "echo 'Database tasks skipped; use -RunDatabaseTasks for migrations and idempotent seed operations'"
if os.environ.get('DEPLOY_RUN_ARTICLE_REVISION_INDEX') == '1':
    # 后端切换之前已成功备份数据库，此处只初始化修订唯一索引。
    database_steps += '\nnode src/scripts/ensureArticleRevisionIndexes.js'
    database_steps += '\nnode src/scripts/ensureArticleRevisionIndexes.js --apply'
    database_steps += '\nnode src/scripts/ensureArticleRevisionIndexes.js --verify'
script = script.replace('__DATABASE_TASKS__', database_steps)
if run_media_category_hierarchy_migration:
    hierarchy_migration_steps = r'''echo "Apply personal media category hierarchy migration"
npm run media-category-hierarchy:dry-run
node src/scripts/migrateMediaCategoryHierarchy.js --apply --backup-dir="$RELEASE_DIR/mongodb-before/personal_fullstack_blog"
npm run media-category-hierarchy:verify'''
else:
    hierarchy_migration_steps = "echo 'Media category hierarchy migration skipped; use -RunMediaCategoryHierarchyMigration when required'"
script = script.replace('__MEDIA_CATEGORY_HIERARCHY_MIGRATION__', hierarchy_migration_steps)
if os.environ.get('DEPLOY_RUN_FEEDBACK_MIGRATION') == '1':
    # 发布脚本已在替换后端前完成 mongodump；仅运行本次反馈需要的菜单与索引初始化。
    feedback_steps = r'''echo "Initialize feedback menus and indexes"
node src/scripts/initializeFeedback.js
node src/scripts/initializeFeedback.js --apply
node src/scripts/initializeFeedback.js --verify'''
    script = script.replace(database_steps, database_steps + '\n' + feedback_steps, 1)
post_database_checks = r'''echo "[19/20] Verify idempotent data operations"
npm run question-bank:seed
npm run media-categories:verify'''
if not run_database_tasks:
    post_database_checks = "echo 'Post-deploy database verification skipped; database tasks were not requested'"
script = script.replace('__POST_DATABASE_CHECKS__', post_database_checks)

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(hostname=host, username=user, password=password, timeout=20, banner_timeout=20, auth_timeout=20)
try:
    sftp = client.open_sftp()
    try:
        for local, remote in local_files:
            print(f'UPLOAD {os.path.basename(local)} -> {remote}', flush=True)
            sftp.put(local, remote)
    finally:
        sftp.close()

    stdin, stdout, stderr = client.exec_command('bash -se', get_pty=False, timeout=1800)
    stdin.write(script)
    stdin.channel.shutdown_write()

    channel = stdout.channel
    while not channel.exit_status_ready():
        if channel.recv_ready():
            sys.stdout.buffer.write(channel.recv(4096))
            sys.stdout.flush()
        if channel.recv_stderr_ready():
            sys.stderr.buffer.write(channel.recv_stderr(4096))
            sys.stderr.flush()
        time.sleep(0.2)
    while channel.recv_ready():
        sys.stdout.buffer.write(channel.recv(4096))
    while channel.recv_stderr_ready():
        sys.stderr.buffer.write(channel.recv_stderr(4096))
    sys.stdout.flush()
    sys.stderr.flush()

    code = channel.recv_exit_status()
    print(f'REMOTE_EXIT={code}', flush=True)
    if code != 0:
        sys.exit(code)
finally:
    client.close()
'@ | python -
  if ($LASTEXITCODE -ne 0) {
    throw "远程部署失败，Python/SSH 进程退出码：$LASTEXITCODE"
  }
}

Invoke-Step -Title '公网健康检查' -Action {
  $health = Invoke-WebRequest -Uri "http://$($env:DEPLOY_HOST)/api/health" -UseBasicParsing -TimeoutSec 20
  if ($includeBackend) {
    $ready = Invoke-RestMethod -Uri "http://$($env:DEPLOY_HOST)/api/ready" -TimeoutSec 8
    if ($ready.data.status -ne 'ready') { throw '公网服务就绪检查失败。' }
  }
  $homeResponse = Invoke-WebRequest -Uri "http://$($env:DEPLOY_HOST)/" -UseBasicParsing -TimeoutSec 20
  Write-Host $health.Content
  Write-Host "HOME_STATUS=$($homeResponse.StatusCode)"
}

Invoke-Step -Title '记录最近成功发布时间' -Action {
  @'
import os
import re
import sys
import time
import paramiko

host = os.environ['DEPLOY_HOST']
user = os.environ['DEPLOY_USER']
password = os.environ['DEPLOY_PASSWORD']
target = os.environ['DEPLOY_TARGET']
release_id = os.environ['DEPLOY_RELEASE_ID']
if target not in ('full', 'backend', 'frontend') or not re.fullmatch(r'[0-9]{8}-[0-9]{6}', release_id):
    raise SystemExit('Invalid release metadata values')

script = r"""set -euo pipefail
export RELEASE_TARGET='__TARGET__'
export RELEASE_ID='__RELEASE_ID__'
python3 - <<'PY'
from datetime import datetime, timezone
from pathlib import Path
import json
import os
import re

target = os.environ['RELEASE_TARGET']
release_id = os.environ['RELEASE_ID']
if target not in ('full', 'backend', 'frontend') or not re.fullmatch(r'[0-9]{8}-[0-9]{6}', release_id):
    raise SystemExit('Invalid release metadata values')

directory = Path('/www/personal-blog/runtime')
directory.mkdir(parents=True, exist_ok=True)
path = directory / 'release-meta.json'
temporary = directory / f'.release-meta-{release_id}.tmp'
payload = {
    'lastSuccessfulReleaseAt': datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z'),
    'target': target,
    'releaseId': release_id
}
descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o640)
try:
    with os.fdopen(descriptor, 'w', encoding='utf-8') as stream:
        json.dump(payload, stream, ensure_ascii=False)
        stream.write('\n')
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)
    directory_fd = os.open(directory, os.O_RDONLY)
    try:
        os.fsync(directory_fd)
    finally:
        os.close(directory_fd)
except Exception:
    try:
        temporary.unlink()
    except FileNotFoundError:
        pass
    raise
print(json.dumps(payload, ensure_ascii=False))
PY
python3 - "$RELEASE_ID" "$RELEASE_TARGET" <<'ROTATE'
__ROLLBACK_RETENTION__
ROTATE
"""
script = script.replace('__TARGET__', target).replace('__RELEASE_ID__', release_id)
from pathlib import Path
rotation = Path(os.environ['DEPLOY_PROJECT_ROOT']) / 'scripts' / 'recovery' / 'release_retention.py'
script = script.replace('__ROLLBACK_RETENTION__', rotation.read_text(encoding='utf-8'))

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(hostname=host, username=user, password=password, timeout=20, banner_timeout=20, auth_timeout=20)
try:
    stdin, stdout, stderr = client.exec_command('bash -se', get_pty=False, timeout=600)
    stdin.write(script)
    stdin.channel.shutdown_write()
    channel = stdout.channel
    while not channel.exit_status_ready():
        if channel.recv_ready():
            sys.stdout.buffer.write(channel.recv(4096))
            sys.stdout.flush()
        if channel.recv_stderr_ready():
            sys.stderr.buffer.write(channel.recv_stderr(4096))
            sys.stderr.flush()
        time.sleep(0.2)
    while channel.recv_ready():
        sys.stdout.buffer.write(channel.recv(4096))
    while channel.recv_stderr_ready():
        sys.stderr.buffer.write(channel.recv_stderr(4096))
    code = channel.recv_exit_status()
    print(f'RELEASE_METADATA_EXIT={code}', flush=True)
    if code != 0:
        sys.exit(code)
finally:
    client.close()
'@ | python -
  if ($LASTEXITCODE -ne 0) {
    throw "线上部署已通过健康检查，但最近成功发布时间未能记录。Python/SSH 退出码：$LASTEXITCODE"
  }
}
