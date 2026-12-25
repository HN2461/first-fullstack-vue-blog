"""部署时在服务器 Python 3.6 上执行。只保留可公开的带哈希静态文件，绝不映射备份根目录。"""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

# 与前端构建输出一致。拒绝子目录、私有清单、符号链接和不带版本的原件。
ASSET = re.compile(r'[a-zA-Z0-9_][a-zA-Z0-9_.~-]*-[a-zA-Z0-9_-]{8}\.(?:js|css|webp|woff2|png|svg|webm)')
STATIC_BLOCK = '''    # BEGIN managed frontend assets
    location = /index.html {
        expires -1;
        etag off;
        if_modified_since off;
        try_files $uri =404;
    }

    location ^~ /assets/ {
        expires 1y;
        gzip on;
        gzip_vary on;
        gzip_min_length 1024;
        gzip_types application/javascript text/javascript text/css;
        try_files $uri @previous_frontend_assets;
    }

    location @previous_frontend_assets {
        root /www/personal-blog/runtime/frontend-history;
        disable_symlinks on;
        expires 1y;
        gzip on;
        gzip_vary on;
        gzip_min_length 1024;
        gzip_types application/javascript text/javascript text/css;
        try_files $uri =404;
    }
    # END managed frontend assets

'''


def static_config(content):
    """仅更新静态站点的受管段，遇到未知站点或冲突规则时拒绝覆盖，返回待验证的配置。"""
    marker = '    location / {'
    stripped = re.sub(r'    # BEGIN managed frontend assets\n.*?    # END managed frontend assets\n\n', '',
                      content, flags=re.S)
    if (stripped.count(marker) != 1 or 'root /www/personal-blog/frontend;' not in stripped
            or 'managed frontend assets' in stripped or '@previous_frontend_assets' in stripped
            or re.search(r'^\s*location\s+[^\n{]*(?:/assets/|/index\.html)', stripped, re.M)):
        raise ValueError('静态资源规则存在冲突，请先核对现有站点配置')
    return stripped.replace(marker, STATIC_BLOCK + marker, 1)


def apply_config(conf, release):
    """保存原配置，只有受管段变化时才校验并重载。失败恢复配置并停止切换。"""
    if conf.is_symlink() or not conf.is_file():
        raise ValueError('站点配置路径无效')
    original = conf.read_text(encoding='utf-8')
    updated = static_config(original)
    if updated == original:
        return
    backup = release / 'frontend.nginx.before-release.conf'
    shutil.copy2(str(conf), str(backup))
    temp = conf.with_suffix('.frontend-next')
    if temp.exists() or temp.is_symlink():
        raise ValueError('存在未完成的静态配置写入')
    shutil.copy2(str(conf), str(temp))
    temp.write_text(updated, encoding='utf-8')
    temp.replace(conf)
    try:
        subprocess.check_call(['nginx', '-t'])
        subprocess.check_call(['systemctl', 'reload', 'nginx'])
    except Exception:
        shutil.copy2(str(backup), str(temp))
        temp.replace(conf)
        subprocess.check_call(['nginx', '-t'])
        subprocess.check_call(['systemctl', 'reload', 'nginx'])
        raise


def digest(file):
    if file.is_symlink() or not file.is_file() or file.stat().st_size == 0:
        raise ValueError('静态文件无效 ' + file.name)
    return hashlib.sha256(file.read_bytes()).hexdigest()


def public_files(front):
    """返回一个确定版本的公开资源，任何缺失入口引用或异常资源都阻断切换。"""
    assets = front / 'assets'
    html = front / 'index.html'
    if not assets.is_dir() or assets.resolve() != assets or html.is_symlink():
        raise ValueError('前端目录异常')
    result = {}
    for file in assets.iterdir():
        if not ASSET.fullmatch(file.name):
            raise ValueError('发现未知的静态资源 ' + file.name)
        result[file.name] = (file, digest(file))
    refs = re.findall(r'(?:src|href)="(/assets/[^" ]+\.(?:js|css))"', html.read_text(encoding='utf-8'))
    if not refs or any(ref[8:] not in result for ref in refs):
        raise ValueError('入口静态资源引用缺失')
    return result


def save_state(file, record):
    temp = file.with_suffix('.tmp')
    with temp.open('x', encoding='utf-8') as out:
        json.dump(record, out, sort_keys=True)
    temp.replace(file)


