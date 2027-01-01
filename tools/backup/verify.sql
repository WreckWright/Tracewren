-- Checks a restored database: rules, function owners, links and the audit log. Prints no data.
\set ON_ERROR_STOP 1
DO $$
DECLARE bad TEXT; n BIGINT;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO bad FROM pg_class c
   WHERE c.relnamespace = 'bbt_core'::regnamespace AND c.relkind = 'r' AND NOT (c.relrowsecurity AND c.relforcerowsecurity)
     AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'organization_id' AND NOT a.attisdropped);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'FAIL: tenant tables without forced row-level security: %', bad; END IF;

  SELECT count(*) INTO n FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner
   WHERE p.pronamespace = 'bbt_core'::regnamespace AND p.prosecdef AND r.rolname = 'bbt_fn_owner';
  IF n = 0 THEN RAISE EXCEPTION 'FAIL: no function belongs to bbt_fn_owner'; END IF;

  SELECT string_agg(conname, ', ') INTO bad FROM pg_constraint WHERE connamespace = 'bbt_core'::regnamespace AND NOT convalidated;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'FAIL: links not checked: %', bad; END IF;

  -- Each organization's log must run from 1 to its recorded end, and end with the recorded hash.
  SELECT count(*) INTO n FROM bbt_core.organization_audit_heads h
    LEFT JOIN LATERAL (SELECT count(*) c, max(tenant_seq_no) m FROM bbt_core.audit_events e WHERE e.organization_id = h.organization_id) e ON true
    LEFT JOIN bbt_core.audit_events l ON l.organization_id = h.organization_id AND l.tenant_seq_no = h.last_tenant_seq_no
   WHERE e.c <> h.last_tenant_seq_no OR (h.last_tenant_seq_no > 0 AND l.tenant_row_hash IS DISTINCT FROM h.last_tenant_hash);
  IF n > 0 THEN RAISE EXCEPTION 'FAIL: % audit logs are incomplete', n; END IF;
END
$$;
