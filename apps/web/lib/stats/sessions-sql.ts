import { SESSION_GAP_SECONDS } from "./sessions";

/**
 * ClickHouse form of `sessionize` (sessions.ts): one row per session, with visitor_id, d (local
 * day in {tz:String}), session_no, views, events, started, ended and duration (seconds). Sessions are per
 * visitor-day, split at gaps over 30 minutes. The caller supplies `where` (it must bind the
 * site and range, and select pageviews and custom events).
 *
 * Window functions rather than runningDifference, so the result does not depend on block order.
 * Retried events are counted once through uniqExactIf on event_id.
 */
export function sessionsSql(table: string, where: string): string {
  return `SELECT visitor_id, d, session_no,
       uniqExactIf(event_id, type = 'pageview') AS views,
       uniqExactIf(event_id, type = 'event') AS events,
       min(ts) AS started,
       max(ts) AS ended,
       intDiv(toUnixTimestamp64Milli(max(ts)) - toUnixTimestamp64Milli(min(ts)), 1000) AS duration
FROM (${sessionEventsSql(table, where)})
GROUP BY visitor_id, d, session_no`;
}

/**
 * Every event matching `where`, with visitor_id, d (day in {tz:String}), ts, type, event_id, session_no
 * and the `columns` asked for. Group by (visitor_id, d, session_no) for one row per session.
 * `columns` are constant column names, never user input.
 */
export function sessionEventsSql(table: string, where: string, columns: readonly string[] = []): string {
  // ClickHouse does not substitute query parameters inside a window's PARTITION BY ("Query parameter `tz`
  // was not set"), so the local day is computed in the innermost query and the windows use the column.
  const w = `PARTITION BY visitor_id, d ORDER BY ts, event_id`;
  const extra = columns.map((c) => `, ${c}`).join("");
  return `SELECT visitor_id, d, ts, type, event_id${extra},
         sum(is_new) OVER (${w} ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS session_no
  FROM (
    SELECT visitor_id, d, ts, type, event_id${extra},
           if(toUnixTimestamp64Milli(ts) - toUnixTimestamp64Milli(lagInFrame(ts, 1, ts) OVER (${w} ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)) > ${SESSION_GAP_SECONDS * 1000}, 1, 0) AS is_new
    FROM (SELECT visitor_id, toDate(ts, {tz:String}) AS d, ts, type, event_id${extra} FROM ${table} WHERE ${where})
  )`;
}
