"""Read-only PostgreSQL exports, encryption and full archive verification shared by the API and CLI."""
import os
import re
import subprocess
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import pyrage
from pyrage.x25519 import Identity, Recipient


class BackupError(Exception):
    pass


def environment(url: str, *, restore=False) -> dict[str, str]:
    db = urlsplit(url)
    host = db.hostname or ''
    name = unquote(db.path.lstrip('/'))
    if (db.scheme not in ('postgresql', 'postgres', 'postgresql+psycopg') or not db.username or
            not re.fullmatch(r'[A-Za-z0-9_.-]+', name) or not host or db.fragment):
        raise BackupError('Use a PostgreSQL URL with an explicit host, user and database name.')
    local = host in ('127.0.0.1', '::1', 'localhost')
    if restore and (not local or not name.endswith('_restore') or db.query):
        raise BackupError('Restore requires an empty loopback database ending in _restore without URL options.')
    if host.endswith('.neon.tech') and host.split('.')[0].endswith('-pooler'):
        host = host.replace('-pooler.', '.', 1)  # Use the direct endpoint for the same Neon branch.
    params = parse_qs(db.query)
    if set(params) - {'sslmode', 'channel_binding', 'sslrootcert'}:
        raise BackupError('Unsupported database URL options. Use a direct PostgreSQL connection string.')
    mode = params.get('sslmode', ['disable' if local else 'require'])[0]
    if not local and mode not in ('require', 'verify-ca', 'verify-full'):
        raise BackupError('TLS is required for remote backups.')
    # Do not inherit alternate connection destinations or pass credentials on the command line.
    env = {k: v for k, v in os.environ.items() if k.upper() in (
        'PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL', 'LD_LIBRARY_PATH')}
    env.update(PGHOST=host, PGPORT=str(db.port or 5432), PGDATABASE=name, PGUSER=unquote(db.username),
               PGPASSWORD=unquote(db.password or ''), PGCONNECT_TIMEOUT='15', PGSSLMODE=mode,
               PGCHANNELBINDING=params.get('channel_binding', ['prefer'])[0], PGAPPNAME='aegentix-backup')
    if 'sslrootcert' in params:
        env['PGSSLROOTCERT'] = params['sslrootcert'][0]
    if not restore:
        env['PGOPTIONS'] = '-c default_transaction_read_only=on -c statement_timeout=600000'
    return env


def query(env, sql):
    result = subprocess.run(['psql', '-XwAt', '-v', 'ON_ERROR_STOP=1', '-c', sql], env=env,
                            capture_output=True, timeout=60, check=False)
    if result.returncode:
        raise BackupError('Database validation failed. Check access and the installed schema.')
    return result.stdout.decode().strip()


def create(archive: Path, url: str, recipients: list[Recipient]):
    env = environment(url)
    if not query(env, 'SELECT version_num FROM public.alembic_version'):
        raise BackupError('No migration revision found in the source database.')
    # Restoring short-lived credentials or already-delivered messages would revive stale state.
    transient = ('login_sessions', 'auth_challenges', 'llm_cache', 'ops_events', 'rate_windows', 'provider_cooldowns')
    args = ['pg_dump', '--format=custom', '--no-owner', '--no-privileges', '--no-password',
            '--lock-wait-timeout=15s', '--schema=public', *['--exclude-table-data=public.' + t for t in transient]]
    if archive.exists() or not archive.name.endswith('.dump.age'):
        raise BackupError('Choose a new file ending in .dump.age.')
    partial = archive.with_suffix('.age.partial')
    with partial.open('xb') as output:
        try:
            with subprocess.Popen(args, env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as dump:
                try:
                    pyrage.encrypt_io(dump.stdout, output, recipients)
                finally:
                    dump.stdout.close()
                if dump.wait():
                    raise BackupError('pg_dump failed. Check the client version, direct endpoint and read permissions.')
        except BaseException:
            output.close()
            partial.unlink(missing_ok=True)
            raise
    partial.rename(archive)


def decrypt(archive: Path, identity: Identity, args: list[str], env: dict):
    with archive.open('rb') as source, subprocess.Popen(args, env=env, stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as process:
        try:
            pyrage.decrypt_io(source, process.stdin, [identity])
            process.stdin.close()
        except BaseException:
            process.kill()
            raise
        if process.wait():
            raise BackupError('pg_restore failed. Check PostgreSQL versions, permissions and available space.')


def verify(archive: Path, identity: Identity):
    # Read every encrypted block through pg_restore without executing the SQL or saving plaintext.
    env = {k: v for k, v in os.environ.items() if k.upper() in ('PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP')}
    decrypt(archive, identity, ['pg_restore', '--file=-', '--no-owner', '--no-privileges'], env)
