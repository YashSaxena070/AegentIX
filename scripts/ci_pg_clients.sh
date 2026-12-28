#!/usr/bin/env bash
# Use exactly the PostgreSQL client version already running in the disposable Actions service.
set -euo pipefail
[[ "$1" =~ ^[a-f0-9]{12,64}$ ]]
bin="$RUNNER_TEMP/pg-clients"
mkdir -p "$bin"
for tool in pg_dump pg_restore psql; do
  cat > "$bin/$tool" <<EOF
#!/bin/sh
exec docker exec -i -e PGHOST -e PGPORT -e PGDATABASE -e PGUSER -e PGPASSWORD \
  -e PGCONNECT_TIMEOUT -e PGSSLMODE -e PGCHANNELBINDING -e PGAPPNAME -e PGOPTIONS "$1" "$tool" "\$@"
EOF
  chmod 700 "$bin/$tool"
done
echo "$bin" >> "$GITHUB_PATH"
