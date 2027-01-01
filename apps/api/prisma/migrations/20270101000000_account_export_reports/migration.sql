-- FR-1.7 account export: the ids of every report the signed-in researcher sent, page by page, with the same
-- session-token proof as fn_list_hunter_reports. That function stops at 200 reports; an export must be complete.
CREATE OR REPLACE FUNCTION bbt_core.fn_hunter_report_ids(p_raw_session_token TEXT, p_after UUID, p_limit INTEGER)
RETURNS TABLE (report_id UUID, organization_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, bbt_core, pg_temp
AS $$
DECLARE
  v_caller_id UUID := NULLIF(pg_catalog.current_setting('app.current_user_id', true), '')::uuid;
  v_clean_token TEXT := trim(COALESCE(p_raw_session_token, ''));
  v_row RECORD;
BEGIN
  -- Mandatory first-line GUC reset (SRS FR-8.2c)
  PERFORM pg_catalog.set_config('app.definer_lookup_id', '', true),
          pg_catalog.set_config('app.definer_org_id', '', true),
          pg_catalog.set_config('app.definer_cron_mode', 'OFF', true),
          pg_catalog.set_config('app.definer_public_slug', '', true),
          pg_catalog.set_config('app.definer_public_directory', 'OFF', true),
          pg_catalog.set_config('app.quota_exempt_reason', '', true);

  IF v_caller_id IS NULL OR v_clean_token = '' THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM bbt_core.sessions s
     WHERE s.token_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_clean_token, 'UTF8')), 'hex')
       AND s.user_id = v_caller_id
       AND s.expires_at > NOW()
  ) THEN
    RETURN;
  END IF;

  -- rls_reports_hunter_self_definer only shows rows whose hunter_id is this caller.
  PERFORM pg_catalog.set_config('app.definer_lookup_id', v_caller_id::text, true);
  FOR v_row IN
    SELECT r.id, r.organization_id
      FROM bbt_core.reports r
     WHERE r.hunter_id = v_caller_id AND (p_after IS NULL OR r.id > p_after)
     ORDER BY r.id
     LIMIT LEAST(GREATEST(COALESCE(p_limit, 1), 1), 50)
  LOOP
    report_id := v_row.id;
    organization_id := v_row.organization_id;
    RETURN NEXT;
  END LOOP;
  PERFORM pg_catalog.set_config('app.definer_lookup_id', '', true);
END;
$$;

ALTER FUNCTION bbt_core.fn_hunter_report_ids(TEXT, UUID, INTEGER) OWNER TO bbt_fn_owner;
REVOKE ALL ON FUNCTION bbt_core.fn_hunter_report_ids(TEXT, UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bbt_core.fn_hunter_report_ids(TEXT, UUID, INTEGER) TO bbt_app_runtime;
