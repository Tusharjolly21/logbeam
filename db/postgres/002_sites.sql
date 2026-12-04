-- Sites belong to a workspace. public_key is what the tracking script sends; it is not a secret.
CREATE TABLE IF NOT EXISTS sites (
  id              text PRIMARY KEY,
  workspace_id    text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  domain          text NOT NULL,
  name            text NOT NULL,
  public_key      text NOT NULL UNIQUE,
  mode            text NOT NULL DEFAULT 'private' CHECK (mode IN ('private', 'product')),
  allowed_origins text[] NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS sites_workspace_domain_idx ON sites (workspace_id, lower(domain));
CREATE INDEX IF NOT EXISTS sites_workspace_idx ON sites (workspace_id, created_at);
