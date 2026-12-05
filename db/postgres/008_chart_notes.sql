-- Notes pinned to a UTC day of a site's charts, e.g. "Launched on Product Hunt".
CREATE TABLE IF NOT EXISTS chart_notes (
  id         text PRIMARY KEY,
  site_id    text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  day        date NOT NULL,
  text       text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 280),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chart_notes_site_day_idx ON chart_notes (site_id, day);
