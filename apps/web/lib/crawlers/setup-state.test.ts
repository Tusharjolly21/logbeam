import { describe, expect, it } from "vitest";
import { crawlerSetup } from "./setup-state";

const now = new Date("2026-12-10T07:00:00Z");
const key = new Date("2026-12-08T09:00:00Z");
const last = new Date("2026-12-09T22:00:00Z");

describe("crawlerSetup", () => {
  it("is receiving once any crawler request was reported, with its day in the site's zone", () => {
    expect(crawlerSetup(last, key, "UTC", now)).toEqual({ kind: "receiving", lastDay: "Dec 9" });
    expect(crawlerSetup(last, null, "Asia/Kolkata", now)).toEqual({ kind: "receiving", lastDay: "Dec 10" });
  });

  it("is waiting when a key exists but nothing was reported with it", () => {
    expect(crawlerSetup(null, key, "UTC", now)).toEqual({ kind: "waiting", keyDay: "Dec 8" });
    expect(crawlerSetup(undefined, key, "UTC", now)).toEqual({ kind: "waiting", keyDay: "Dec 8" });
  });

  it("is off with no key and no report, or when neither could be read", () => {
    expect(crawlerSetup(null, null, "UTC", now)).toEqual({ kind: "off" });
    expect(crawlerSetup(undefined, undefined, "UTC", now)).toEqual({ kind: "off" });
  });
});
