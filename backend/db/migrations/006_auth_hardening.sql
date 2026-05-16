-- Authentication hardening.
--
-- Two new tables:
--   1. auth_failed_attempts — per-email + per-IP rolling counter. A login that
--      fails on a known email increments BOTH rows; once either crosses the
--      lockout threshold the AuthService rejects further attempts for the
--      configured window. The dual axis blocks "credential stuffing" (one IP,
--      many emails) and "targeted spray" (one email, many IPs) symmetrically.
--   2. audit_log — append-only record of security-sensitive actions
--      (login success/failure, password change, premium grant, push sub,
--      refresh-token revoke). Indexed by (user_id, at) for fast user-history
--      lookups and by (at) for a chronological feed.
--
-- Both have a small partial index to keep the working set hot — we only ever
-- query the *recent* tail.

CREATE TABLE IF NOT EXISTS auth_failed_attempts (
  -- One row per (axis, identifier) tuple. axis='email' keys on email,
  -- axis='ip' keys on the IP address. We pivot in the service.
  axis        TEXT NOT NULL CHECK (axis IN ('email', 'ip')),
  identifier  TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  first_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  PRIMARY KEY (axis, identifier)
);
CREATE INDEX IF NOT EXISTS auth_failed_locked
  ON auth_failed_attempts (locked_until)
  WHERE locked_until IS NOT NULL;

CREATE TABLE IF NOT EXISTS audit_log (
  id          BIGSERIAL PRIMARY KEY,
  at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  ip          INET,
  action      TEXT NOT NULL,
  -- Structured metadata. Keys vary by action; common ones: email, reason,
  -- user_agent, place_id. Always JSONB so jsonb_path_ops can match patterns.
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_user_at ON audit_log (user_id, at DESC);
CREATE INDEX IF NOT EXISTS audit_log_action_at ON audit_log (action, at DESC);
CREATE INDEX IF NOT EXISTS audit_log_meta_gin ON audit_log USING GIN (meta jsonb_path_ops);
