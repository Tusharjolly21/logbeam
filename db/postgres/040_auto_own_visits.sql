-- Own visits left out automatically. While a team member uses the dashboard, LogBeam keeps a rule for the network
-- they are on (an IPv6 /64 or an IPv4 address) on each site of the workspace that has this switched on, and renews
-- it every few minutes. A rule nobody renews lapses (packages/sites/src/exclusions.ts AUTO_RULE_TTL_MS), since the
-- provider hands the network to someone else. This replaces adding "your own visits" by hand every day, which broke
-- each time the provider moved the household to a new IPv6 network.
ALTER TABLE site_exclusions ADD COLUMN IF NOT EXISTS auto boolean NOT NULL DEFAULT false;
ALTER TABLE site_exclusions ADD COLUMN IF NOT EXISTS seen_at timestamptz;

-- A row here switches it on for the site.
CREATE TABLE IF NOT EXISTS site_auto_own_visits (
  site_id    text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Sites whose owner already left out an address wanted their own visits gone: switch it on for them.
INSERT INTO site_auto_own_visits (site_id)
SELECT DISTINCT site_id FROM site_exclusions WHERE kind = 'ip'
ON CONFLICT DO NOTHING;
