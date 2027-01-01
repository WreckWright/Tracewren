#!/usr/bin/env bash
# Restores a decrypted dump into an EMPTY database and checks the result. Refuses a database that already has bbt_core.
#   RESTORE_DATABASE_URL  owner of the new database, direct connection
# Usage: gpg --decrypt <file>.dump.gpg | tools/backup/restore.sh
set -euo pipefail
cd "$(dirname "$0")"; : "${RESTORE_DATABASE_URL:?}"
url="$(node -e 'const u=new URL(process.env.RESTORE_DATABASE_URL);for(const k of ["schema","pgbouncer","connection_limit","pool_timeout"])u.searchParams.delete(k);u.hostname=u.hostname.replace("-pooler.",".");process.stdout.write(u.href)')"
major=$(( $(docker run --rm --network host -e U="$url" postgres:16-alpine sh -c 'psql "$U" -v ON_ERROR_STOP=1 -Atc "show server_version_num"') / 10000 ))
docker run --rm -i --network host -e U="$url" -v "$PWD:/checks:ro" "postgres:$major-alpine" sh -euc '
  q() { psql "$U" -v ON_ERROR_STOP=1 -qAt "$@"; }
  [ -z "$(q -c "select 1 from pg_namespace where nspname = '\''bbt_core'\''")" ] || { echo "This database already has data. Restore into a new, empty one." >&2; exit 1; }
  cat > /tmp/db.dump
  # Roles belong to the server, not to the database, so a dump does not contain them.
  q -f /checks/roles.sql
  pg_restore --no-owner --exit-on-error --single-transaction -d "$U" /tmp/db.dump
  # --no-owner gave everything to this user. Functions of bbt_fn_owner must go back to it, or they would run with more rights.
  pg_restore --schema-only -f - /tmp/db.dump | grep -E "^ALTER FUNCTION bbt_core\..* OWNER TO bbt_fn_owner;$" > /tmp/owners.sql
  { echo "GRANT CREATE ON SCHEMA bbt_core TO bbt_fn_owner;"; cat /tmp/owners.sql; echo "REVOKE CREATE ON SCHEMA bbt_core FROM bbt_fn_owner;"; } | q --single-transaction
  q -f /checks/verify.sql'
echo "Restore finished and checked."
