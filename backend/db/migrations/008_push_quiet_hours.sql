-- Per-subscription quiet hours for the notification senders.
--
-- A user can mute push deliveries during a local-time window (e.g. overnight).
-- `quiet_from`/`quiet_to` are *local* hours (0–23) at the subscription's place:
--   from (inclusive) → to (exclusive), with from > to meaning the window wraps
--   past midnight (22 → 7 = 10pm until 7am). Both NULL (the default) means no
--   quiet hours — every notification is delivered.
--
-- The daily-summary, rain-start and temp-swing senders all read these columns
-- and skip any send whose local hour falls inside the window (see
-- workers/temp-swing.ts `isQuietHour`). smallint keeps the rows tiny; the CHECK
-- rejects out-of-range hours at the DB boundary so a bad client can't persist
-- a window no sender will interpret.

ALTER TABLE push_subs
  ADD COLUMN IF NOT EXISTS quiet_from SMALLINT,
  ADD COLUMN IF NOT EXISTS quiet_to   SMALLINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'push_subs_quiet_hours_range'
  ) THEN
    ALTER TABLE push_subs
      ADD CONSTRAINT push_subs_quiet_hours_range
      CHECK (
        (quiet_from IS NULL OR (quiet_from BETWEEN 0 AND 23)) AND
        (quiet_to   IS NULL OR (quiet_to   BETWEEN 0 AND 23))
      );
  END IF;
END$$;
