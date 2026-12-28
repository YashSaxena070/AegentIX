"""A single fixed export for the production repository's signed daily backup workflow."""
import hashlib
import logging
import re
import tempfile
import threading
import time
from functools import lru_cache
from pathlib import Path

import httpx
import jwt
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask

from app import archive, limits, operations
from app.config import settings

router = APIRouter(include_in_schema=False)
log = logging.getLogger('aegentix.backup')
ORIGIN = 'https://aegentix-ygbu.onrender.com'
PATH = '/operations/backup'
AUDIENCE = ORIGIN + '/api' + PATH
REPOSITORY = 'YashSaxena070/AegentIX'
WORKFLOW = REPOSITORY + '/.github/workflows/backup.yml@refs/heads/main'
ISSUER = 'https://token.actions.githubusercontent.com'
RECIPIENT = Path(__file__).resolve().parents[2] / 'backup-recipient.txt'
_key_lock = threading.Lock()


def hosted() -> bool:
    # A checkout, fork, preview or self-hosted instance must never trust the production workflow.
    return bool(settings.ACTIONS_BACKUP_ENABLED and settings.RENDER and settings.is_production
                and settings.RENDER_GIT_REPO_SLUG.lower() == REPOSITORY.lower()
                and settings.RENDER_GIT_BRANCH == 'main' and settings.RENDER_EXTERNAL_URL.rstrip('/') == ORIGIN
                and settings.PUBLIC_API_URL.rstrip('/') == ORIGIN
                and re.fullmatch('[0-9a-f]{40}', settings.RENDER_GIT_COMMIT))


@lru_cache(maxsize=2)
def _signing_keys(interval: int):
    # Fetch only the issuer's fixed endpoint. Unknown key IDs never trigger extra network lookups.
    try:
        response = httpx.get(ISSUER + '/.well-known/jwks', timeout=5, follow_redirects=False)
        keys = jwt.PyJWKSet.from_dict(response.raise_for_status().json()).keys
        return {key.key_id: key.key for key in keys if key.algorithm_name == 'RS256'
                and key.key_id and key.public_key_use in (None, 'sig')}
    except (httpx.HTTPError, jwt.PyJWTError, ValueError, TypeError, AttributeError, KeyError):
        return {}


def verified_run(token: str) -> str:
    denied = HTTPException(403, 'A signed production backup job is required.')
    try:
        if len(token) > 12000 or token.count('.') != 2:
            raise denied
        header = jwt.get_unverified_header(token)
        if header.get('alg') != 'RS256' or not isinstance(header.get('kid'), str):
            raise denied
        with _key_lock:
            keys = _signing_keys(int(time.monotonic()) // 60)
        if not keys:
            raise HTTPException(503, 'Workflow identity verification is temporarily unavailable.')
        claims = jwt.decode(token, keys[header['kid']], algorithms=['RS256'], issuer=ISSUER,
            audience=AUDIENCE, leeway=10, options={'strict_aud': True,
            'require': ['exp', 'iat', 'nbf', 'sub', 'jti', 'run_id', 'run_attempt']})
        expected = {'repository': REPOSITORY, 'repository_id': '1341739055', 'repository_owner_id': '140833308',
                    'repository_visibility': 'private', 'runner_environment': 'github-hosted',
                    'ref': 'refs/heads/main', 'ref_type': 'branch', 'workflow_ref': WORKFLOW,
                    'sha': settings.RENDER_GIT_COMMIT, 'workflow_sha': settings.RENDER_GIT_COMMIT}
        if any(claims.get(key) != value for key, value in expected.items()):
            raise denied
        if claims.get('job_workflow_ref', WORKFLOW) != WORKFLOW or claims.get('event_name') not in (
                'push', 'schedule', 'workflow_dispatch'):
            raise denied
        if time.time() - int(claims['iat']) > 300:
            raise denied
        if any(not re.fullmatch('[0-9]{1,24}', claims[key]) for key in ('run_id', 'run_attempt')):
            raise denied
        return claims['run_id'] + '/' + claims['run_attempt']
    except (jwt.PyJWTError, ValueError, KeyError, AttributeError, TypeError, OverflowError):
        raise denied from None


@router.post(PATH)
def encrypted_backup(request: Request):
    if not hosted():
        raise HTTPException(404, 'Not found')
    scheme, _, token = request.headers.get('authorization', '').partition(' ')
    if scheme.lower() != 'bearer' or not token or request.url.query or request.headers.get('range'):
        raise HTTPException(403, 'A signed production backup job is required.')
    run = verified_run(token)
    limits.take('backup:job:' + run, (1, 3600), 'This backup job already ran.')
    limits.take('backup:exports', (3, 3600), 'Backup frequency limit reached.')
    directory = tempfile.TemporaryDirectory(prefix='aegentix-backup-')
    try:
        # The requester cannot supply SQL, a database URL, file paths or a decryption recipient.
        recipient = archive.Recipient.from_str(RECIPIENT.read_text(encoding='ascii').strip())
        ephemeral = archive.Identity.generate()
        path = Path(directory.name) / 'aegentix.dump.age'
        archive.create(path, settings.DATABASE_URL, [recipient, ephemeral.to_public()])
        archive.verify(path, ephemeral)
        with path.open('rb') as stream:
            digest = hashlib.file_digest(stream, 'sha256').hexdigest()
        log.info('backup_verified')
        return FileResponse(path, media_type='application/octet-stream', filename=path.name,
            headers={'X-Archive-SHA256': digest, 'X-Archive-Revision': settings.RENDER_GIT_COMMIT,
                     'X-Missing-Settings': ','.join(settings.missing_integration_settings) or 'none'},
            background=BackgroundTask(directory.cleanup))
    except Exception as exc:
        directory.cleanup()
        operations.report_exception('backup.export', exc)
        raise HTTPException(503, 'Could not create a verified backup.') from None
