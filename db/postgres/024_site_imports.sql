-- Imports of raw events from other analytics tools (services/importd). One row per uploaded file.
-- The web app creates the row and a short-lived upload token; importd moves it through running to done or
-- failed and keeps the counters current, so the page can show progress. Undo deletes the rows tagged with
-- the import's id from ClickHouse (events.import_id) and marks it undone.
CREATE TABLE IF NOT EXISTS site_imports (
  id              text PRIMARY KEY,
  site_id         text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  source          text NOT NULL CHECK (source IN ('umami', 'posthog')),
  status          text NOT NULL DEFAULT 'awaiting_upload'
                  CHECK (status IN ('awaiting_upload', 'running', 'done', 'failed', 'undoing', 'undone')),
  file_name       text NOT NULL DEFAULT '',
  created_by      text REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  started_at      timestamptz,
  finished_at     timestamptz,
  rows_read       bigint NOT NULL DEFAULT 0,
  rows_imported   bigint NOT NULL DEFAULT 0,
  -- Rows the source format does not map to LogBeam (performance beacons, autocapture clicks, bad lines).
  rows_skipped    bigint NOT NULL DEFAULT 0,
  -- Rows on or after the day LogBeam started collecting for the site, left out so nothing counts twice.
  rows_overlap    bigint NOT NULL DEFAULT 0,
  cutoff          timestamptz,
  first_ts        timestamptz,
  last_ts         timestamptz,
  error           text
);
CREATE INDEX IF NOT EXISTS site_imports_site_idx ON site_imports (site_id, created_at DESC);
-- At most one import per site runs at a time.
CREATE UNIQUE INDEX IF NOT EXISTS site_imports_one_running_idx ON site_imports (site_id) WHERE status = 'running';
