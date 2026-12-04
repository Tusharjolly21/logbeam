-- Workspace access tokens for the read-only MCP server and API. Only a SHA-256 hash of the secret is stored.
-- site_ids is the explicit allowlist of sites the token can read; sites are checked against the workspace on every use.
CREATE TABLE IF NOT EXISTS access_tokens (
  id             text PRIMARY KEY,
  workspace_id   text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  created_by     text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  site_ids       text[] NOT NULL CHECK (cardinality(site_ids) > 0),
  scopes         text[] NOT NULL CHECK (cardinality(scopes) > 0 AND scopes <@ ARRAY['analytics:read']),
  display_prefix text NOT NULL,
  secret_hash    text NOT NULL UNIQUE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz,
  last_used_at   timestamptz,
  revoked_at     timestamptz
);
CREATE INDEX IF NOT EXISTS access_tokens_workspace_idx ON access_tokens (workspace_id, created_at DESC);
