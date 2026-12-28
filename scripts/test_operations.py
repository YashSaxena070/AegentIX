"""Offline checks for the release tooling. No calls to providers or live databases."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import backup
import check_production as health
import rollback


class BackupTests(unittest.TestCase):
    def test_guardrails(self):
        for url in ('postgresql://test@db.example.com/ci_restore', 'postgresql://test@127.0.0.1/production',
                    'postgresql://test@localhost/ci_restore?host=example.org', 'postgresql://test@localhost/../ci_restore'):
            with self.assertRaises(backup.BackupError):
                backup.environment(url, restore=True)
        with self.assertRaises(backup.BackupError):
            backup.environment('postgresql://test@db.example.com/production?sslmode=disable')
        with patch.dict(os.environ, {'PGHOSTADDR': 'unrelated', 'RESEND_API_KEY': 'unrelated'}):
            env = backup.environment('postgresql+psycopg://test:p%40ss@ep-test-pooler.us.neon.tech/db?sslmode=require')
        self.assertEqual(env['PGHOST'], 'ep-test.us.neon.tech')
        self.assertEqual(env['PGPASSWORD'], 'p@ss')
        self.assertIn('default_transaction_read_only=on', env['PGOPTIONS'])
        self.assertNotIn('PGHOSTADDR', env)
        self.assertNotIn('RESEND_API_KEY', env)


class HealthTests(unittest.TestCase):
    sha = 'a' * 40

    def get(self, url, *, cors=False, preflight=False, status=200):
        if url == health.API + '/api/health':
            self.assertTrue(cors)
            return {'x-request-id': 'test', 'cache-control': 'no-store'}, json.dumps(
                {'status': 'ok', 'llm_configured': True, 'revision': self.sha}).encode()
        if url == health.WEB + '/revision.json':
            return {}, json.dumps({'revision': self.sha}).encode()
        if url in (health.WEB + '/', health.WEB + '/login'):
            return {'content-security-policy': 'connect-src ' + health.API, 'referrer-policy': 'no-referrer'}, (
                b'<div id="root"></div><script type="module" src="/assets/test.js"></script>'
                b'<link rel="stylesheet" href="/assets/test.css">')
        if url.endswith('.js'):
            return {'content-type': 'application/javascript'}, health.API.encode() + b' ' * 1024
        if url.endswith('.css'):
            return {'content-type': 'text/css'}, b' ' * 1024
        if url.endswith('/auth/me'):
            self.assertTrue(cors)
            if preflight:
                return {'access-control-allow-headers': 'Authorization,Content-Type'}, b'OK'
            self.assertEqual(status, 401)
            return {}, b'{}'
        self.assertEqual(url, health.API + '/api/auth/options')
        return {}, b'{"email_recovery": true, "sso": false}'

    def test_release_and_mismatch(self):
        with patch.object(health, 'get', self.get):
            health.check(self.sha)
            with self.assertRaises(health.Unready):
                health.check('b' * 40)

    def test_bad_asset(self):
        def stale(url, **kwargs):
            if url.endswith('test.js'):
                return {'content-type': 'text/html'}, b'fallback'
            return self.get(url, **kwargs)
        with patch.object(health, 'get', stale), self.assertRaises(health.Unready):
            health.check()


class RollbackTests(unittest.TestCase):
    @patch.dict(os.environ, {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}, clear=True)
    def test_rollback_preserves_worktree_migrations_and_automation(self):
        git = rollback.git
        origin = os.getcwd()
        with tempfile.TemporaryDirectory() as folder:
            os.chdir(folder)
            try:
                git('init', '-q', '-b', 'main')
                git('config', 'user.name', 'Rollback test')
                git('config', 'user.email', 'test@example.com')
                git('config', 'commit.gpgsign', 'false')
                git('config', 'core.hooksPath', '.disabled-hooks')
                def commit(label):
                    git('add', '.')
                    git('commit', '-qm', label)
                    return git('rev-parse', 'HEAD')
                for path in rollback.APP_PATHS:
                    file = Path(path) / 'test.txt' if path in ('backend/app', 'frontend') else Path(path)
                    file.parent.mkdir(parents=True, exist_ok=True)
                    file.write_text('good')
                legacy = commit('legacy')
                migration = Path('backend/alembic/versions/0006_production_controls.py')
                migration.parent.mkdir(parents=True)
                migration.write_text('safe')
                suite = Path('backend/tests/test_release.py')
                suite.parent.mkdir()
                suite.write_text('original tests')
                earlier = commit('known good')
                suite.write_text('updated tests')
                Path('backend/app/archive.py').write_text('archive library')
                Path('frontend/test.txt').write_text('new')
                Path('runbook.md').write_text('keep this')
                current = commit('release')
                Path('frontend/test.txt').write_text('local work')
                git('add', 'frontend/test.txt')
                candidate = rollback.prepare(current, earlier)
                self.assertEqual(git('rev-parse', candidate + '^'), current)
                self.assertEqual(git('show', candidate + ':frontend/test.txt'), 'good')
                self.assertEqual(git('show', candidate + ':runbook.md'), 'keep this')
                self.assertEqual(git('show', candidate + ':backend/tests/test_release.py'), 'original tests')
                self.assertEqual(git('show', candidate + ':backend/app/archive.py'), 'archive library')
                self.assertEqual(git('show', ':frontend/test.txt'), 'local work')
                self.assertEqual(Path('frontend/test.txt').read_text(), 'local work')
                self.assertEqual(git('rev-parse', 'HEAD'), current)
                with self.assertRaises(ValueError):
                    rollback.prepare(current, legacy)
                with self.assertRaises(ValueError):
                    rollback.prepare(earlier, current)
                migration.write_text('incompatible migration')
                newer = commit('migration change')
                with self.assertRaises(ValueError):
                    rollback.prepare(newer, earlier)
            finally:
                os.chdir(origin)
