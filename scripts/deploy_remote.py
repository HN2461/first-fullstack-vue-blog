"""从已校验的发布包切换应用。整个操作共用一条已验证的 SSH 连接，验收成功才轮转。"""
import hashlib
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile
import os
import re
import sys
import time
import paramiko

host = os.environ['DEPLOY_HOST']
user = os.environ['DEPLOY_USER']
password = os.environ['DEPLOY_PASSWORD']
root = os.environ['DEPLOY_PROJECT_ROOT']
target = os.environ['DEPLOY_TARGET']
publish_frontend = target in ('full', 'frontend')
publish_backend = target in ('full', 'backend')
reset_bookmark_data = os.environ.get('DEPLOY_RESET_BOOKMARK_DATA') == '1'
clear_question_bank_history = os.environ.get('DEPLOY_CLEAR_QUESTION_BANK_HISTORY') == '1'
run_database_tasks = publish_backend and os.environ.get('DEPLOY_RUN_DATABASE_TASKS') == '1'
run_media_category_hierarchy_migration = publish_backend and os.environ.get('DEPLOY_RUN_MEDIA_CATEGORY_HIERARCHY_MIGRATION') == '1'
release_id = os.environ.get('DEPLOY_RELEASE_ID', '')


if not re.fullmatch(r'[0-9]{8}-[0-9]{6}', release_id) or target not in ('full', 'frontend', 'backend'):
    raise ValueError('无效发布标识或目标')
commit = os.environ.get('DEPLOY_VERIFIED_COMMIT', '')
if commit and not re.fullmatch('[a-f0-9]{40}', commit):
    raise ValueError('无效发布提交')
hashes = json.loads(os.environ['DEPLOY_HASHES'])
incoming = '/www/personal-blog/backups/.incoming-' + release_id
packages = []
for name, enabled in [('frontend-dist', publish_frontend), ('backend-release', publish_backend)]:
    if enabled:
        value = hashes[name].lower()
        if not re.fullmatch('[a-f0-9]{64}', value):
            raise ValueError('无效发布包摘要')
        packages.append((Path(root) / 'release' / (name + '.zip'), incoming + '/' + name + '.zip', value))

