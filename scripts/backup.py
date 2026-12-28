"""Stream pg_dump through age and restore only into an empty, isolated local database."""
import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
from app.archive import BackupError, Identity, Recipient, create, decrypt, environment, query, verify


def generate_key(path: Path):
    identity = Identity.generate()
    with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as out:
        print(identity, file=out)
    print('Public recipient:', identity.to_public())


def restore(archive: Path, identity: Identity, url: str):
    env = environment(url, restore=True)
    count = query(env, "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                       "WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'")
    if count != '0':
        raise BackupError('Restore target contains objects. Create a fresh, empty local database.')
    args = ['pg_restore', '--single-transaction', '--exit-on-error', '--no-password', '--no-owner',
            '--no-privileges', '--schema=public', '--dbname', env['PGDATABASE']]
    decrypt(archive, identity, args, env)
    version = query(env, 'SELECT version_num FROM public.alembic_version')
    if not version or query(env, 'SELECT count(*) FROM public.users') == '':
        raise BackupError('Restored schema validation failed.')
    if query(env, "SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated") != '0':
        raise BackupError('Restored database contains unvalidated constraints.')
    print('Restore and schema validation passed.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=['keygen', 'create', 'verify', 'restore', 'drill'])
    parser.add_argument('path', type=Path)
    args = parser.parse_args()
    if args.operation == 'keygen':
        if args.path.suffix != '.agekey':
            raise BackupError('Choose a new .agekey file in a private folder.')
        generate_key(args.path)
    elif args.operation in ('restore', 'verify'):
        keyfile = Path(os.environ['BACKUP_IDENTITY_FILE'])
        key = next(line for line in keyfile.read_text().splitlines() if line.startswith('AGE-SECRET-KEY-'))
        identity = Identity.from_str(key)
        verify(args.path, identity)
        print('Decryption and full archive read passed.')
        if args.operation == 'restore':
            restore(args.path, identity, os.environ['RESTORE_DATABASE_URL'])
    else:
        recipients = [Recipient.from_str(os.environ['BACKUP_AGE_RECIPIENT'])]
        if args.operation == 'drill':
            # Allow this process to verify the exact archive without loading the offline private key.
            temporary = Identity.generate()
            recipients.append(temporary.to_public())
            environment(os.environ['RESTORE_DATABASE_URL'], restore=True)
        create(args.path, os.environ['BACKUP_DATABASE_URL'], recipients)
        print('Encrypted public schema backup completed.')
        if args.operation == 'drill':
            restore(args.path, temporary, os.environ['RESTORE_DATABASE_URL'])


if __name__ == '__main__':
    try:
        main()
    except BackupError as exc:
        sys.exit(str(exc))
    except Exception as exc:
        # Parser, client and driver exceptions can include secrets or row contents.
        sys.exit(f'Backup operation failed ({type(exc).__name__}). Check the required inputs and CLI tools.')
