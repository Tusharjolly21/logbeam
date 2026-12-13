import { describe, expect, it } from "vitest";
import { demoIncidents, demoJobs, demoSignals } from "./demo-reader";
import { healthSummary, incidentView, jobRows, problemSignals, signalLabel } from "./health";
import type { IncidentRecord, JobTraces, SignalRecord } from "./types";

const NOW = new Date("2026-12-13T09:00:00Z");
const HOUR = 3_600_000;
const ago = (h: number) => new Date(NOW.getTime() - h * HOUR);

const incident = (p: Partial<IncidentRecord>): IncidentRecord => ({
  siteId: "s1",
  domain: "a.dev",
  workspaceName: "A",
  owner: { id: "u1", email: "a@x.com" },
  kind: "stopped",
  reason: "",
  detail: "",
  lastEventAt: ago(5),
  usualPerHour: 12.4,
  startedAt: ago(3),
  notifiedAt: ago(3),
  resolvedAt: null,
  ...p,
});
const signal = (p: Partial<SignalRecord>): SignalRecord => ({
  siteId: "s1",
  domain: "a.dev",
  owner: null,
  signal: "origin_not_allowed",
  detail: "",
  firstSeenAt: ago(48),
  lastSeenAt: ago(1),
  seen: 3,
  ...p,
});
const traces: JobTraces = {
  usageCountedAt: ago(0.5),
  reportSentAt: null,
  reportsLastWeek: 0,
  usageAlertAt: ago(100),
  trafficAlertAt: null,
  healthEmailAt: ago(3),
  exports: { total: 0, failing: 0, lastRunAt: null },
};

describe("admin system health", () => {
  it("says what each signal means in plain words", () => {
    expect(signalLabel("origin_not_allowed", "https://shop.example")).toBe("Visits from https://shop.example, not an allowed address");
    expect(signalLabel("invalid_batch")).toBe("Data LogBeam cannot read");
    expect(signalLabel("something_new")).toBe("something_new");
  });

  it("describes stopped and refused problems", () => {
    expect(incidentView(incident({}))).toMatchObject({ open: true, title: "Stopped counting", detail: "No visits, usually about 12 an hour" });
    expect(incidentView(incident({ kind: "refused", reason: "url_origin_mismatch", resolvedAt: ago(1) }))).toMatchObject({
      open: false,
      title: "Turning visits away",
      detail: "Page addresses on another domain than the page",
    });
  });

  it("keeps refusals and missing ids, unless the site has sent ids since", () => {
    const rows = problemSignals([
      signal({ siteId: "s1", signal: "ids_missing", lastSeenAt: ago(5) }),
      signal({ siteId: "s1", signal: "ids_present", lastSeenAt: ago(2) }),
      signal({ siteId: "s2", signal: "ids_missing", lastSeenAt: ago(3) }),
      signal({ siteId: "s3", signal: "invalid_json", lastSeenAt: ago(0.5) }),
    ]);
    expect(rows.map((s) => `${s.siteId}:${s.signal}`)).toEqual(["s3:invalid_json", "s2:ids_missing"]);
  });

  it("flags only jobs that are expected to leave a trace", () => {
    const states = Object.fromEntries(jobRows(traces, NOW).map((j) => [j.key, j.state]));
    expect(states).toEqual({ usage: "good", health: "sent", traffic: "quiet", reports: "quiet", limits: "sent", exports: "quiet" });
    const late = jobRows({ ...traces, usageCountedAt: ago(3), exports: { total: 2, failing: 1, lastRunAt: ago(1) } }, NOW);
    expect(late.filter((j) => j.state === "late" || j.state === "failing").map((j) => [j.key, j.state])).toEqual([
      ["usage", "late"],
      ["exports", "failing"],
    ]);
    expect(late.find((j) => j.key === "exports")!.note).toBe("2 set up, 1 stopped with an error");
  });

  it("sums up the page", () => {
    const views = [incident({}), incident({ siteId: "s2", kind: "refused", reason: "invalid_json", notifiedAt: null }), incident({ siteId: "s3", resolvedAt: ago(10) })].map(incidentView);
    const signals = [signal({ lastSeenAt: ago(2) }), signal({ siteId: "s2", lastSeenAt: ago(30) })];
    expect(healthSummary(views, signals, jobRows(traces, NOW), NOW)).toEqual({
      open: 2,
      stopped: 1,
      refused: 1,
      fixed: 1,
      signalsToday: 1,
      notEmailed: 1,
      jobsNeedingLook: 0,
    });
  });

  it("has demo data for every part of the page", () => {
    expect(demoIncidents(NOW).filter((i) => !i.resolvedAt)).toHaveLength(2);
    expect(problemSignals(demoSignals(NOW)).length).toBeGreaterThan(2);
    expect(jobRows(demoJobs(NOW), NOW).some((j) => j.state === "failing")).toBe(true);
  });
});
