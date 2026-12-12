import { describe, expect, it } from "vitest";
import { featureMarks, suggestedFeatures, type FeatureEvidence } from "./feature-marks";

const none: FeatureEvidence = {
  vitals: null,
  scroll: null,
  problems: null,
  identify: null,
  events: null,
  payments: null,
  revenue: { kind: "setup" },
  crawlers: { kind: "off" },
};
const at = new Date("2026-12-09T10:00:00Z");

describe("featureMarks", () => {
  it("marks nothing on a site that has sent nothing", () => {
    expect(featureMarks(none)).toEqual({});
  });

  it("marks each add-on On once its data has come in", () => {
    const marks = featureMarks({ ...none, vitals: at, events: at });
    expect(Object.keys(marks).sort()).toEqual(["events", "vitals"]);
    expect(marks.vitals).toMatchObject({ tone: "good", label: "On" });
  });

  it("leaves a feature unmarked when storage could not say", () => {
    expect(featureMarks({ ...none, scroll: undefined, identify: undefined, payments: undefined, revenue: null })).toEqual({});
  });

  it("tells a crawler key with no report yet apart from crawlers that report", () => {
    expect(featureMarks({ ...none, crawlers: { kind: "waiting", keyDay: "Dec 9" } }).crawlers).toMatchObject({ tone: "waiting", label: "No report yet" });
    expect(featureMarks({ ...none, crawlers: { kind: "receiving", lastDay: "Dec 9" } }).crawlers).toMatchObject({
      tone: "good",
      label: "On",
      detail: "Last report came in Dec 9",
    });
  });

  it("marks payments Connected as soon as something can send a sale, before the first one", () => {
    const marks = featureMarks({ ...none, revenue: { kind: "waiting", listening: [], unfinished: [], keySince: at } });
    expect(marks.revenue).toMatchObject({ tone: "good", label: "Connected" });
  });

  it("marks signed-in users, key actions and payments On once the site sends them (nexus-ui.com, Dec 12)", () => {
    const marks = featureMarks(
      {
        ...none,
        identify: at,
        events: at,
        payments: new Date("2026-12-11T15:58:00Z"),
        revenue: { kind: "waiting", listening: [{ provider: "dodo", since: at }], unfinished: [], keySince: null },
      },
      "Asia/Kolkata",
      new Date("2026-12-12T05:00:00Z"),
    );
    expect(marks.identify).toMatchObject({ tone: "good", label: "On" });
    expect(marks.events).toMatchObject({ tone: "good", label: "On" });
    expect(marks.revenue).toEqual({ tone: "good", label: "On", detail: "Last sale came in Dec 11" });
  });

  it("marks payments On from a sale even when no provider is connected any more", () => {
    expect(featureMarks({ ...none, payments: at }).revenue).toMatchObject({ tone: "good", label: "On" });
  });

  it("names the sale's day in the site's time zone", () => {
    const lateUtc = new Date("2026-12-10T20:00:00Z");
    expect(featureMarks({ ...none, payments: lateUtc }, "Asia/Kolkata", lateUtc).revenue?.detail).toBe("Last sale came in Dec 11");
    expect(featureMarks({ ...none, payments: lateUtc }, "UTC", lateUtc).revenue?.detail).toBe("Last sale came in Dec 10");
  });
});

describe("suggestedFeatures", () => {
  const on = { tone: "good" as const, label: "On", detail: "" };

  it("ticks everything not set up yet on a live site, never the script", () => {
    expect(suggestedFeatures({ vitals: on, events: on, revenue: on, crawlers: on }, true)).toEqual(["scroll", "problems", "identify"]);
  });

  it("ticks nothing extra before the site is live", () => {
    expect(suggestedFeatures({}, false)).toEqual([]);
  });
});
