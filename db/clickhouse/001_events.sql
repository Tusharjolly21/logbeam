CREATE DATABASE IF NOT EXISTS logbeam;

CREATE TABLE IF NOT EXISTS logbeam.events
(
    event_id    String,
    site_id     String,
    ts          DateTime64(3, 'UTC'),
    type        LowCardinality(String),
    name        String,
    host        String,
    path        String,
    referrer    String,
    utm         Map(String, String),
    country     LowCardinality(String),
    device      LowCardinality(String) DEFAULT '',
    browser     LowCardinality(String) DEFAULT '',
    os          LowCardinality(String) DEFAULT '',
    visitor_id  String,
    session_id  String,
    user_id     String,
    props       String
)
ENGINE = ReplacingMergeTree
PARTITION BY toYYYYMM(ts)
ORDER BY (site_id, ts, event_id);
