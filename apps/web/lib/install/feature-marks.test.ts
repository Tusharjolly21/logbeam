import { describe, expect, it } from "vitest";
import { featureMarks, type FeatureEvidence } from "./feature-marks";

const none: FeatureEvidence = { vitals: null, scroll: null, problems: null, identify: null, events: null, revenue: { kind: "setup" }, crawlers: { kind: "off" } };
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
    expect(featureMarks({ ...none, scroll: undefined, identify: undefined, revenue: null })).toEqual({});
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
});
