#!/usr/bin/env bash
# Rehearses a recovery: backs up a disposable database, restores it on a second server as an owner without superuser
# rights (as on Neon), compares every table and tries the tenant rules. Called by apps/api/test/live-pg/run-live-pg.sh.
# Usage: SOURCE_URL=<superuser url on 127.0.0.1> tools/backup/rehearse.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
case "$SOURCE_URL" in *@127.0.0.1:*) ;; *) echo "Only a local, disposable database." >&2; exit 1 ;; esac
port="${REHEARSE_PORT:-15599}"; name="bbt-restore-$$"; pw="$(openssl rand -hex 16)"; work="$(mktemp -d)"; export GNUPGHOME="$work/gpg"; mkdir -m 700 "$GNUPGHOME"
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; gpgconf --kill gpg-agent 2>/dev/null || true; rm -rf "$work"; }
trap cleanup EXIT
start=$SECONDS
gpg --batch --quiet --passphrase '' --quick-gen-key rehearsal@example.test ed25519 cert,sign never 2>/dev/null
gpg --batch --quiet --passphrase '' --quick-add-key "$(gpg --list-keys --with-colons | awk -F: '/^fpr/{print $10; exit}')" cv25519 encr never 2>/dev/null
source_url="${SOURCE_URL%%\?*}"
docker run --rm --network host -v "$PWD/tools/backup:/b:ro" postgres:16-alpine psql "$source_url" -q -v pw="$pw" -f /b/backup-role.sql
BACKUP_PUBLIC_KEY="$(gpg --armor --export)" BACKUP_DATABASE_URL="postgresql://bbt_backup:$pw@${SOURCE_URL#*@}" tools/backup/backup.sh "$work/db.dump.gpg"

docker run -d --rm --name "$name" -e POSTGRES_PASSWORD="$pw" -p "127.0.0.1:$port:5432" postgres:16-alpine >/dev/null
for _ in $(seq 1 60); do docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break; sleep 1; done
sql() { docker exec -i "$name" psql -v ON_ERROR_STOP=1 -qAt -U postgres "$@"; }
sql -c "CREATE ROLE new_owner LOGIN PASSWORD '$pw' NOSUPERUSER CREATEDB CREATEROLE BYPASSRLS" -c "CREATE DATABASE restored OWNER new_owner"
export RESTORE_DATABASE_URL="postgresql://new_owner:$pw@127.0.0.1:$port/restored?schema=bbt_core"
gpg --batch --quiet --decrypt "$work/db.dump.gpg" 2>/dev/null | tools/backup/restore.sh
if gpg --batch --quiet --decrypt "$work/db.dump.gpg" 2>/dev/null | tools/backup/restore.sh 2>/dev/null; then echo "FAIL: overwrote a database that has data"; exit 1; fi

# The same rows, table by table, compared by content.
digest="SELECT format('SELECT %L || count(*) || '' '' || coalesce(md5(string_agg(md5(x::text), '''' ORDER BY md5(x::text))), '''') FROM bbt_core.%I x;', relname || ' ', relname) FROM pg_class WHERE relnamespace = 'bbt_core'::regnamespace AND relkind = 'r' ORDER BY relname"
sql -d restored -c "$digest" | sql -d restored > "$work/new"
docker run --rm --network host -e U="$source_url" -e D="$digest" postgres:16-alpine sh -c 'psql "$U" -qAt -c "$D" | psql "$U" -v ON_ERROR_STOP=1 -qAt' > "$work/old"
diff "$work/old" "$work/new" >/dev/null || { echo "FAIL: restored rows differ"; diff "$work/old" "$work/new" | cut -c1-60; exit 1; }
echo "PASS: $(wc -l < "$work/new") tables identical, $(awk '{s+=$2} END {print s}' "$work/new") rows"

orgs="$(sql -d restored -c "SELECT string_agg(id::text, ',') FROM (SELECT id FROM bbt_core.organizations ORDER BY created_at LIMIT 25) o")"
sql -c "CREATE ROLE restored_app LOGIN PASSWORD '$pw' NOSUPERUSER NOBYPASSRLS IN ROLE bbt_app_runtime"
docker exec -i -e PGPASSWORD="$pw" -e PGOPTIONS="-c check.orgs=$orgs" "$name" psql -v ON_ERROR_STOP=1 -q -h 127.0.0.1 -U restored_app -d restored < tools/backup/tenant-isolation.sql
echo "PASS: recovery rehearsed in $((SECONDS - start)) s"
