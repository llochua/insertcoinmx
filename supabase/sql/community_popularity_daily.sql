-- Additive schema only. No changes to voting, pack pool, inventory, Auth or existing RPCs.
BEGIN;
CREATE TABLE IF NOT EXISTS private_community.popularity_daily (
 day date PRIMARY KEY,
 positions jsonb NOT NULL CHECK(jsonb_typeof(positions)='object'),
 captured_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private_community.popularity_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private_community.popularity_daily FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private_community.capture_popularity_snapshot(p_day date)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 WITH votes AS (
  SELECT id,(tiers->>'goty')::numeric g,(tiers->>'genial')::numeric e,
   (tiers->>'ok')::numeric o,(tiers->>'mmm')::numeric m
  FROM private_community.community_aggregates()
 ), ranked AS (
  SELECT id,rank() OVER (ORDER BY (3*g+2*e+o+15)/(3*(g+e+o+m+10)) DESC) AS position
  FROM votes WHERE g+e+o+m>0
 )
 INSERT INTO private_community.popularity_daily(day,positions)
 SELECT p_day,coalesce(jsonb_object_agg(id,position),'{}'::jsonb) FROM ranked
 HAVING coalesce((SELECT enabled FROM private_community.release_gate WHERE key='community_pop'),false)
 ON CONFLICT(day) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION private_community.capture_popularity_snapshot(date) FROM PUBLIC,anon,authenticated;
-- Public read is intentionally limited to aggregated design positions for yesterday.
CREATE OR REPLACE FUNCTION private_community.previous_popularity_positions()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('day',day,'positions',positions)
 FROM private_community.popularity_daily
 WHERE day=(now() AT TIME ZONE 'America/Monterrey')::date-1
 AND coalesce((SELECT enabled FROM private_community.release_gate WHERE key='community_pop'),false);
$$;
CREATE OR REPLACE FUNCTION public.icmx_popularity_history()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT private_community.previous_popularity_positions();
$$;
REVOKE ALL ON FUNCTION private_community.previous_popularity_positions(),public.icmx_popularity_history() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private_community.previous_popularity_positions(),public.icmx_popularity_history() TO anon,authenticated;
COMMIT;
