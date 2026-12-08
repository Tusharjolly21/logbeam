-- People: in Product mode, identify(userId) links a browser's anonymous id (visitor_id) to the site's own
-- user id. Every anonymous id that was ever identified belongs to that person, so their visits before
-- sign-in and on other devices read as one journey. Server events sent with only a user_id are stored
-- with visitor_id 'user:<id>', which is linked the same way.
--
-- person_aliases: one row per (site, anonymous id). The FIRST user id it was identified as wins, so a
-- shared computer that later signs in as someone else does not move the first person's history.
-- first_seen/last_seen cover the events that carried the user id. Read with argMinMerge(person) and
-- GROUP BY, since rows of one key merge in the background.
CREATE TABLE IF NOT EXISTS logbeam.person_aliases
(
    site_id     String,
    visitor_id  String,
    person      AggregateFunction(argMin, String, DateTime64(3, 'UTC')),
    first_seen  SimpleAggregateFunction(min, DateTime64(3, 'UTC')),
    last_seen   SimpleAggregateFunction(max, DateTime64(3, 'UTC'))
)
ENGINE = AggregatingMergeTree
ORDER BY (site_id, visitor_id);

CREATE MATERIALIZED VIEW IF NOT EXISTS logbeam.person_aliases_mv TO logbeam.person_aliases AS
SELECT site_id, visitor_id, argMinState(user_id, ts) AS person, min(ts) AS first_seen, max(ts) AS last_seen
FROM logbeam.events
WHERE user_id != '' AND visitor_id != ''
GROUP BY site_id, visitor_id;

-- person_properties: the traits sent with identify(userId, traits), one row per key. A later identify
-- overwrites the keys it sends and keeps the others. `value` is the key's JSON text. Read with
-- argMax(value, ts) GROUP BY key.
CREATE TABLE IF NOT EXISTS logbeam.person_properties
(
    site_id    String,
    person_id  String,
    key        String,
    value      String,
    ts         DateTime64(3, 'UTC')
)
ENGINE = ReplacingMergeTree(ts)
ORDER BY (site_id, person_id, key);

CREATE MATERIALIZED VIEW IF NOT EXISTS logbeam.person_properties_mv TO logbeam.person_properties AS
SELECT site_id, user_id AS person_id, kv.1 AS key, kv.2 AS value, ts
FROM logbeam.events
ARRAY JOIN JSONExtractKeysAndValuesRaw(props) AS kv
WHERE type = 'identify' AND user_id != '';

-- Finds one person's events without reading the whole site: a person's page is a lookup by anonymous id.
ALTER TABLE logbeam.events ADD INDEX IF NOT EXISTS visitor_bloom visitor_id TYPE bloom_filter(0.01) GRANULARITY 4;

-- Fill both from events stored before this migration. Running it twice changes nothing: argMin, min and
-- max give the same answer for repeated rows, and person_properties keeps one row per key.
INSERT INTO logbeam.person_aliases
SELECT site_id, visitor_id, argMinState(user_id, ts), min(ts), max(ts)
FROM logbeam.events
WHERE user_id != '' AND visitor_id != ''
GROUP BY site_id, visitor_id;

INSERT INTO logbeam.person_properties
SELECT site_id, user_id, kv.1, kv.2, ts
FROM logbeam.events
ARRAY JOIN JSONExtractKeysAndValuesRaw(props) AS kv
WHERE type = 'identify' AND user_id != '';
