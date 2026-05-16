-- Stripe webhook idempotency.
--
-- Stripe retries every webhook for up to 3 days on any non-2xx response,
-- which means a slow-but-eventually-successful handler can be invoked
-- multiple times for the same `event.id`. Without a dedupe table, a
-- `customer.subscription.created` retry double-grants premium and a
-- `customer.subscription.deleted` retry could downgrade a user who had
-- already re-subscribed.
--
-- We persist the event id immediately on first sight; the controller treats
-- any conflict on insert as "already processed → return 200 silently."
-- The 90-day TTL is more than Stripe's longest retry window, so cleaned-up
-- rows can never reappear as ghost duplicates.
CREATE TABLE IF NOT EXISTS stripe_processed_events (
  event_id     TEXT PRIMARY KEY,
  event_type   TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id      UUID REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS stripe_processed_at ON stripe_processed_events (processed_at);
