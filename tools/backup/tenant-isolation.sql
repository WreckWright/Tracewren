-- Run as the runtime role on a database with several organizations: whatever table is added later, one organization must never see another's rows.
\set ON_ERROR_STOP 1
SET ROLE bbt_app_runtime;
DO $$
DECLARE t TEXT; org TEXT; n BIGINT; bad TEXT; tables INT := 0; orgs TEXT[];
BEGIN
  -- Every table is either protected or on this list of tables that belong to a person or to the service.
  SELECT string_agg(c.relname, ', ') INTO bad FROM pg_class c
   WHERE c.relnamespace = 'bbt_core'::regnamespace AND c.relkind IN ('r', 'p') AND NOT (c.relrowsecurity AND c.relforcerowsecurity)
     AND c.relname <> ALL (ARRAY['users','user_keys','sessions','password_reset_tokens','user_recovery_codes','user_notifications','user_consents',
                                 'auth_login_attempt_buckets','rate_limit_buckets','cluster_storage_state','_prisma_migrations']);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'FAIL: tables without forced row-level security: %', bad; END IF;

  orgs := string_to_array(current_setting('check.orgs'), ',');
  IF cardinality(orgs) < 2 THEN RAISE EXCEPTION 'FAIL: this check needs at least two organizations'; END IF;
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'organization_id' AND NOT a.attisdropped
            WHERE c.relnamespace = 'bbt_core'::regnamespace AND c.relkind IN ('r', 'p') LOOP
    tables := tables + 1;
    PERFORM set_config('app.current_tenant_id', '', true);
    EXECUTE format('SELECT count(*) FROM bbt_core.%I', t) INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'FAIL: % rows of % visible without an organization', n, t; END IF;
    FOREACH org IN ARRAY orgs LOOP
      PERFORM set_config('app.current_tenant_id', org, true);
      EXECUTE format('SELECT count(*) FROM bbt_core.%I WHERE organization_id <> $1', t) INTO n USING org::uuid;
      IF n > 0 THEN RAISE EXCEPTION 'FAIL: % rows of another organization visible in %', n, t; END IF;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'PASS: % tables checked for % organizations', tables, cardinality(orgs);
END
$$;
RESET ROLE;
