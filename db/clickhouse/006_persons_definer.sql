-- People's materialized views run as the user who made them (SQL SECURITY DEFINER), not as whoever inserts.
--
-- 005 created person_aliases_mv and person_properties_mv without a SQL SECURITY clause. Newer ClickHouse
-- (ClickHouse Cloud included) then checks the inserting user's own rights while it pushes rows into a view:
-- the ingestion login, which may only INSERT into events, was refused with "Not enough privileges ... SELECT
-- (site_id, visitor_id, user_id, ts) ON logbeam.events: while pushing to view logbeam.person_aliases_mv".
-- The events were kept, but the views wrote nothing, so the People page stayed empty, and every insert
-- reported an error (so the queue retried it).
--
-- With DEFINER the views use the rights of the migration's user, which made them, so the ingestion and
-- import logins keep their narrow grants (INSERT on events only).
ALTER TABLE logbeam.person_aliases_mv MODIFY SQL SECURITY DEFINER DEFINER = CURRENT_USER;

ALTER TABLE logbeam.person_properties_mv MODIFY SQL SECURITY DEFINER DEFINER = CURRENT_USER;

-- Fill the people tables from events the views missed. Safe to repeat and to overlap with rows the views
-- write meanwhile: person_aliases keeps the earliest id and the min/max times, and person_properties keeps
-- the newest value per key, however many times a row arrives.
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
