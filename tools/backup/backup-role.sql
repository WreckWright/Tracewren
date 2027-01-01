-- A login that can only read, for the scheduled backup. Run as the database owner, and again after a migration that adds a table:
--   psql "$DIRECT_DATABASE_URL" -v pw='<long random password>' -f tools/backup/backup-role.sql
-- BYPASSRLS is needed to read every organization's rows; without it pg_dump refuses to run.
\set ON_ERROR_STOP 1
SELECT 'CREATE ROLE bbt_backup' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bbt_backup') \gexec
ALTER ROLE bbt_backup LOGIN BYPASSRLS PASSWORD :'pw';
GRANT USAGE ON SCHEMA bbt_core TO bbt_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA bbt_core TO bbt_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA bbt_core TO bbt_backup;
