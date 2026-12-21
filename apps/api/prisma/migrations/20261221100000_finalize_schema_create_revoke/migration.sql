-- Finalize FR-8.2a schema hardening after all SECURITY DEFINER functions have been
-- transferred to bbt_fn_owner (required for non-superuser managed PostgreSQL such as Neon).
REVOKE CREATE ON SCHEMA public FROM PUBLIC, bbt_app_runtime, bbt_fn_owner;
REVOKE CREATE ON SCHEMA bbt_core FROM PUBLIC, bbt_app_runtime, bbt_fn_owner;