script = r"""set -euo pipefail

# 先验证本轮上传内容，失败时不动生产目录，也不执行 mongodump。
__CHECK_UPLOADS__
RELEASE_DIR=/www/personal-blog/backups/release-__RELEASE_ID__
mkdir -m 700 "$RELEASE_DIR"
PUBLISH_FRONTEND=__PUBLISH_FRONTEND__
PUBLISH_BACKEND=__PUBLISH_BACKEND__
BACKUP_RUNTIME_DATA=__BACKUP_RUNTIME_DATA__
FRONTEND_NEXT="$RELEASE_DIR/frontend-next"
FRONTEND_BEFORE="$RELEASE_DIR/frontend-before"
echo "RELEASE_DIR=$RELEASE_DIR"

if [ "$PUBLISH_BACKEND" = "1" ]; then
  echo "[1/20] MongoDB backup"
  mongodump --uri="mongodb://127.0.0.1:27017/personal_fullstack_blog" --out="$RELEASE_DIR/mongodb-before"
  test -d "$RELEASE_DIR/mongodb-before/personal_fullstack_blog"
else
  echo "[1/20] MongoDB backup skipped; frontend-only deployment cannot modify the database"
fi

echo "[2/20] File backups"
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
  unzip -tq /www/personal-blog/backups/.incoming-__RELEASE_ID__/frontend-dist.zip >/dev/null
fi

if [ "$PUBLISH_BACKEND" = "1" ]; then
  echo "[4/20] Prepare backend"
  unzip -tq /www/personal-blog/backups/.incoming-__RELEASE_ID__/backend-release.zip >/dev/null
  BACKEND_NEXT="$RELEASE_DIR/backend-next"
  BACKEND_BEFORE="$RELEASE_DIR/backend-before"
  mkdir "$BACKEND_NEXT"
  unzip -oq /www/personal-blog/backups/.incoming-__RELEASE_ID__/backend-release.zip -d "$BACKEND_NEXT"
  test -s "$BACKEND_NEXT/package.json"
  test -s "$BACKEND_NEXT/src/server.js"
  test -s "$BACKEND_NEXT/ecosystem.config.cjs"

  # 依赖安装在切换前完成。网络或安装异常时旧应用和生产配置仍在原位。
  echo "[5/20] Install backend dependencies"
  (cd "$BACKEND_NEXT" && npm install --omit=dev --no-audit --no-fund)
  test -s "$BACKEND_NEXT/node_modules/express/package.json"
  cp "$RELEASE_DIR/backend.env.before-release" "$BACKEND_NEXT/.env"
  chmod 600 "$BACKEND_NEXT/.env"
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
  mv /www/personal-blog/backend "$BACKEND_BEFORE"
  mv "$BACKEND_NEXT" /www/personal-blog/backend
  cd /www/personal-blog/backend
  echo "BACKEND_BEFORE=$BACKEND_BEFORE"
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
    if [ "$i" = "5" ]; then exit 4; fi
    if [ "$i" = "1" ]; then sleep 1; else sleep 2; fi
  done
  trap - EXIT
fi

if [ "$PUBLISH_FRONTEND" = "1" ]; then
  echo "[18/20] Prepare and verify frontend"
  mkdir -p "$FRONTEND_NEXT"
  unzip -oq /www/personal-blog/backups/.incoming-__RELEASE_ID__/frontend-dist.zip -d "$FRONTEND_NEXT"
  test -s "$FRONTEND_NEXT/index.html"
  test -d "$FRONTEND_NEXT/assets"
  # 入口和静态资源先核验。原子交换让旧目录直接成为回退副本，无需复制整棵目录。
  echo "[18/20] Switch frontend with rollback copy"
  rollback_frontend() {
    code=$?
    if [ "$code" -ne 0 ] && [ -d "$FRONTEND_BEFORE" ]; then
      echo "Frontend deployment failed; restoring the previous frontend"
      mv /www/personal-blog/frontend "$FRONTEND_NEXT"
      mv "$FRONTEND_BEFORE" /www/personal-blog/frontend
    fi
    exit "$code"
  }
  trap rollback_frontend EXIT
  python3 - switch "__RELEASE_ID__" <<'PY'
__FRONTEND_ASSETS__
PY
  test -s /www/personal-blog/frontend/index.html
fi

__POST_DATABASE_CHECKS__

echo "[20/20] Finalize deployment and sizes"
if [ "$PUBLISH_BACKEND" = "1" ]; then
  pm2 save
  nginx -T 2>&1 | grep -F 'location = /api/admin/media {'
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
# 在同一条已校验的 SSH 连接内运行，不把发布工具或版本清单写进网站。
asset_script = (Path(__file__).parent / 'recovery' / 'frontend_assets.py').read_text(encoding='utf-8') if publish_frontend else ''
script = script.replace('__FRONTEND_ASSETS__', asset_script)
script = script.replace('__PUBLISH_FRONTEND__', '1' if publish_frontend else '0')
script = script.replace('__RELEASE_ID__', release_id)
checks = '\n'.join(f"echo '{value}  {remote}' | sha256sum -c -" for _, remote, value in packages)
script = script.replace('__CHECK_UPLOADS__', checks)
script = script.replace('__PUBLISH_BACKEND__', '1' if publish_backend else '0')
script = script.replace('__BACKUP_RUNTIME_DATA__', '1' if run_database_tasks else '0')
nginx_setup = r"""echo "[14/20] Ensure large upload proxy configuration"
python3 - <<'PY'
from pathlib import Path
import re

path = Path('/etc/nginx/conf.d/personal-blog.conf')
content = path.read_text(encoding='utf-8')
# 仅替换本脚本管理的资源隔离和上传下载规则，内容相同时不写文件或重载。
content = re.sub(r'    # BEGIN managed resource isolation.*?    # END managed resource isolation\n\n', '', content, flags=re.S)
content = re.sub(r'    location(?: =)? /api/admin/media(?:-uploads|-downloads)?/? \{.*?    \}\n\n', '', content, flags=re.S)
marker = '    location /api/ {'
if marker not in content:
    raise SystemExit('Cannot find generic API location in Nginx config')
