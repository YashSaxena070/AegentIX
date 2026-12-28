"""Read-only checks of the deployed web app, release revisions, CORS and API readiness."""
import argparse
import json
import os
import re
import sys
import time
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

WEB = os.environ.get('FRONTEND_URL', 'https://aegentix.vercel.app').rstrip('/')
API = os.environ.get('API_URL', 'https://aegentix-ygbu.onrender.com').rstrip('/')


class Unready(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Unready(reason)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'script' and attrs.get('type') == 'module' and attrs.get('src'):
            self.paths['javascript'] = attrs['src']
        if tag == 'link' and attrs.get('rel') == 'stylesheet' and attrs.get('href'):
            self.paths['css'] = attrs['href']


def get(url, *, cors=False, preflight=False, status=200):
    headers = {'Cache-Control': 'no-cache', 'User-Agent': 'Aegentix-health/1.0'}
    if cors:
        headers['Origin'] = WEB
    if preflight:
        headers.update({'Access-Control-Request-Method': 'GET',
                        'Access-Control-Request-Headers': 'authorization,content-type'})
    request = Request(url, headers=headers, method='OPTIONS' if preflight else 'GET')
    try:
        response = build_opener(NoRedirect).open(request, timeout=65)
    except HTTPError as exc:
        response = exc
    with response:
        require(response.status == status, f'{urlsplit(url).path} returned HTTP {response.status}')
        if cors:
            require(response.headers.get('access-control-allow-origin') == WEB, 'API origin mismatch')
        body = response.read(5_000_001)
        require(0 < len(body) <= 5_000_000, 'Missing or oversized response')
        return response.headers, body


def check(expected=''):
    headers, body = get(API + '/api/health', cors=True)
    health = json.loads(body)
    require(health.get('status') == 'ok', 'API or database not ready')
    require(health.get('llm_configured') is True, 'Provider configuration missing')
    require(headers.get('x-request-id') and 'no-store' in headers.get('cache-control', ''), 'API headers missing')
    _, marker = get(WEB + '/revision.json')
    revision = json.loads(marker).get('revision')
    require(re.fullmatch('[a-f0-9]{40}', revision or ''), 'Missing frontend release revision')
    require(health.get('revision') == revision, 'Frontend and API revisions differ')
    require(not expected or revision == expected, 'Waiting for the requested release')
    home_headers, home = get(WEB + '/')
    require(API in home_headers.get('content-security-policy', ''), 'API origin missing from browser policy')
    require(home_headers.get('referrer-policy') == 'no-referrer', 'Missing referrer policy')
    _, login = get(WEB + '/login')
    assets = Assets()
    assets.feed(home.decode())
    require(b'id="root"' in home and set(assets.paths) == {'javascript', 'css'}, 'Incomplete web app')
    for kind, path in assets.paths.items():
        url = urljoin(WEB + '/', path)
        require(url.startswith(WEB + '/assets/') and path.encode() in login, 'Unexpected or stale login assets')
        headers, content = get(url)
        require(kind in headers.get('content-type', '') and len(content) > 1000, 'Invalid asset response')
        if kind == 'javascript':
            require(API.encode() in content, 'Frontend build targets a different API')
    headers, _ = get(API + '/api/auth/me', cors=True, preflight=True)
    require('authorization' in headers.get('access-control-allow-headers', '').lower(), 'CORS preflight failed')
    get(API + '/api/auth/me', cors=True, status=401)
    _, options = get(API + '/api/auth/options', cors=True)
    flags = json.loads(options)
    require(all(isinstance(flags.get(key), bool) for key in ('email_recovery', 'sso')), 'Invalid sign-in options')
    print(f"Verified {revision}. Frontend, assets, API, database, CORS and signed-out access passed. "
          f"SSO configured={flags['sso']}, email recovery configured={flags['email_recovery']}, "
          f"alert email configured={health.get('alert_email_configured', False)}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--expected', default='')
    parser.add_argument('--attempts', type=int, default=1)
    parser.add_argument('--delay', type=int, default=20)
    args = parser.parse_args()
    for number in range(1, args.attempts + 1):
        try:
            check(args.expected)
            return
        except (Unready, URLError, OSError, ValueError, AttributeError, TypeError) as exc:
            reason = str(exc) if isinstance(exc, Unready) else type(exc).__name__
            print(f'Check {number} of {args.attempts} failed. {reason}', flush=True)
            if number < args.attempts:
                time.sleep(args.delay)
    sys.exit('Production checks failed.')


if __name__ == '__main__':
    main()
