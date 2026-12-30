-- The roles that the schema refers to, without login. backup-role.sql gives bbt_backup its login. The login role of the API is made by hand: apps/api/prisma/migrations/README.md.
DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['bbt_app_runtime', 'bbt_fn_owner', 'bbt_backup'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOCREATEDB NOCREATEROLE', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('bbt_app_runtime', 'bbt_fn_owner') AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'FAIL: a runtime role may bypass row-level security';
  END IF;
  EXECUTE format('GRANT bbt_fn_owner TO %I', current_user);
END
$$;
