-- Requests made to a site by known AI crawlers, reported by the site's own server
-- (services/crawlerd). Visitors never appear here: crawlers do not run the tracking script.
CREATE TABLE IF NOT EXISTS logbeam.crawler_requests
(
    event_id  String,
    site_id   String,
    ts        DateTime64(3, 'UTC'),
    host      String,
    path      String,
    provider  LowCardinality(String),
    crawler   LowCardinality(String),
    purpose   LowCardinality(String),
    status    UInt16
)
ENGINE = ReplacingMergeTree
PARTITION BY toYYYYMM(ts)
ORDER BY (site_id, ts, event_id)
-- The longest plan retention (48 months). Shorter plans are purged by the retention job.
TTL toDateTime(ts) + INTERVAL 48 MONTH;
