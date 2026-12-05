import { SESSION_GAP_SECONDS } from "./sessions";

/**
 * ClickHouse form of `sessionize` (sessions.ts): one row per session, with visitor_id, d (UTC
 * day), session_no, views, events, started, ended and duration (seconds). Sessions are per
 * visitor-day, split at gaps over 30 minutes. The caller supplies `where` (it must bind the
 * site and range, and select pageviews and custom events).
 *
 * Window functions rather than runningDifference, so the result does not depend on block order.
 * Retried events are counted once through uniqExactIf on event_id.
 */
export function sessionsSql(table: string, where: string): string {
  const w = `PARTITION BY visitor_id, toDate(ts) ORDER BY ts, event_id`;
  return `SELECT visitor_id, d, session_no,
       uniqExactIf(event_id, type = 'pageview') AS views,
       uniqExactIf(event_id, type = 'event') AS events,
       min(ts) AS started,
       max(ts) AS ended,
       intDiv(toUnixTimestamp64Milli(max(ts)) - toUnixTimestamp64Milli(min(ts)), 1000) AS duration
FROM (
  SELECT visitor_id, d, ts, type, event_id,
         sum(is_new) OVER (PARTITION BY visitor_id, d ORDER BY ts, event_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS session_no
  FROM (
    SELECT visitor_id, toDate(ts) AS d, ts, type, event_id,
           if(toUnixTimestamp64Milli(ts) - toUnixTimestamp64Milli(lagInFrame(ts, 1, ts) OVER (${w} ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)) > ${SESSION_GAP_SECONDS * 1000}, 1, 0) AS is_new
    FROM ${table} WHERE ${where}
  )
)
GROUP BY visitor_id, d, session_no`;
}
