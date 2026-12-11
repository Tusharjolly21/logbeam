-- A payment never decides who a browser belongs to: only identify and the site's own events do.
--
-- Purchases and refunds from a payment provider's webhook (Dodo, Stripe, Polar) carry the provider's own
-- customer id (Dodo "cus_…") as user_id, next to the browser's anonymous id from the checkout metadata.
-- person_aliases_mv treated that like identify. A guest who paid first and signed in afterwards (nexus-ui.com
-- sells to guests) had the customer id as the first user id on their browser, so the first-wins rule made
-- the browser belong to "cus_…" for good: the People page showed a bare customer id with no name or email,
-- and their real account, identified a minute later, lost the browser.
--
-- The revenue reports still read user_id on payment rows to tell customers apart; only people ignore it.

-- 1. From now on, payments do not link a browser to a person.
ALTER TABLE logbeam.person_aliases_mv MODIFY QUERY
SELECT site_id, visitor_id, argMinState(user_id, ts) AS person, min(ts) AS first_seen, max(ts) AS last_seen
FROM logbeam.events
WHERE user_id != '' AND visitor_id != '' AND type NOT IN ('purchase', 'refund')
GROUP BY site_id, visitor_id;

-- 2. Forget what payments already linked: every browser that had a payment with a user id is worked out
-- again in step 3. A lightweight delete returns once the rows are gone, so step 3 is never undone by it.
DELETE FROM logbeam.person_aliases
WHERE (site_id, visitor_id) IN (
  SELECT site_id, visitor_id FROM logbeam.events
  WHERE type IN ('purchase', 'refund') AND user_id != '' AND visitor_id != ''
);

-- 3. Link those browsers again from everything but payments. A browser that only ever paid is no person.
-- Safe to repeat and to overlap with rows the view writes meanwhile (argMin, min and max).
INSERT INTO logbeam.person_aliases
SELECT site_id, visitor_id, argMinState(user_id, ts), min(ts), max(ts)
FROM logbeam.events
WHERE user_id != '' AND visitor_id != '' AND type NOT IN ('purchase', 'refund')
  AND (site_id, visitor_id) IN (
    SELECT site_id, visitor_id FROM logbeam.events
    WHERE type IN ('purchase', 'refund') AND user_id != '' AND visitor_id != ''
  )
GROUP BY site_id, visitor_id;
