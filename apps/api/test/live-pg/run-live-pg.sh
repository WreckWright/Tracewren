#!/usr/bin/env bash
# Reproducible live PostgreSQL verification for PRO-01 (audit #102 F2).
# Starts a throwaway postgres:16-alpine container on 127.0.0.1, applies every Prisma migration
# from an empty database, checks schema parity, runs the RLS checks as a non-superuser member of
# bbt_app_runtime, runs the BYP-002 integration suite, and always removes the container.
# Usage (from apps/api):  bash test/live-pg/run-live-pg.sh
# Never points at a shared database: every URL is built here for 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")/../.."

PORT="${LIVE_PG_PORT:-15544}"
NAME="bbt-live-pg-$$"
SUPER_PW="$(openssl rand -hex 16)"
APP_PW="$(openssl rand -hex 16)"
SUPER_URL="postgresql://postgres:${SUPER_PW}@127.0.0.1:${PORT}/bbt?schema=bbt_core"
APP_URL="postgresql://bbt_live_app:${APP_PW}@127.0.0.1:${PORT}/bbt?schema=bbt_core"
PSQL=(docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -q -U postgres -d bbt)

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

step() { printf '\n== %s\n' "$*"; }

step "start disposable postgres:16-alpine ($NAME on 127.0.0.1:$PORT)"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$SUPER_PW" -e POSTGRES_DB=bbt \
  -p "127.0.0.1:${PORT}:5432" postgres:16-alpine >/dev/null
for _ in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres -d bbt >/dev/null 2>&1 && break; sleep 1; done
sleep 1

# Shell values win over apps/api/.env for Prisma CLI and the app, so nothing reaches a remote DB.
export DATABASE_URL="$SUPER_URL" DIRECT_DATABASE_URL="$SUPER_URL"

step "prisma migrate deploy from an empty database"
npx prisma migrate deploy

step "prisma migrate deploy again (idempotent, nothing pending)"
npx prisma migrate deploy

step "schema parity: migrated database vs prisma/schema.prisma"
if npx prisma migrate diff --from-url "$SUPER_URL" --to-schema-datamodel prisma/schema.prisma --exit-code; then
  echo "PASS: no drift"
else
  echo "FAIL: migrated database differs from prisma/schema.prisma"; exit 1
fi

step "BYP-002 integration suite on its own database (it drops/recreates auth tables)"
BYP_URL="postgresql://postgres:${SUPER_PW}@127.0.0.1:${PORT}/bbt_byp002?schema=bbt_core"
"${PSQL[@]}" -c "CREATE DATABASE bbt_byp002;"
DATABASE_URL="$BYP_URL" DIRECT_DATABASE_URL="$BYP_URL" npx prisma migrate deploy >/dev/null
BYP002_DISPOSABLE_DATABASE_URL="$BYP_URL" npx vitest run -c vitest.config.e2e.ts test/auth-byp002-pg.e2e-spec.ts

step "seed two tenants and a runtime login role"
"${PSQL[@]}" < test/live-pg/seed-fixtures.sql
"${PSQL[@]}" -c "CREATE ROLE bbt_live_app LOGIN PASSWORD '${APP_PW}' NOSUPERUSER NOBYPASSRLS IN ROLE bbt_app_runtime;"

step "RLS checks as bbt_live_app -> SET ROLE bbt_app_runtime"
docker exec -i -e PGPASSWORD="$APP_PW" "$NAME" psql -v ON_ERROR_STOP=1 -q -h 127.0.0.1 -U bbt_live_app -d bbt \
  < test/live-pg/rls-checks.sql

if [[ "${LIVE_PG_RUNTIME_E2E:-1}" == "1" ]]; then
  step "runtime-role app suite (Nest app connected as bbt_live_app, FORCE RLS active)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/runtime-role.e2e-spec.ts
  step "onboarding suite (BYP-005: Step-2 TOTP enrollment and Step-7 completion as bbt_live_app)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/onboarding.e2e-spec.ts
  step "guest actions suite (GuestReportsService + AuditService as bbt_live_app)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/guest-actions.e2e-spec.ts
  step "signed security.txt suite (SecurityTxtService + definer lookup as bbt_live_app)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/security-txt.e2e-spec.ts
  step "lifecycle scheduler suite (FR-5.4 cron entrypoints + LifecycleCronService as bbt_live_app)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/lifecycle-cron.e2e-spec.ts
  step "domain verification suite (FR-2.5 / BYP-004: real DNS for the published challenge, AuthService as bbt_live_app)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/domain-verification.e2e-spec.ts
  step "core loop suite (triage -> fix -> failed retest -> second fix -> VERIFIED_INTERNAL over HTTP as bbt_live_app)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/core-loop.e2e-spec.ts
  step "FR-8.4 quota suite (trigger buckets, Priority-0 floor, capacity lock, R2 accounting, HTTP 413 codes)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/quotas.e2e-spec.ts
  step "dual-lane encrypted discussion suite (exact recipients per lane, stale version, plaintext and cross-tenant refusal)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/discussions.e2e-spec.ts
  step "account suite (researcher registration, signed-in intake key, single-use password reset revoking sessions)"
  LIVE_PG_APP_URL="$APP_URL" LIVE_PG_SUPER_URL="$SUPER_URL" \
    npx vitest run -c vitest.config.e2e.ts test/live-pg/accounts.e2e-spec.ts
fi

step "ALL LIVE CHECKS PASSED"
