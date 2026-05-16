-- Index audit follow-ups + the missing weather_history default partition.
--
-- Findings from grepping the running SQL:
--
--   1. push-fanout joins push_subs on `place_id = p.id`. The existing
--      (user_id, place_id) composite is leading-with-user, so the planner
--      cannot use it for a place_id-only lookup. Adding a standalone
--      place_id index lets the fanout query stay sub-millisecond even at
--      millions of subscriptions.
--
--   2. weather_history is PARTITION BY RANGE (observed_at) but no child
--      partition exists, so any INSERT errors with "no partition of
--      relation found". Create a DEFAULT partition so the table is at
--      least usable; ops can add monthly partitions on top.
--
--   3. audit_log queries that filter by both user and action benefit from
--      a composite index; the two single-column ones force a bitmap-and.
--
--   4. ai_usage adds a (user_id, at) composite for the per-user cost
--      dashboard.
--
-- All `CREATE INDEX` are CONCURRENTLY-free here because migrations run in
-- a transaction in the test/CI lane; production deploys should manually
-- DROP / CREATE INDEX CONCURRENTLY in low-traffic windows.

CREATE INDEX IF NOT EXISTS push_subs_place ON push_subs (place_id);

-- weather_history default partition (covers everything not in an explicit
-- partition; production should add monthly partitions and detach this one).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = 'weather_history_default'
  ) THEN
    EXECUTE 'CREATE TABLE weather_history_default PARTITION OF weather_history DEFAULT';
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS audit_log_user_action_at
  ON audit_log (user_id, action, at DESC);

CREATE INDEX IF NOT EXISTS ai_usage_user_at
  ON ai_usage (user_id, at DESC)
  WHERE user_id IS NOT NULL;
