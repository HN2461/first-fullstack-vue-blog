"""独立验证发布模板和备份轮转。所有可写文件位于临时目录，无需服务器配置。"""
import ast
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts' / 'recovery'))
import frontend_assets as assets
import release_retention as retention
import snapshot


class RecoveryTest(unittest.TestCase):
    def test_latest_two_verified_points_including_same_day(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(snapshot, 'STORE', Path(temp).resolve()):
            points = []
            for stamp in ('20261220T201527Z', '20261221T201527Z', '20261221T231527Z'):
                point = snapshot.STORE / ('point-' + stamp)
                point.mkdir()
                (point / 'data.tar.gz').write_bytes(b'test')
                (point / 'data.cms').write_bytes(b'test')
                for marker in ('sha256', 'sealed.sha256'):
                    (point / marker).write_text(snapshot.digest(point / 'data.tar.gz'))
                (point / 'verified.json').write_text(json.dumps({'point': point.name}))
                points.append(point)
            old, prior, current = points
            (snapshot.STORE / 'latest-sealed').write_text(current.name)
            snapshot.expire_points(False)
            self.assertTrue(old.exists() and (prior / 'data.cms').exists())
            (prior / 'data.tar.gz').write_bytes(b'incomplete')
            with self.assertRaises(ValueError):
                snapshot.expire_points(True)
            self.assertTrue(old.exists())
            (prior / 'data.tar.gz').write_bytes(b'test')
            snapshot.expire_points(True)
            snapshot.expire_points(True)
            self.assertFalse(old.exists() or (prior / 'data.cms').exists())
            self.assertTrue((prior / 'data.tar.gz').exists() and (current / 'data.cms').exists())


class RotationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()

    def make(self, index, target='full', mark=True):
        release = '20261222-1200%02d' % index
        path = self.root / ('release-' + release)
        files = {}
        if target != 'backend':
            files['frontend-before/index.html'] = '<script src="/assets/app.js"></script>'
            files['frontend-before/assets/app.js'] = 'ok'
        if target != 'frontend':
            for item in ['.env', 'src/server.js', 'node_modules/express/package.json',
                         'ecosystem.config.cjs', 'package.json']:
                files['backend-before/' + item] = 'ok'
            for name in ['users', 'articles']:
                files['mongodb-before/personal_fullstack_blog/' + name + '.bson'] = 'ok'
            files['personal-blog.nginx.before-release.conf'] = 'ok'
            files['backend.env.before-release'] = 'ok'
        for name, value in files.items():
            (path / name).parent.mkdir(parents=True, exist_ok=True)
            (path / name).write_text(value, encoding='utf-8')
        if mark:
            retention.rotate(self.root, release, target)
        return path

    def test_mixed_releases_count_each_side_separately(self):
        first = self.make(1)
        second = self.make(2)
        self.make(3, 'frontend')
        self.make(4, 'frontend')
        for path in [first, second]:
            self.assertEqual(retention.rollback_targets(path), ('backend',))
            self.assertTrue((path / 'mongodb-before').is_dir())
            self.assertFalse((path / 'frontend-before').exists())
        self.make(5, 'backend')
        self.assertFalse(first.exists())
        self.make(6)
        self.assertFalse(second.exists())
        self.assertEqual(len(list(self.root.iterdir())), 3)

    def test_backend_expires_without_removing_frontend(self):
        first = self.make(1)
        self.make(2, 'backend')
        self.make(3, 'backend')
        self.assertEqual(retention.rollback_targets(first), ('frontend',))
        self.assertFalse((first / 'mongodb-before').exists())

    def test_broken_unknown_unmarked_and_preview(self):
        unknown = self.make(1)
        (unknown / 'manual-backup').mkdir()
        old = self.make(2)
        bad = self.make(3, mark=False)
        (bad / 'frontend-before/assets/app.js').unlink()
        with self.assertRaises(ValueError):
            retention.rotate(self.root, bad.name[8:], 'full')
        self.assertFalse((bad / retention.MARKER).exists())
        self.make(4)
        self.assertTrue(old.exists())
        newest = self.make(5, mark=False)
        (newest / retention.MARKER).write_text(json.dumps({'releaseId': newest.name[8:], 'target': 'full'}))
        retention.prune(self.root)
        self.assertTrue(old.exists())
        retention.prune(self.root, apply=True)
        self.assertFalse(old.exists())
        self.assertTrue(unknown.exists() and bad.exists())
        with self.assertRaises(ValueError):
            retention.rotate(self.root, unknown.name[8:], 'full')


def render(target, directory=ROOT, **flags):
    env = dict(DEPLOY_TARGET=target, DEPLOY_HOST='example.invalid', DEPLOY_USER='test',
               DEPLOY_PASSWORD='test', DEPLOY_PROJECT_ROOT=str(directory), DEPLOY_RELEASE_ID='20261222-120000',
               DEPLOY_HASHES=json.dumps({'frontend-dist': 'a' * 64, 'backend-release': 'b' * 64}), **flags)
    with patch.dict(os.environ, env, clear=False):
        return runpy.run_path(str(ROOT / 'scripts/deploy_remote.py'))


class FrontendAssetsTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.conf = self.root / 'site.conf'
        self.original = ('    root /www/personal-blog/frontend;\n'
                         '    add_header Strict-Transport-Security "max-age=31536000" always;\n'
                         '    location / {\n        try_files $uri $uri/ /index.html;\n    }\n'
                         '    location = /builtin-media.json { return 404; }\n')
        self.conf.write_text(self.original, encoding='utf-8')
        self.live = self.root / 'frontend'
        self.history = self.root / 'runtime/frontend-history/assets'
        self.build(self.live, 0)

    def build(self, front, version):
        directory = front / 'assets'
        directory.mkdir(parents=True)
        (front / 'index.html').write_text('<script src="/assets/index-%08d.js"></script>' % version)
        (front / 'builtin-media.json').write_text('private')
        (directory / ('index-%08d.js' % version)).write_text('entry' + str(version))
        (directory / ('MemoPage-%08d.js' % version)).write_text('page' + str(version))
        (directory / 'shared-12345678.css').write_text('style')
        (directory / 'worker-abcdefgh.js').write_text('worker')

    def prepare(self, version):
        release = self.root / ('backups/release-20261226-1000%02d' % version)
        self.build(release / 'frontend-next', version)
        return release

    @staticmethod
    def simulate_exchange(left, right):
        # 在 Windows 临时目录模拟 Linux 的交换结果，不写入真实站点。
        temp = left.with_name('holding')
        left.rename(temp)
        right.rename(left)
        temp.rename(right)

    def test_four_releases_keep_two_previous_versions_and_no_private_files(self):
        with patch.object(assets, 'exchange', self.simulate_exchange), patch.object(subprocess, 'check_call') as service:
            for version in range(1, 5):
                release = self.prepare(version)
                prior = assets.previous_frontend(release)
                assets.switch_frontend(self.root, release, prior, self.conf)
                self.assertIn('index-%08d.js' % version, (self.live / 'index.html').read_text())
                self.assertFalse((self.live / ('assets/MemoPage-%08d.js' % (version - 1))).exists())
                if version >= 3:
                    self.assertTrue((self.history / ('MemoPage-%08d.js' % (version - 3))).exists())
                assets.finish_history(self.root, [self.live, release / 'frontend-before'] + prior)
                retention.rotate(release.parent, release.name[8:], 'frontend')
                self.assertEqual(len(list(self.history.glob('MemoPage-*.js'))), min(version + 1, 3))
                self.assertFalse((self.history / 'builtin-media.json').exists())
                self.assertTrue((self.history / 'worker-abcdefgh.js').exists())
                for age in range(min(version, 2) + 1):
                    self.assertEqual((self.history / ('MemoPage-%08d.js' % (version - age))).read_text(),
                                     'page' + str(version - age))
            self.assertEqual(service.call_count, 2)
            self.assertEqual(len(list(release.parent.glob('release-*'))), 2)
            content = self.conf.read_text(encoding='utf-8')
            self.assertEqual(assets.static_config(content), content)
            self.assertEqual(content.replace(assets.STATIC_BLOCK, ''), self.original)
            self.assertIn('try_files $uri =404;', content)
            self.assertIn('expires -1;', content)
            self.assertNotIn('/backups', content)

    def test_conflicting_files_and_unverified_material_are_rejected(self):
        release = self.prepare(1)
        new = release / 'frontend-next'
        self.assertEqual(assets.previous_frontend(self.prepare(2)), [])
        (new / 'assets/shared-12345678.css').write_text('changed')
        with self.assertRaises(ValueError):
            assets.stage_history(self.root, [self.live, new])
        (new / 'assets/shared-12345678.css').write_text('style')
        (new / 'assets/secret.json').write_text('not public')
        with self.assertRaises(ValueError):
            assets.stage_history(self.root, [new])
        (new / 'assets/secret.json').unlink()
        assets.stage_history(self.root, [self.live, new])
        (self.history / 'unknown.txt').write_text('do not remove')
        with self.assertRaises(ValueError):
            assets.stage_history(self.root, [new])
        self.assertTrue((self.history / 'unknown.txt').exists())
        (new / 'assets/index-00000001.js').unlink()
        with self.assertRaises(ValueError):
            assets.public_files(new)

    def test_config_failure_keeps_original_site_and_blocks_switch(self):
        release = self.prepare(1)
        with self.assertRaises(ValueError):
            assets.static_config(self.original + '    location /assets/ { }\n')
        with patch.object(assets, 'exchange') as exchange, patch.object(
                subprocess, 'check_call', side_effect=[RuntimeError('nginx -t'), None, None]):
            with self.assertRaises(RuntimeError):
                assets.switch_frontend(self.root, release, [], self.conf)
            exchange.assert_not_called()
        self.assertEqual(self.conf.read_text(encoding='utf-8'), self.original)
        self.assertTrue((self.live / 'assets/index-00000000.js').exists())


class ScriptTest(unittest.TestCase):
    def test_templates(self):
        bash = shutil.which('bash')
        if os.name == 'nt':
            bash = str(Path(shutil.which('git')).parents[1] / 'bin/bash.exe')
        for target in ('frontend', 'backend', 'full'):
            cfg = render(target)
            self.assertEqual(len(cfg['packages']), 2 if target == 'full' else 1)
            self.assertNotIn('npm run question-bank:seed:apply', cfg['script'])
            self.assertNotIn('frontend-current', cfg['script'])
            self.assertLess(cfg['script'].index('sha256sum -c'), cfg['script'].index('mongodump --uri'))
            self.assertLess(cfg['script'].index('npm install --omit=dev'), cfg['script'].index('mv /www/personal-blog/backend '))
            self.assertIn('PUBLISH_BACKEND=' + str(int(target != 'frontend')), cfg['script'])
            self.assertIn('PUBLISH_FRONTEND=' + str(int(target != 'backend')), cfg['script'])
            for shell in [cfg['script'], cfg['finalize']]:
                self.assertNotRegex(shell, r'__[A-Z_]+__')
                subprocess.run([bash, '-n'], input=shell, encoding='utf-8', check=True)
                for name, source in re.findall(r"<<'(PY|ROTATE|ASSETS)'\n(.*?)\n\1\n", shell, re.S):
                    ast.parse(source, filename=name, feature_version=(3, 6))
        special = render('backend', DEPLOY_RUN_DATABASE_TASKS='1', DEPLOY_RUN_FEEDBACK_MIGRATION='1')
        self.assertIn('npm run question-bank:seed:apply', special['script'])
        self.assertIn('initializeFeedback.js --verify', special['script'])

    def test_builtin_manifest_is_internal_across_releases(self):
        # 首次上线与后续发布复用同一段隔离规则，重复写入会使 Nginx 拒绝重载。
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'site.conf'
            public = '    location / { try_files $uri $uri/ /index.html; }\n'
            path.write_text(public + '    location /api/ {\n    }\n', encoding='utf-8')
            previous = None
            for target in ('full', 'backend'):
                source = render(target)['nginx_setup'].split("<<'PY'\n", 1)[1].split('\nPY\n', 1)[0]
                source = source.replace("'/etc/nginx/conf.d/personal-blog.conf'", repr(str(path)))
                exec(compile(source, 'nginx', 'exec'), {})
                content = path.read_text(encoding='utf-8')
                self.assertIn(public, content)
                self.assertEqual(content.count('location = /builtin-media.json { return 404; }'), 1)
                self.assertIn('location ^~ /uploads/vault/ { return 404; }', content)
                if previous is not None:
                    self.assertEqual(content, previous)
                previous = content
            self.assertNotIn('/etc/nginx/', render('frontend')['nginx_setup'])

    def test_commit_metadata_keeps_only_verified_sides(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp) / 'runtime'
            for target, commit, expected in [('full', 'a' * 40, ('a', 'a')),
                                             ('frontend', 'b' * 40, ('b', 'a')),
                                             ('backend', '', ('b', None))]:
                script = render(target, DEPLOY_VERIFIED_COMMIT=commit)['finalize']
                source = script.split("<<'PY'\n", 1)[1].split('\nPY\n', 1)[0]
                source = source.replace("'/www/personal-blog/runtime'", repr(str(directory)))
                with patch.dict(os.environ, RELEASE_COMMIT=commit, RELEASE_ID='20261222-120000', RELEASE_TARGET=target):
                    exec(compile(source, 'metadata', 'exec'), {})
                values = json.loads((directory / 'release-meta.json').read_text())
                for side, letter in zip(['frontend', 'backend'], expected):
                    self.assertEqual(values.get(side + 'Commit'), letter * 40 if letter else None)

    def test_health_and_home_are_checked_before_recording(self):
        with tempfile.TemporaryDirectory() as temp:
            work = Path(temp)
            (work / 'release').mkdir()
            index = b'<script type="module" src="/assets/index-ABCDEFGH.js"></script>'
            sample = {'/assets/index-ABCDEFGH.js': b'entry', '/assets/MemoPage-abc12345.js': b'page',
                      '/assets/MemoPage-abc12345.css': b'css'}
            previous = {'/assets/MemoPage-efg12345.js': b'old-js', '/assets/MemoPage-efg12345.css': b'old-css'}
            with ZipFile(work / 'release/frontend-dist.zip', 'w') as archive:
                archive.writestr('index.html', index)
                for name, contents in sample.items():
                    archive.writestr(name[1:], contents)
            cfg = render('full')
            verify = cfg['verify_site']
            responses = {'/api/health': b'{"data":{"service":"personal-fullstack-blog-api","status":"ok"}}',
                         '/api/ready': b'{"data":{"status":"ready"}}', '/': index, '/console/articles': index,
                         **sample, **previous}
            content_types = {name: 'text/css' if name.endswith('.css') else 'application/javascript'
                             for name in [*sample, *previous]}

            class Reply:
                status = 200

                def __init__(self, request, timeout):
                    self.url = request.full_url
                    self.path = request.selector
                    if self.path.startswith('/assets/missing-') and self.path not in responses:
                        raise HTTPError(self.url, 404, 'missing', {}, None)
                    self.headers = {'Content-Type': content_types.get(self.path, 'text/html'),
                                    'Cache-Control': 'max-age=31536000' if self.path in content_types else 'no-cache'}

                def __enter__(self):
                    return self

                def __exit__(self, *args):
                    pass

                def read(self, size):
                    return responses[self.path]

            with patch.dict(verify.__globals__, urlopen=Reply, packages=[(work / 'release/frontend-dist.zip',)]):
                verify(previous)
                # 即使首页和 API 正常，任一新旧分块错误都不能登记成功。
                for path in [*sample, *previous, '/console/articles']:
                    with patch.dict(responses, {path: b'wrong'}), self.assertRaises(ValueError):
                        verify(previous)
                with patch.dict(content_types, {'/assets/MemoPage-abc12345.js': 'text/html'}), self.assertRaises(ValueError):
                    verify(previous)
                with patch.dict(responses, {'/assets/missing-20261222-120000.js': index}), self.assertRaises(ValueError):
                    verify(previous)
                responses['/'] = b'old'
                with self.assertRaises(ValueError):
                    verify()
                responses['/api/health'] = b'<html>'
                with self.assertRaises(ValueError):
                    verify()


if __name__ == '__main__':
    unittest.main()
