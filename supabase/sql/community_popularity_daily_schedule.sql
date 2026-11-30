-- Run only after the daily snapshot schema and regression tests have passed.
-- Monterrey uses UTC-06:00. Capture the previous local day at midnight.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule(
 'icmx-popularity-daily',
 '0 6 * * *',
 $job$SELECT private_community.capture_popularity_snapshot((now() AT TIME ZONE 'America/Monterrey')::date-1);$job$
);
COMMIT;
