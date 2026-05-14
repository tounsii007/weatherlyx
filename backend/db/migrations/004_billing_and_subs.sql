-- Premium tier plumbing
--   users.stripe_customer_id — set on first checkout, used by Stripe webhook
--                              to find the user when subscription state changes.
--   dwd_regions             — DWD warnapp JSON identifies regions by name only;
--                              we store the centroid/polygon for those names
--                              so each ingested warning can be anchored in space.
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_since TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS dwd_regions (
  name        TEXT PRIMARY KEY,
  state_short CHAR(2),
  geom        GEOGRAPHY(MULTIPOLYGON, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS dwd_regions_geom_gix ON dwd_regions USING GIST (geom);

-- AI usage ledger (lightweight; we already rate-limit in Redis but this
-- gives us a queryable audit trail for cost analysis and admin reports).
CREATE TABLE IF NOT EXISTS ai_usage (
  user_id    UUID,
  ip         INET,
  at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  tier       TEXT NOT NULL,
  locale     TEXT NOT NULL,
  audience   TEXT NOT NULL,
  tokens_in  INTEGER,
  tokens_out INTEGER,
  cache_hit  BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS ai_usage_at ON ai_usage (at);
