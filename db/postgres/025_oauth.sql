-- OAuth 2.1 for the MCP server (packages/oauth), so Claude.ai, Claude Desktop and other MCP clients can
-- connect by signing in instead of pasting an access token.
--
-- oauth_clients: apps registered through Dynamic Client Registration (RFC 7591). All are public clients
-- (no secret; PKCE protects the code exchange). Anyone can register, so a client grants nothing by itself.
CREATE TABLE IF NOT EXISTS oauth_clients (
  id            text PRIMARY KEY,
  name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  redirect_uris text[] NOT NULL CHECK (cardinality(redirect_uris) BETWEEN 1 AND 10),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- oauth_grants: one per approval on the consent page. Like an access token: an explicit site list and
-- scopes, acting as the user who approved, never more than that user can do now.
CREATE TABLE IF NOT EXISTS oauth_grants (
  id           text PRIMARY KEY,
  client_id    text NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_ids     text[] NOT NULL CHECK (cardinality(site_ids) > 0),
  scopes       text[] NOT NULL CHECK (cardinality(scopes) > 0 AND scopes <@ ARRAY['analytics:read', 'analytics:write']),
  -- The MCP server URL the tokens are for (RFC 8707 audience).
  resource     text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
CREATE INDEX IF NOT EXISTS oauth_grants_workspace_idx ON oauth_grants (workspace_id, created_at DESC);

-- oauth_tokens: authorization codes, access tokens and refresh tokens of a grant, by SHA-256 hash.
-- Codes and refresh tokens are single use (used_at); using one twice revokes the grant.
CREATE TABLE IF NOT EXISTS oauth_tokens (
  hash           text PRIMARY KEY,
  kind           text NOT NULL CHECK (kind IN ('code', 'access', 'refresh')),
  grant_id       text NOT NULL REFERENCES oauth_grants(id) ON DELETE CASCADE,
  expires_at     timestamptz NOT NULL,
  used_at        timestamptz,
  -- Codes only: where the code was sent and the PKCE challenge (S256) it must be redeemed with.
  redirect_uri   text,
  code_challenge text,
  CHECK ((kind = 'code') = (redirect_uri IS NOT NULL AND code_challenge IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS oauth_tokens_grant_idx ON oauth_tokens (grant_id);
CREATE INDEX IF NOT EXISTS oauth_tokens_expiry_idx ON oauth_tokens (expires_at);
