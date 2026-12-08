-- Premium sharing: what a site's public link shows (cards, in page order), an optional password (scrypt hash made
-- by the app; null when the link opens without one) and whether other websites may embed it. A password and
-- embedding never go together: a framed page cannot keep the unlock.
ALTER TABLE site_share_links ADD COLUMN IF NOT EXISTS cards text[] NOT NULL DEFAULT ARRAY['chart', 'pages', 'sources', 'devices', 'countries', 'events', 'active_times'];
ALTER TABLE site_share_links ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE site_share_links ADD COLUMN IF NOT EXISTS embed boolean NOT NULL DEFAULT false;
ALTER TABLE site_share_links DROP CONSTRAINT IF EXISTS site_share_links_cards_check;
ALTER TABLE site_share_links ADD CONSTRAINT site_share_links_cards_check CHECK (cardinality(cards) BETWEEN 1 AND 7);
ALTER TABLE site_share_links DROP CONSTRAINT IF EXISTS site_share_links_embed_check;
ALTER TABLE site_share_links ADD CONSTRAINT site_share_links_embed_check CHECK (NOT (embed AND password_hash IS NOT NULL));
