import type { Interval } from "../range";

const LOCAL_START: Record<Interval, string> = {
  hour: "toStartOfHour(ts, {tz:String})",
  day: "toStartOfDay(ts, {tz:String})",
  // toMonday and toStartOfMonth give a Date in the site's calendar; its midnight there is the bucket's start.
  week: "toDateTime(toMonday(ts, {tz:String}), {tz:String})",
  month: "toDateTime(toStartOfMonth(ts, {tz:String}), {tz:String})",
};

/**
 * ClickHouse expression for the start of the chart bucket each row's `ts` falls in, as ISO text in UTC (the key
 * `fillSeries` matches on). Hours and days follow the site's time zone ({tz:String}); weeks start on Monday and months
 * on the 1st, local, and a week or month that began before the range is cut to the range's start (`startParam`), as
 * in `rangeBucket` and `buckets`. Only these constant strings and the parameter name go into the SQL.
 */
export function bucketSql(interval: Interval, startParam = "start"): string {
  const local = LOCAL_START[interval];
  const start =
    interval === "week" || interval === "month"
      ? `toDateTime(greatest(toUnixTimestamp(${local}), toUnixTimestamp(toDateTime({${startParam}:DateTime64(3, 'UTC')}))), 'UTC')`
      : local;
  return `formatDateTime(${start}, '%Y-%m-%dT%H:%i:%SZ', 'UTC')`;
}
