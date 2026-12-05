-- One public, read-only share link per site. The token is the secret in the URL (/share/<token>).
CREATE TABLE IF NOT EXISTS site_share_links (
  site_id    text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  token      text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
