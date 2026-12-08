-- Saved segments: a named set of report filters on one site ("Blog readers outside India"), shared
-- with everyone in the site's workspace. `filters` is the filters' query string, e.g.
-- "fc_page=%2Fblog&fn_country=IN", so it is read back with the same rules as a page URL.
CREATE TABLE IF NOT EXISTS segments (
  id         text PRIMARY KEY,
  site_id    text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  filters    text NOT NULL CHECK (char_length(filters) BETWEEN 1 AND 40000),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One name per site, whatever its case.
CREATE UNIQUE INDEX IF NOT EXISTS segments_site_name_idx ON segments (site_id, lower(name));
