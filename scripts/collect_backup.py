"""Fetch only a verified, offline-key-encrypted archive using GitHub Actions workload identity."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener

from check_production import NoRedirect

API = 'https://aegentix-ygbu.onrender.com'
AUDIENCE = API + '/api/operations/backup'
INTEGRATION_SETTINGS = {'APP_URL', 'OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET',
                        'RESEND_API_KEY', 'RECOVERY_FROM', 'OPS_ALERT_EMAIL'}


class CollectionError(Exception):
    pass


def wait_for_deployment(client, revision):
    for _ in range(40):
        try:
            with client.open(Request(API + '/api/health', headers={'Cache-Control': 'no-cache'}), timeout=65) as response:
                data = json.loads(response.read(4096))
                if data.get('status') == 'ok' and data.get('revision') == revision:
                    return
        except (URLError, OSError, ValueError, AttributeError):
            pass
        print('Waiting for the matching API revision.', flush=True)
        time.sleep(25)
    raise CollectionError('Render is not serving this workflow revision. Run the backup again on current main.')


def workflow_identity(client):
    url = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL']
    parts = urlsplit(url)
    if (parts.scheme != 'https' or not parts.hostname or not parts.hostname.endswith('.actions.githubusercontent.com')
            or parts.username or parts.fragment):
        raise CollectionError('Unexpected GitHub workload identity endpoint.')
    url += ('&' if parts.query else '?') + urlencode({'audience': AUDIENCE})
    request = Request(url, headers={'Authorization': 'Bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
    with client.open(request, timeout=20) as response:
        return json.loads(response.read(20000))['value']


def save(response, destination, revision):
    if (response.status != 200 or response.headers.get('X-Archive-Revision') != revision or
            response.headers.get_content_type() != 'application/octet-stream'):
        raise CollectionError('Unexpected response for this revision.')
    size = int(response.headers.get('Content-Length', '0'))
    digest = hashlib.sha256()
    partial = destination.with_suffix('.age.partial')
    if destination.exists():
        raise CollectionError('Choose a new archive file.')
    with partial.open('xb') as output:
        try:
            block = response.read(65536)
            if not block.startswith(b'age-encryption.org/v1\n'):
                raise CollectionError('The export is not an age archive.')
            while block:
                output.write(block)
                digest.update(block)
                block = response.read(65536)
            if output.tell() != size or digest.hexdigest() != response.headers.get('X-Archive-SHA256'):
                raise CollectionError('The encrypted archive is incomplete or damaged.')
        except BaseException:
            output.close()
            partial.unlink(missing_ok=True)
            raise
    partial.rename(destination)
    print(f'Verified encrypted backup for {revision} ({size} bytes). SHA-256 {digest.hexdigest()}')
    # Report only known setting names to the private deployment log, never arbitrary HTTP headers.
    status = response.headers.get('X-Missing-Settings', '')
    missing = INTEGRATION_SETTINGS.intersection(status.split(','))
    if missing:
        print('::warning::Missing or invalid Render settings for AegentIX: ' + ', '.join(sorted(missing)))
    elif status == 'none':
        print('All Render sign-in and mail settings are present.')


def main():
    revision = os.environ['GITHUB_SHA']
    if (os.environ.get('GITHUB_REPOSITORY_ID') != '1341739055' or os.environ.get('GITHUB_REF') != 'refs/heads/main'
            or not re.fullmatch('[a-f0-9]{40}', revision)):
        raise CollectionError('This workflow is restricted to the original production repository on main.')
    client = build_opener(NoRedirect)
    wait_for_deployment(client, revision)
    signed = workflow_identity(client)
    request = Request(AUDIENCE, data=b'', headers={'Authorization': 'Bearer ' + signed}, method='POST')
    with client.open(request, timeout=660) as response:
        save(response, Path(os.environ['RUNNER_TEMP']) / 'aegentix.dump.age', revision)


if __name__ == '__main__':
    try:
        main()
    except CollectionError as exc:
        sys.exit(str(exc))
    except HTTPError as exc:
        sys.exit(f'Backup request failed with HTTP {exc.code}. Review the release, workload identity and API logs.')
    except Exception as exc:
        # Never echo a token, a full URL or any response contents in CI.
        sys.exit(f'Backup collection failed ({type(exc).__name__}).')
