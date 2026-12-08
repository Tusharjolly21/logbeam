-- Daily totals imported from tools that export aggregates rather than raw events (Plausible's CSV export,
-- read by services/importd). One row per (day, dimension, value). `date` is the site's own calendar day.
--
-- dimension is one of: total (key ''), page, entry_page, exit_page, source, utm_source, utm_medium,
-- utm_campaign, country, device, browser, os, event. Values use the same labels the collector stores,
-- so imported rows add up with collected ones. Queries always sum(), so the same cell may span rows.
--
-- visitors are unique per day (like LogBeam's own counts), visits are sessions, visit_duration is the
-- total seconds of those visits, events is custom event occurrences (dimension 'event' only).
-- Like events, rows are kept for the workspace's plan retention by the retention job, not a TTL.
CREATE TABLE IF NOT EXISTS logbeam.imported_daily
(
    site_id         String,
    import_id       String,
    date            Date,
    dimension       LowCardinality(String),
    key             String,
    visitors        UInt64,
    pageviews       UInt64,
    visits          UInt64,
    bounces         UInt64,
    visit_duration  UInt64,
    events          UInt64
)
ENGINE = SummingMergeTree
ORDER BY (site_id, dimension, date, key, import_id);
