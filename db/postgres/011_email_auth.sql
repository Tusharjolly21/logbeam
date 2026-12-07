-- Email verification and password reset (packages/auth).
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

-- Single-use emailed tokens. Only a SHA-256 hash is stored, so a database leak cannot be replayed as links.
CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    text NOT NULL CHECK (purpose IN ('password_reset', 'email_verification')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_tokens_user_idx ON auth_tokens (user_id, purpose);
