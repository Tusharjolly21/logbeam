-- One secret crawler key per site. It lets the site's server report requests made by AI crawlers
-- (POST /v1/crawlers on the crawler service). Only a SHA-256 hash of the key is stored; rotating
-- replaces the row. Separate from the revenue key so each key can do one thing.
CREATE TABLE IF NOT EXISTS site_crawler_keys (
  site_id        text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  key_hash       text NOT NULL UNIQUE,
  display_prefix text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
