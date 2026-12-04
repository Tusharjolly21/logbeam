-- Goal definitions. Conversions are computed from ClickHouse events at query time.
CREATE TABLE IF NOT EXISTS goals (
  id         text PRIMARY KEY,
  site_id    text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('page', 'event')),
  match      text NOT NULL CHECK (length(match) BETWEEN 1 AND 200),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS goals_site_kind_match_idx ON goals (site_id, kind, match);
