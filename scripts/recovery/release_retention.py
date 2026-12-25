"""成功发布后按端保留两次有效回退。也可从标准输入独立运行 --preview 检查现存目录。"""
import json
import os
from pathlib import Path
import re
import shutil
import sys


TARGETS = {'frontend': ('frontend',), 'backend': ('backend',), 'full': ('frontend', 'backend')}
MARKER = 'release-success.json'
FRONT = {'frontend-before', 'frontend-current', 'frontend.nginx.before-release.conf'}
BACK = {'backend-before', 'backend.env.before-release', 'mongodb-before',
        'personal-blog.nginx.before-release.conf', 'uploads-before',
        'uploads-private-before', 'work-journal-private-before'}


def nonempty(path):
    return path.is_file() and not path.is_symlink() and path.stat().st_size > 0


def complete(path, targets):
    """只承认可供回滚的目录。缺材料、链接和混入的未知文件须保留原状，不能占有效名额。"""
    allowed = {MARKER}
    if 'frontend' in targets:
        allowed.update(FRONT)
        front = path / 'frontend-before'
        assets = front / 'assets'
        if not nonempty(front / 'index.html') or not assets.is_dir() or assets.is_symlink():
            return False
        html = (front / 'index.html').read_text(encoding='utf-8')
        refs = re.findall(r'(?:src|href)="(/assets/[^" ]+\.(?:js|css))"', html)
        if not refs or not all(nonempty(front / ref[1:]) for ref in refs):
            return False
    if 'backend' in targets:
        allowed.update(BACK)
        back = path / 'backend-before'
        db = path / 'mongodb-before' / 'personal_fullstack_blog'
        files = ['package.json', 'ecosystem.config.cjs', '.env', 'src/server.js', 'node_modules/express/package.json']
        if not all(nonempty(back / name) for name in files):
            return False
        if db.is_symlink() or not all(nonempty(db / name) for name in ['articles.bson', 'users.bson']):
            return False
        if not all(nonempty(path / name) for name in ['backend.env.before-release', 'personal-blog.nginx.before-release.conf']):
            return False
    return all(child.name in allowed and not child.is_symlink() and not os.path.ismount(str(child))
               for child in path.iterdir())


def rollback_targets(path):
    """兼容早期成功标记。完整发布只有一端过期时，remaining 记录实际可用端。"""
    if not re.fullmatch(r'release-[0-9]{8}-[0-9]{6}', path.name) or path.is_symlink() or not path.is_dir():
        return ()
    marker = path / MARKER
    if not nonempty(marker):
        return ()
    try:
        data = json.loads(marker.read_text(encoding='utf-8'))
        if not isinstance(data, dict) or data.get('releaseId') != path.name[8:]:
            return ()
        original = data.get('target')
        targets = TARGETS[data.get('remaining', original)]
        if not set(targets).issubset(TARGETS[original]) or not complete(path, targets):
            return ()
        return targets
    except (OSError, ValueError, TypeError, KeyError):
        return ()


def save_marker(path, record):
    temporary = path / (MARKER + '.tmp')
    with temporary.open('x', encoding='utf-8') as stream:
        json.dump(record, stream)
    temporary.replace(path / MARKER)


def prune(root, apply=False):
    """只清理各端第三份及更早的有效副本。缺少完整标记的目录只报告，默认不写入。"""
    if not root.is_absolute() or root.resolve() != root:
        raise ValueError('备份根路径不可信')
    counts = {'frontend': 0, 'backend': 0}
    for path in sorted(root.glob('release-*'), reverse=True):
        targets = rollback_targets(path)
        if not targets:
            print('REVIEW_ROLLBACK=' + path.name)
            continue
        for side in targets:
            counts[side] += 1
        keep = [side for side in targets if counts[side] <= 2]
        if len(keep) == len(targets):
            print('KEEP_ROLLBACK=' + path.name + ' ' + ','.join(keep))
            continue
        expired = [side for side in targets if side not in keep]
        print(('EXPIRE_ROLLBACK=' if apply else 'CANDIDATE=') + path.name + ' ' + ','.join(expired))
        if not apply:
            continue
        if path.resolve().parent != root or os.path.ismount(str(path)) or rollback_targets(path) != targets:
            raise RuntimeError('回退材料在核对期间发生变化')
        if not keep:
            shutil.rmtree(str(path))
            continue
        # 按端淘汰，后端和对应的数据库、配置、上传备份作为一组。
        record = json.loads((path / MARKER).read_text(encoding='utf-8'))
        record['remaining'] = keep[0]
        for child in path.iterdir():
            if child.name in (FRONT if 'frontend' in expired else BACK):
                if child.is_dir():
                    shutil.rmtree(str(child))
                else:
                    child.unlink()
        save_marker(path, record)


def rotate(root, release_id, target):
    """检查本次恢复材料，登记成功后轮转。拒绝时间倒置的发布，避免误删当前回退目录。"""
    if not re.fullmatch(r'[0-9]{8}-[0-9]{6}', release_id) or target not in TARGETS or root.resolve() != root:
        raise ValueError('程序回退目录或发布标识无效')
    current = root / ('release-' + release_id)
    if current.resolve() != current or not current.is_dir() or not complete(current, TARGETS[target]):
        raise ValueError('本次回退材料不完整，已保留历史副本')
    if any(p.name > current.name and rollback_targets(p) for p in root.glob('release-*')):
        raise ValueError('检测到更新的发布记录，停止轮转')
    if not (current / MARKER).exists():
        save_marker(current, {'releaseId': release_id, 'target': target})
    if rollback_targets(current) != TARGETS[target]:
        raise ValueError('成功标记与本次目标不符')
    prune(root, apply=True)


if __name__ == '__main__':
    import fcntl
    root = Path('/www/personal-blog/backups')
    if sys.argv[1:] == ['--preview']:
        prune(root)
    else:
        with (root / '.release-retention.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            rotate(root, *sys.argv[1:])
