-- Attempt counters shared by every server process (packages/auth postgres-limiter.ts): failed
-- sign-ins, sign-ups and reset/verification emails. key_hash is SHA-256 of the limiter name and
-- key, so no email or IP address is stored. Rows older than a day are deleted as new ones arrive.
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key_hash text NOT NULL,
  at       timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_key_at ON auth_rate_limits (key_hash, at);
CREATE INDEX IF NOT EXISTS auth_rate_limits_at ON auth_rate_limits (at);
