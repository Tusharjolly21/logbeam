-- Plausible's CSV export holds daily totals, not raw events. importd stores them in ClickHouse
-- imported_daily (db/clickhouse/004_imported_daily.sql), tagged with the import's id like events.
-- For these imports the counters count days: rows_imported is days stored, rows_overlap days left out
-- because LogBeam already had data for them, rows_skipped CSV lines that could not be read.
ALTER TABLE site_imports DROP CONSTRAINT IF EXISTS site_imports_source_check;
ALTER TABLE site_imports ADD CONSTRAINT site_imports_source_check CHECK (source IN ('umami', 'posthog', 'plausible'));
