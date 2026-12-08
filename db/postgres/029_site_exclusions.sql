-- Per-site exclusion rules ("shields"): traffic the collector drops before storing anything, such as
-- the owner's own visits (ip), an admin area (path), a country, or a staging hostname. See
-- packages/sites/src/exclusions.ts for the value formats. They apply from the moment they are saved.
CREATE TABLE IF NOT EXISTS site_exclusions (
  id         text PRIMARY KEY,
  site_id    text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('ip', 'path', 'country', 'hostname')),
  value      text NOT NULL CHECK (char_length(value) BETWEEN 1 AND 512),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One copy of a rule per site; values are stored normalized, so plain equality is enough.
CREATE UNIQUE INDEX IF NOT EXISTS site_exclusions_rule_idx ON site_exclusions (site_id, kind, value);
