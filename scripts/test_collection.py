"""Test the hosted backup client with in-memory HTTP responses only."""
from email.message import Message
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

import collect_backup as client


class CollectionTests(unittest.TestCase):
    revision = 'c' * 40
    encrypted = b'age-encryption.org/v1\n' + b'example' * 20000

    def response(self, data):
        reply = io.BytesIO(data)
        reply.headers = Message()
        reply.status = 200
        reply.headers['X-Archive-Revision'] = self.revision
        reply.headers['X-Archive-SHA256'] = hashlib.sha256(self.encrypted).hexdigest()
        reply.headers['Content-Type'] = 'application/octet-stream'
        reply.headers['Content-Length'] = str(len(self.encrypted))
        return reply

    def test_only_complete_archive_published(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder) / 'aegentix.dump.age'
            for data, revision in [(self.encrypted, 'd' * 40), (self.encrypted[:-3], self.revision),
                                   (self.encrypted[:-1] + b'?', self.revision), (b'error', self.revision)]:
                with self.assertRaises(client.CollectionError):
                    client.save(self.response(data), archive, revision)
                self.assertEqual(list(Path(folder).iterdir()), [])
            response = self.response(self.encrypted)
            response.headers['X-Missing-Settings'] = 'OIDC_CLIENT_ID,untrusted text,RESEND_API_KEY'
            with patch('sys.stdout', new_callable=io.StringIO) as log:
                client.save(response, archive, self.revision)
                self.assertIn('OIDC_CLIENT_ID, RESEND_API_KEY', log.getvalue())
                self.assertNotIn('untrusted text', log.getvalue())
            self.assertEqual(archive.read_bytes(), self.encrypted)

    def test_deployment_check_before_short_lived_identity(self):
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {
                'GITHUB_SHA': self.revision, 'GITHUB_REPOSITORY_ID': '1341739055', 'GITHUB_REF': 'refs/heads/main',
                'ACTIONS_ID_TOKEN_REQUEST_URL': 'https://runner.actions.githubusercontent.com/identity?api-version=2',
                'ACTIONS_ID_TOKEN_REQUEST_TOKEN': 'fixture', 'RUNNER_TEMP': folder}):
            service = Mock()
            service.open.side_effect = [io.BytesIO(b'{"status":"ok","revision":"old"}'),
                io.BytesIO(json.dumps({'status': 'ok', 'revision': self.revision}).encode()),
                io.BytesIO(b'{"value":"job-identity"}'), self.response(self.encrypted)]
            with patch.object(client, 'build_opener', return_value=service), patch.object(client.time, 'sleep'):
                client.main()
            old, current, issuer, export = [call.args[0] for call in service.open.call_args_list]
            self.assertIsNone(old.get_header('Authorization'))
            self.assertIsNone(current.get_header('Authorization'))
            self.assertEqual(parse_qs(urlsplit(issuer.full_url).query)['audience'], [client.AUDIENCE])
            self.assertEqual(issuer.get_header('Authorization'), 'Bearer fixture')
            self.assertEqual(export.get_header('Authorization'), 'Bearer job-identity')
            self.assertEqual(export.get_method(), 'POST')
            self.assertEqual(export.full_url, client.AUDIENCE)
            self.assertEqual((Path(folder) / 'aegentix.dump.age').read_bytes(), self.encrypted)

    def test_only_github_identity_service_receives_runner_token(self):
        service = Mock()
        with patch.dict(os.environ, {'ACTIONS_ID_TOKEN_REQUEST_URL': 'https://other.example/identity'}):
            with self.assertRaises(client.CollectionError):
                client.workflow_identity(service)
        service.open.assert_not_called()
