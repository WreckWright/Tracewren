#!/usr/bin/env bash
# Writes an encrypted copy of the database. Only the holder of the private key can open it.
#   BACKUP_DATABASE_URL  direct connection of bbt_backup (backup-role.sql)
#   BACKUP_PUBLIC_KEY    armored OpenPGP public key
#   BACKUP_PLAIN_COPY    optional: also write the readable dump here, to test it at once on a machine that is thrown away
# Usage: tools/backup/backup.sh <output file ending in .dump.gpg>
set -euo pipefail
out="$1"; : "${BACKUP_DATABASE_URL:?}" "${BACKUP_PUBLIC_KEY:?}"
# Prisma's own settings are not known to PostgreSQL's tools, and pg_dump needs the direct host.
url="$(node -e 'const u=new URL(process.env.BACKUP_DATABASE_URL);for(const k of ["schema","pgbouncer","connection_limit","pool_timeout"])u.searchParams.delete(k);u.hostname=u.hostname.replace("-pooler.",".");process.stdout.write(u.href)')"
pg() { docker run --rm --network host -e U="$url" "postgres:$1-alpine" sh -c "$2"; }

version="$(pg 16 'psql "$U" -v ON_ERROR_STOP=1 -Atc "show server_version_num"')"
major=$((version / 10000))
key="$(mktemp)"; trap 'rm -f "$key"' EXIT; printf '%s\n' "$BACKUP_PUBLIC_KEY" > "$key"
# pg_dump stops with an error if row-level security would hide rows from it.
if ! pg "$major" 'pg_dump "$U" --format=custom' | tee "${BACKUP_PLAIN_COPY:-/dev/null}" | gpg --batch --yes --trust-model always --recipient-file "$key" --output "$out.part" --encrypt; then
  rm -f "$out.part"; echo "Backup failed." >&2; exit 1
fi
mv "$out.part" "$out"
echo "Backup written (PostgreSQL $major, $(du -h "$out" | cut -f1))."