locations = '''    # BEGIN managed resource isolation
    # 内置清单含内联原件，供后端按权限读取。页面引用的公开素材仍按原地址加载。
    location = /builtin-media.json { return 404; }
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
updated = content.replace(marker, locations + marker, 1)
if updated != path.read_text(encoding='utf-8'):
    path.write_text(updated, encoding='utf-8')
PY
if cmp -s /etc/nginx/conf.d/personal-blog.conf "$RELEASE_DIR/personal-blog.nginx.before-release.conf"; then
  nginx -t
  echo "Nginx unchanged"
elif ! nginx -t || ! systemctl reload nginx; then
  cp "$RELEASE_DIR/personal-blog.nginx.before-release.conf" /etc/nginx/conf.d/personal-blog.conf
  nginx -t && systemctl reload nginx
  exit 1
fi"""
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

finalize = r"""set -euo pipefail
export RELEASE_TARGET='__TARGET__'
export RELEASE_ID='__RELEASE_ID__'
export RELEASE_COMMIT='__RELEASE_COMMIT__'
__FINISH_ASSETS__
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
# 分端保留基线。没有核对过提交的直接发布不能沿用已过时的版本。
previous = json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {}
for side in ('frontend', 'backend'):
    key = side + 'Commit'
    value = os.environ['RELEASE_COMMIT'] if target in ('full', side) else previous.get(key)
    if isinstance(value, str) and re.fullmatch('[a-f0-9]{40}', value):
        payload[key] = value
descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o640)
try:
    with os.fdopen(descriptor, 'w', encoding='utf-8') as stream:
        json.dump(payload, stream, ensure_ascii=False)
        stream.write('\n')
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)
    # 线上 Linux 还需刷写目录项，Windows 本地演练不能将目录作为普通文件打开。
    if os.name == 'posix':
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
finish_assets = ("python3 - finish \"$RELEASE_ID\" <<'ASSETS'\n" + asset_script + "\nASSETS") if publish_frontend else ''
finalize = finalize.replace('__FINISH_ASSETS__', finish_assets)
finalize = finalize.replace('__TARGET__', target).replace('__RELEASE_ID__', release_id)
finalize = finalize.replace('__RELEASE_COMMIT__', commit)
rotation = Path(os.environ['DEPLOY_PROJECT_ROOT']) / 'scripts' / 'recovery' / 'release_retention.py'
finalize = finalize.replace('__ROLLBACK_RETENTION__', rotation.read_text(encoding='utf-8'))


def run_remote(client, command, title, seconds):
    """执行一段发布脚本，持续排空输出。到期或远端失败时中止后续步骤。"""
    started = time.monotonic()
    stdin, stdout, _ = client.exec_command('bash -se', timeout=seconds)
    stdin.write(command)
    stdin.channel.shutdown_write()
    channel = stdout.channel
    while True:
        if time.monotonic() - started > seconds:
            channel.close()
            raise TimeoutError(title + '等待超时，请先核对实际运行版本')
        if channel.recv_ready():
            sys.stdout.buffer.write(channel.recv(65536))
            sys.stdout.flush()
        elif channel.recv_stderr_ready():
            sys.stderr.buffer.write(channel.recv_stderr(65536))
            sys.stderr.flush()
        elif channel.exit_status_ready():
            break
        else:
            time.sleep(0.05)
    code = channel.recv_exit_status()
    print(f'{title}={code} ({time.monotonic() - started:.2f}s)', flush=True)
    if code:
        raise RuntimeError(title + '失败，停止后续操作')


def bundle_samples(archive):
    """提取构建入口与按需页面样本。切换前确认样本可用，避免上线后才发现发布包缺件。"""
    index = archive.read('index.html')
    entry = re.search(rb'<script[^>]+src="(/assets/[^"]+\.js)"', index)
    if not entry:
        raise ValueError('缺少入口脚本')
    name = entry.group(1).decode()
    samples = {name: archive.read(name[1:])}
    for ext in ('.js', '.css'):
        matches = [n for n in archive.namelist() if n.startswith('assets/MemoPage-') and n.endswith(ext)]
        if len(matches) != 1:
            raise ValueError('未找到唯一的个人记录页样本 ' + ext)
        samples['/' + matches[0]] = archive.read(matches[0])
    return samples


def previous_samples(sftp):
    """在切换前取线上旧 JS 和 CSS 样本。优先选新包中缺失的懒加载资源，以验证历史回退。"""
    path = '/www/personal-blog/frontend/assets/'
    files = sftp.listdir(path)
    with ZipFile(packages[0][0]) as archive:
        bundle_samples(archive)
        current = set(archive.namelist())
    samples = {}
    for ext in ('.js', '.css'):
        names = [n for n in files if n.endswith(ext) and re.fullmatch(r'[\w.~+-]+-[\w-]{8}\.(?:js|css)', n)]
        name = min(names, key=lambda n: ('assets/' + n in current, not n.startswith('MemoPage-'), n))
        with sftp.open(path + name, 'rb') as stream:
            samples['/assets/' + name] = stream.read(2 * 1024 * 1024)
    return samples


def verify_site(previous=None):
    """从开发机核对公网响应。只对临时网络异常重读，验收失败不重新部署或登记成功。"""
    base = os.environ.get('DEPLOY_PUBLIC_URL', 'https://haonan.online').rstrip('/')
    if not base.startswith('https://'):
        raise ValueError('请提供有效的 HTTPS 公网站点地址')

    def read(path, types=(), cache=''):
        for attempt in range(3):
            try:
                request = Request(base + path, headers={'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
                with urlopen(request, timeout=15) as response:
                    if response.status != 200 or response.url != base + path:
                        raise ValueError('公网验收地址或状态异常 ' + path)
                    if types and response.headers.get('Content-Type', '').split(';')[0].strip() not in types:
                        raise ValueError('公网资源类型不符 ' + path)
                    if cache and cache not in response.headers.get('Cache-Control', ''):
                        raise ValueError('公网缓存策略未生效 ' + path)
                    return response.read(2 * 1024 * 1024 + 1)
            except HTTPError:
                raise
            except (TimeoutError, URLError, ConnectionError):
                if attempt == 2:
                    raise
                time.sleep(attempt + 1)

    health = json.loads(read('/api/health'))['data']
    if health.get('status') != 'ok' or health.get('service') != 'personal-fullstack-blog-api':
        raise ValueError('公网 API 健康检查失败')
    if publish_backend and json.loads(read('/api/ready'))['data'].get('status') != 'ready':
        raise ValueError('公网 API 未就绪')
    home = read('/', ('text/html',), 'no-cache') if publish_frontend else read('/')
    if not home:
        raise ValueError('网站首页为空')
    if publish_frontend:
        with ZipFile(packages[0][0]) as archive:
            if archive.read('index.html') != home:
                raise ValueError('公网首页与本次构建不符，请核对实际版本或缓存')
            if read('/console/articles', ('text/html',), 'no-cache') != home:
                raise ValueError('控制台直达未返回本次入口')
            samples = dict(previous or {})
            samples.update(bundle_samples(archive))
            for name, expected in samples.items():
                types = ('text/css',) if name.endswith('.css') else ('application/javascript', 'text/javascript')
                if not expected or read(name, types, 'max-age=31536000') != expected:
                    raise ValueError('页面分块内容不符 ' + name)
            # 路由和静态文件必须走不同的兜底分支，缺失脚本不能再返回首页 HTML。
            try:
                read('/assets/missing-' + release_id + '.js')
            except HTTPError as error:
                if error.code != 404:
                    raise
            else:
                raise ValueError('缺失静态资源未返回 404')
            print('PUBLIC_FRONTEND_FILES_VERIFIED=' + str(len(samples)), flush=True)
    print('PUBLIC_SITE_VERIFIED=1', flush=True)


def deploy():
    """同一 SSH 会话持有发布锁直到验收与轮转结束。仅回收本次创建的临时传输文件。"""
    with paramiko.SSHClient() as client:
        client.load_system_host_keys()
        client.set_missing_host_key_policy(paramiko.RejectPolicy())
        client.connect(hostname=host, username=user, password=password, timeout=20, banner_timeout=20, auth_timeout=20)
        client.get_transport().set_keepalive(15)
        # 单独的通道持锁，避免后台服务继承锁文件描述符。连接关闭时系统也会回收锁。
        guard, reply, _ = client.exec_command(
            "flock -n /www/personal-blog/backups/.deploy.lock sh -c 'echo LOCKED; cat >/dev/null'", timeout=12)
        if reply.readline().strip() != 'LOCKED':
            raise RuntimeError('服务器正在发布或无法取得发布锁')
        with client.open_sftp() as sftp:
            sftp.get_channel().settimeout(60)
            sftp.mkdir(incoming, mode=0o700)
            try:
                for local, remote, expected in packages:
                    with local.open('rb') as stream:
                        digest = hashlib.sha256()
                        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                            digest.update(chunk)
                        actual = digest.hexdigest()
                    if actual != expected:
                        raise ValueError('上传前发布包已被替换')
                    started = time.monotonic()
                    sftp.put(str(local), remote)
                    print(f'UPLOAD {local.name} ({time.monotonic() - started:.2f}s)', flush=True)
                previous = previous_samples(sftp) if publish_frontend else None
                run_remote(client, script, 'REMOTE_EXIT', 1800)
                verify_site(previous)
                run_remote(client, finalize, 'RELEASE_METADATA_EXIT', 600)
            finally:
                # SSH 失联时宁可留下可识别的传输目录，禁止递归删除未知文件。
                try:
                    for _, remote, _ in packages:
                        try:
                            sftp.remove(remote)
                        except FileNotFoundError:
                            pass
                    sftp.rmdir(incoming)
                except (OSError, EOFError, paramiko.SSHException):
                    print('待核对临时上传目录 ' + incoming, file=sys.stderr)
                guard.channel.shutdown_write()


if __name__ == '__main__':
    deploy()
