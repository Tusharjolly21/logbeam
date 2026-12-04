-- Funnel definitions: an ordered jsonb array of 2 to 8 steps, each {kind, match, name}
-- copied from a goal when the funnel is saved.
CREATE TABLE IF NOT EXISTS funnels (
  id         text PRIMARY KEY,
  site_id    text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  steps      jsonb NOT NULL CHECK (jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) BETWEEN 2 AND 8),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS funnels_site_name_idx ON funnels (site_id, name);
