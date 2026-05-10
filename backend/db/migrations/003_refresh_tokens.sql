-- Refresh-token rotation backing table.
-- jti = unique id baked into the JWT; token_hash = SHA-256 of the token string.
-- We store the hash, never the plaintext.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  jti          TEXT PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL,
  issued_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at      TIMESTAMPTZ,
  revoked_at   TIMESTAMPTZ,
  expires_at   TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user ON refresh_tokens(user_id) WHERE revoked_at IS NULL;
