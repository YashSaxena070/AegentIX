"""Build a forward-only rollback commit in an isolated Git index, without altering local work."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import tempfile


APP_PATHS = ('backend/app', 'backend/requirements.txt', 'frontend', 'Dockerfile', 'docker-compose.yml', '.dockerignore')


def git(*args, env=None):
    return subprocess.check_output(['git', *args], text=True, env=env).strip()


def prepare(expected, target):
    if not all(re.fullmatch('[0-9a-f]{40}', value) for value in (expected, target)):
        raise ValueError('Two full lowercase commit IDs are required.')
    if target == expected or git('rev-parse', 'HEAD') != expected:
        raise ValueError('Check out the exact current release and select an earlier revision.')
    if git('merge-base', expected, target) != target:
        raise ValueError('The requested version must be an ancestor of the current release.')
    if not git('ls-tree', target, 'backend/alembic/versions/0006_production_controls.py'):
        raise ValueError('The target predates revocable sessions and MFA. Prepare a compatible hotfix.')
    if git('diff', '--name-only', target, expected, '--', 'backend/alembic', 'backend/alembic.ini'):
        raise ValueError('Database migrations differ. Check compatibility and prepare a forward fix.')
    with tempfile.TemporaryDirectory() as folder:
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(folder) / 'index'))
        git('read-tree', expected, env=env)
        git('restore', '--staged', '--source=' + target, '--', *APP_PATHS, env=env)
        # Run the release's own tests, including only features present in that revision.
        if git('ls-tree', target, 'backend/tests'):
            git('restore', '--staged', '--source=' + target, '--', 'backend/tests', env=env)
        # The current restore CLI still needs its standalone archive library on pre-hosted releases.
        library = 'backend/app/archive.py'
        if git('ls-tree', expected, library) and not git('ls-tree', target, library):
            git('restore', '--staged', '--source=' + expected, '--', library, env=env)
        tree = git('write-tree', env=env)
        if tree == git('rev-parse', expected + '^{tree}'):
            raise ValueError('There are no application changes to roll back.')
        return git('commit-tree', tree, '-p', expected, '-m', 'Restore application files from ' + target)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('expected')
    parser.add_argument('target')
    args = parser.parse_args()
    print(prepare(args.expected, args.target))
