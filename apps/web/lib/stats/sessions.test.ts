import { describe, expect, it } from "vitest";
import { bounceRate, NO_ENGAGEMENT, sessionize, summarizeSessions, type SessionEvent } from "./sessions";

const at = (hhmmss: string) => Date.parse(`2026-12-04T${hhmmss}Z`);
const pv = (id: string, time: string): SessionEvent => ({ id, t: at(time), kind: "pageview" });
const ev = (id: string, time: string): SessionEvent => ({ id, t: at(time), kind: "event" });

describe("sessionize", () => {
  it("keeps events less than 30 minutes apart in one session", () => {
    const [s, ...rest] = sessionize([pv("a", "10:00:00"), pv("b", "10:29:59"), ev("c", "10:59:00")]);
    expect(rest).toEqual([]);
    expect(s).toEqual({ start: at("10:00:00"), end: at("10:59:00"), pageviews: 2, events: 1 });
  });

  it("starts a new session after a gap of more than 30 minutes", () => {
    expect(sessionize([pv("a", "10:00:00"), pv("b", "10:30:00")])).toHaveLength(1);
    expect(sessionize([pv("a", "10:00:00"), pv("b", "10:30:01")])).toHaveLength(2);
  });

  it("sorts by time and counts a retried event once", () => {
    const [s] = sessionize([pv("b", "10:01:00"), pv("a", "10:00:00"), pv("b", "10:01:00")]);
    expect(s).toMatchObject({ start: at("10:00:00"), end: at("10:01:00"), pageviews: 2 });
  });

  it("returns nothing for no events", () => {
    expect(sessionize([])).toEqual([]);
  });
});

describe("summarizeSessions", () => {
  it("counts bounces and takes the median duration of sessions with 2+ events", () => {
    const sessions = [
      ...sessionize([pv("a", "10:00:00")]), // bounce
      ...sessionize([pv("b", "11:00:00"), pv("c", "11:00:10")]), // 10 s
      ...sessionize([pv("d", "12:00:00"), ev("e", "12:01:00")]), // 60 s, event so not a bounce
      ...sessionize([pv("f", "13:00:00"), pv("g", "13:02:00")]), // 120 s
    ];
    expect(summarizeSessions(sessions)).toEqual({ sessions: 4, bounces: 1, medianDurationSeconds: 60 });
  });

  it("has no duration when every session is a single event", () => {
    expect(summarizeSessions(sessionize([pv("a", "10:00:00")]))).toEqual({ sessions: 1, bounces: 1, medianDurationSeconds: null });
  });

  it("treats a lone custom event as a session that is not a bounce", () => {
    expect(summarizeSessions(sessionize([ev("a", "10:00:00")]))).toEqual({ sessions: 1, bounces: 0, medianDurationSeconds: null });
  });
});

describe("bounceRate", () => {
  it("is null without sessions", () => {
    expect(bounceRate(NO_ENGAGEMENT)).toBeNull();
    expect(bounceRate({ sessions: 4, bounces: 1, medianDurationSeconds: null })).toBe(0.25);
  });
});
