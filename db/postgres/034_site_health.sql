-- Site health: so a site never stops being counted without its owner hearing about it.
--
-- site_signals: what the collector noticed about a site's tag, one row per site and signal, kept fresh at most every
-- few minutes per collector instance (packages/sites/src/health.ts). Refusals (wrong origin, broken batches) and, for
-- Product mode sites, whether the tag sends visitor ids. `seen` counts recorded sightings, not requests.
CREATE TABLE IF NOT EXISTS site_signals (
  site_id       text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  signal        text NOT NULL CHECK (signal IN (
                  'origin_not_allowed', 'url_origin_mismatch', 'invalid_json', 'invalid_batch',
                  'not_allowed_in_private_mode', 'payload_too_large', 'ids_missing', 'ids_present')),
  -- For origin_not_allowed: the origin that was refused (a checked http(s) origin). Empty otherwise.
  detail        text NOT NULL DEFAULT '' CHECK (char_length(detail) <= 200),
  -- Start of the current streak: reset when a signal comes back after a day without it.
  first_seen_at timestamptz NOT NULL,
  last_seen_at  timestamptz NOT NULL,
  seen          bigint NOT NULL DEFAULT 1,
  PRIMARY KEY (site_id, signal)
);
CREATE INDEX IF NOT EXISTS site_signals_recent_idx ON site_signals (last_seen_at);

-- site_health_incidents: the problem a site has now, or had last (apps/web/lib/site-health), one row per site.
-- The checking job opens it, emails the owners and admins once, and closes it when counting is back.
CREATE TABLE IF NOT EXISTS site_health_incidents (
  site_id     text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('stopped', 'refused')),
  -- For refused: the signal behind it. Empty for stopped.
  reason      text NOT NULL DEFAULT '',
  detail      text NOT NULL DEFAULT '' CHECK (char_length(detail) <= 200),
  -- For stopped: the last counted visit, and how many visits an hour the site usually gets.
  last_event_at timestamptz,
  usual_per_hour double precision,
  started_at  timestamptz NOT NULL,
  -- When this incident's email went out (null: not yet, or held back by the cooldown).
  notified_at timestamptz,
  resolved_at timestamptz,
  -- When any incident of this site last emailed: kept across incidents, so a flapping site emails at most once a day.
  last_notified_at timestamptz
);
CREATE INDEX IF NOT EXISTS site_health_incidents_open_idx ON site_health_incidents (site_id) WHERE resolved_at IS NULL;
