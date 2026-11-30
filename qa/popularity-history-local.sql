\set ON_ERROR_STOP on
-- Disposable local database only. No real accounts or production mutations.
BEGIN;
SELECT private_community.capture_popularity_snapshot((now() AT TIME ZONE 'America/Monterrey')::date-1);
DO $$
DECLARE h jsonb;
BEGIN
 h:=public.icmx_popularity_history();
 IF h IS NULL OR h->'positions'->>'abuket' IS DISTINCT FROM '1'
    OR (h->'positions') ? 'arcade' THEN
  RAISE EXCEPTION 'Snapshot must rank only designs with Tier votes: %',h;
 END IF;
 IF has_function_privilege('anon','private_community.capture_popularity_snapshot(date)','EXECUTE')
 OR has_function_privilege('authenticated','private_community.capture_popularity_snapshot(date)','EXECUTE')
 OR has_table_privilege('anon','private_community.popularity_daily','SELECT')
 OR has_table_privilege('authenticated','private_community.popularity_daily','SELECT') THEN
  RAISE EXCEPTION 'Snapshot write or direct read exposed';
 END IF;
 UPDATE private_community.community_design_votes SET tier=NULL WHERE design_id='abuket';
 PERFORM private_community.capture_popularity_snapshot((now() AT TIME ZONE 'America/Monterrey')::date-1);
 IF public.icmx_popularity_history() IS DISTINCT FROM h THEN RAISE EXCEPTION 'Historical positions changed'; END IF;
END $$;
SET LOCAL ROLE anon;
DO $$
BEGIN
 IF public.icmx_popularity_history()->'positions'->>'abuket' IS DISTINCT FROM '1' THEN
  RAISE EXCEPTION 'Public read-only position history not available';
 END IF;
END $$;
RESET ROLE;
ROLLBACK;
