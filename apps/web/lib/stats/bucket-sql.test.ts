import { describe, expect, it } from "vitest";
import { bucketSql } from "./bucket-sql";

describe("bucketSql", () => {
  it("starts hours and days in the site's time zone", () => {
    expect(bucketSql("hour")).toBe("formatDateTime(toStartOfHour(ts, {tz:String}), '%Y-%m-%dT%H:%i:%SZ', 'UTC')");
    expect(bucketSql("day")).toContain("toStartOfDay(ts, {tz:String})");
  });

  it("starts weeks on local Monday and months on the local 1st, never before the range", () => {
    expect(bucketSql("week")).toBe(
      "formatDateTime(toDateTime(greatest(toUnixTimestamp(toDateTime(toMonday(ts, {tz:String}), {tz:String})), toUnixTimestamp(toDateTime({start:DateTime64(3, 'UTC')}))), 'UTC'), '%Y-%m-%dT%H:%i:%SZ', 'UTC')",
    );
    expect(bucketSql("month", "from")).toContain("toStartOfMonth(ts, {tz:String})");
    expect(bucketSql("month", "from")).toContain("{from:DateTime64(3, 'UTC')}");
  });
});
