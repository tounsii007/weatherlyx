-- WeatherlyX initial schema
-- Idempotent (uses IF NOT EXISTS) so the migrator can replay safely.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------- countries ----------
CREATE TABLE IF NOT EXISTS countries (
  code         CHAR(2) PRIMARY KEY,
  name         TEXT NOT NULL,
  continent    CHAR(2),
  capital      TEXT,
  geom         GEOGRAPHY(MULTIPOLYGON, 4326)
);

-- ---------- places ----------
CREATE TABLE IF NOT EXISTS places (
  id            BIGINT PRIMARY KEY,
  name          TEXT NOT NULL,
  ascii_name    TEXT NOT NULL,
  country_code  CHAR(2) NOT NULL,
  admin1        TEXT,
  admin2        TEXT,
  population    INTEGER,
  feature_class CHAR(1),
  feature_code  TEXT,
  geom          GEOGRAPHY(POINT, 4326) NOT NULL,
  timezone      TEXT NOT NULL DEFAULT 'UTC',
  names_i18n    JSONB NOT NULL DEFAULT '{}'::jsonb,
  popularity    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS places_geom_gix    ON places USING GIST  (geom);
CREATE INDEX IF NOT EXISTS places_ascii_trgm  ON places USING GIN   (ascii_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS places_name_trgm   ON places USING GIN   (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS places_country     ON places             (country_code);
CREATE INDEX IF NOT EXISTS places_pop         ON places             ((COALESCE(popularity, 0) + COALESCE(population, 0) / 1000) DESC);

-- ---------- users ----------
CREATE TABLE IF NOT EXISTS users (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  locale         TEXT NOT NULL DEFAULT 'en',
  units          TEXT NOT NULL DEFAULT 'metric',
  tier           TEXT NOT NULL DEFAULT 'free',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- favorites ----------
CREATE TABLE IF NOT EXISTS favorites (
  user_id   UUID   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id  BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  sort      INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, place_id)
);

-- ---------- weather history (partitioned monthly) ----------
CREATE TABLE IF NOT EXISTS weather_history (
  place_id     BIGINT NOT NULL,
  observed_at  TIMESTAMPTZ NOT NULL,
  provider     TEXT NOT NULL,
  payload      JSONB NOT NULL,
  PRIMARY KEY (place_id, observed_at, provider)
) PARTITION BY RANGE (observed_at);

-- ---------- alerts ----------
CREATE TABLE IF NOT EXISTS alerts (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  source      TEXT NOT NULL,
  severity    TEXT NOT NULL,
  category    TEXT NOT NULL,
  certainty   TEXT NOT NULL DEFAULT 'unknown',
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ,
  headline    TEXT NOT NULL,
  body        TEXT NOT NULL,
  areas       TEXT[] NOT NULL DEFAULT '{}',
  geom        GEOGRAPHY(MULTIPOLYGON, 4326) NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alerts_geom_gix    ON alerts USING GIST (geom);
CREATE INDEX IF NOT EXISTS alerts_active      ON alerts (starts_at, ends_at);

-- ---------- push subscriptions ----------
CREATE TABLE IF NOT EXISTS push_subs (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
  platform   TEXT NOT NULL CHECK (platform IN ('web','ios','android')),
  token      TEXT NOT NULL,
  place_id   BIGINT REFERENCES places(id) ON DELETE CASCADE,
  types      TEXT[] NOT NULL DEFAULT '{severe}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subs_user_place ON push_subs (user_id, place_id);

-- ---------- ai summaries ----------
CREATE TABLE IF NOT EXISTS ai_summaries (
  place_id   BIGINT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  locale     TEXT NOT NULL,
  hash       TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (place_id, locale, hash)
);
