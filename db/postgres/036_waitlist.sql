-- The waitlist (apps/web/lib/waitlist): emails left on /waitlist while LogBeam is not yet open for new accounts.
-- One row per address, lower-cased, so joining twice changes nothing. leave_token_hash is SHA-256 of the random
-- token in the "leave the list" link of the welcome email: the token itself is never stored.
CREATE TABLE IF NOT EXISTS waitlist_entries (
  email            text PRIMARY KEY CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254),
  -- The public page the visitor came from (a path such as /pricing), or '' when unknown.
  source           text NOT NULL DEFAULT '' CHECK (char_length(source) <= 200),
  leave_token_hash text NOT NULL UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS waitlist_entries_created_idx ON waitlist_entries (created_at);