def stage_history(root, versions):
    """准备当前和上两版静态资源。历史只在公网验收通过后轮转，同名不同内容禁止覆盖。"""
    wanted = {}
    for front in versions:
        for name, item in public_files(front).items():
            if name in wanted and wanted[name][1] != item[1]:
                raise ValueError('同名静态资源内容不同 ' + name)
            wanted[name] = item
    history = root / 'runtime' / 'frontend-history'
    assets = history / 'assets'
    state = history / 'managed.json'
    if any(path.is_symlink() for path in [history.parent, history, assets, state]):
        raise ValueError('历史资源目录不允许链接')
    assets.mkdir(parents=True, exist_ok=True, mode=0o755)
    managed = json.loads(state.read_text(encoding='utf-8')) if state.exists() else {}
    if not isinstance(managed, dict) or not all(ASSET.fullmatch(name) for name in managed):
        raise ValueError('历史资源登记无效')
    for file in assets.iterdir():
        if file.name not in managed or managed[file.name] != digest(file):
            raise ValueError('历史目录存在未登记或变更的文件 ' + file.name)
    for name, (_, value) in wanted.items():
        if managed.get(name, value) != value:
            raise ValueError('历史资源同名冲突 ' + name)
        managed[name] = value
    # 先登记再创建硬链接。中断后可重新补齐，不复制文件，也不影响原件的独立回退。
    save_state(state, managed)
    for name, (source, _) in wanted.items():
        if not (assets / name).exists():
            os.link(str(source), str(assets / name))
    print('FRONTEND_ASSETS_VERIFIED={} VERSIONS={}'.format(len(wanted), len(versions)))


def finish_history(root, versions):
    """仅移除登记过且不再属于保留版本的硬链接，完整保留正式目录和回退材料。"""
    keep = set()
    for front in versions:
        keep.update(public_files(front))
    history = root / 'runtime' / 'frontend-history'
    state = history / 'managed.json'
    assets = history / 'assets'
    if assets.resolve() != assets or state.is_symlink():
        raise ValueError('历史资源目录变更')
    managed = json.loads(state.read_text(encoding='utf-8'))
    if not keep.issubset(managed):
        raise ValueError('历史资源登记不完整')
    expired = set(managed) - keep
    for name in expired:
        file = assets / name
        if not ASSET.fullmatch(name) or file.is_symlink() or (file.exists() and digest(file) != managed[name]):
            raise ValueError('历史文件变化，保留待核对 ' + name)
    for name in expired:
        file = assets / name
        if file.exists():
            file.unlink()
        del managed[name]
    save_state(state, managed)
    print('FRONTEND_HISTORY_KEPT={} EXPIRED={}'.format(len(keep), len(expired)))


def exchange(left, right):
    """使用 Linux 原子交换，避免先移走旧目录导致短暂空站。文件系统不支持时保持原目录。"""
    if left.resolve() != left or right.resolve() != right or not left.is_dir() or not right.is_dir():
        raise ValueError('前端切换目录无效')
    libc = ctypes.CDLL(None, use_errno=True)
    # AT_FDCWD 与 RENAME_EXCHANGE。两个目录必须位于同一文件系统。
    if libc.renameat2(-100, os.fsencode(str(left)), -100, os.fsencode(str(right)), 2) != 0:
        code = ctypes.get_errno()
        raise OSError(code, os.strerror(code))


def switch_frontend(root, release, previous, conf):
    """校验新包、在线目录及上一份有效回退，配置可用后再交换目录。"""
    live = root / 'frontend'
    incoming = release / 'frontend-next'
    before = release / 'frontend-before'
    if before.exists() or before.is_symlink():
        raise ValueError('前端回退目录已存在')
    stage_history(root, [incoming, live] + previous[:1])
    apply_config(conf, release)
    exchange(live, incoming)
    try:
        incoming.rename(before)
    except Exception:
        exchange(live, incoming)
        raise


def previous_frontend(release):
    """从本次发布以前有成功标记且保留前端的回退材料中，获取再上一版的干净目录。"""
    for path in sorted(release.parent.glob('release-*'), reverse=True):
        if path.name >= release.name or not re.fullmatch(r'release-[0-9]{8}-[0-9]{6}', path.name):
            continue
        marker = path / 'release-success.json'
        if path.is_symlink() or not marker.is_file() or marker.is_symlink():
            continue
        record = json.loads(marker.read_text(encoding='utf-8'))
        if (record.get('releaseId') == path.name[8:] and record.get('target') in ('frontend', 'full')
                and record.get('remaining', record['target']) in ('frontend', 'full')):
            return [path / 'frontend-before']
    return []


if __name__ == '__main__':
    project = Path('/www/personal-blog')
    phase, stamp = sys.argv[1:]
    if not re.fullmatch(r'[0-9]{8}-[0-9]{6}', stamp):
        raise ValueError('无效的前端发布标识')
    folder = project / 'backups' / ('release-' + stamp)
    if phase == 'switch':
        switch_frontend(project, folder, previous_frontend(folder), Path('/etc/nginx/conf.d/personal-blog.conf'))
    elif phase == 'finish':
        finish_history(project, [project / 'frontend', folder / 'frontend-before'] + previous_frontend(folder))
    else:
        raise ValueError('未知静态资源操作')
