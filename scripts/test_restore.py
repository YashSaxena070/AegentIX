"""Run against two empty disposable databases after applying migrations to the source."""
import os
import tempfile
from pathlib import Path

from backup import BackupError, Identity, create, environment, query, restore


def main():
    source = os.environ['BACKUP_DATABASE_URL']
    target = os.environ['RESTORE_DATABASE_URL']
    env = environment(source)
    dest = environment(target, restore=True)
    if env['PGHOST'] not in ('127.0.0.1', '::1') or not env['PGDATABASE'].endswith('_source'):
        raise BackupError('Only seed an isolated local database with a name ending in _source.')
    env.pop('PGOPTIONS')
    query(env, "INSERT INTO users(id,email,name,password_hash,created_at) "
               "VALUES ('restore-test','backup@example.com','Backup test','disabled',now()) ON CONFLICT DO NOTHING")
    query(env, "INSERT INTO login_sessions(id,user_id,token_hash,method,created_at,expires_at) "
               "VALUES ('test-session','restore-test','disabled','test',now(),now()) ON CONFLICT DO NOTHING")
    with tempfile.TemporaryDirectory() as directory:
        archive = Path(directory) / 'test.dump.age'
        offline, temporary = Identity.generate(), Identity.generate()
        create(archive, source, [offline.to_public(), temporary.to_public()])
        assert archive.read_bytes().startswith(b'age-encryption.org/')
        assert b'backup@example.com' not in archive.read_bytes()
        restore(archive, offline, target)
        assert query(dest, "SELECT name FROM users WHERE id='restore-test'") == 'Backup test'
        assert query(dest, 'SELECT count(*) FROM login_sessions') == '0'
        assert query(dest, 'SELECT version_num FROM alembic_version') == query(env, 'SELECT version_num FROM alembic_version')
        try:
            restore(archive, temporary, target)
        except BackupError as exc:
            assert 'contains objects' in str(exc)
        else:
            raise AssertionError('A second restore to a populated database should fail.')
    print('Data, migration version, session exclusion and empty-target guard passed.')


if __name__ == '__main__':
    main()
