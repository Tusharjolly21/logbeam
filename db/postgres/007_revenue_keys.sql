-- One secret revenue key per site. It lets the site's server record purchases and refunds
-- (POST /v1/revenue). Only a SHA-256 hash of the key is stored; rotating replaces the row.
CREATE TABLE IF NOT EXISTS site_revenue_keys (
  site_id        text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  key_hash       text NOT NULL UNIQUE,
  display_prefix text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
