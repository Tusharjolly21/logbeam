import { describe, expect, it } from "vitest";
import { handleCollect, type CollectorDeps, type EventRow, type Site } from "./collect";

const UA = "Mozilla/5.0 (Macintosh) AppleWebKit/605 Safari/605";
const ORIGIN = "https://example.com";
const id = (n: number) => `123e4567-e89b-42d3-a456-42661417400${n}`;

function setup(site: Site | null = { id: "s1", mode: "private", allowedOrigins: [ORIGIN] }) {
  const queued: EventRow[] = [];
  const deps: CollectorDeps = {
    getSite: async (k) => (k === "lb_live_x" ? site : null),
    enqueue: async (rows) => void queued.push(...rows),
    hashSecret: "secret",
    now: () => new Date("2026-12-04T10:00:00Z"),
  };
  return { deps, queued };
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://collect.logbeam.io/v1/events", {
    method: "POST",
    headers: { origin: ORIGIN, "user-agent": UA, "x-logbeam-key": "lb_live_x", "cf-connecting-ip": "9.9.9.9", ...headers },
    body: JSON.stringify(body),
  });
}
const pv = (n = 1) => ({ event_id: id(n), type: "pageview", url: `${ORIGIN}/pricing?utm_source=x&secret=1#h` });

describe("handleCollect", () => {
  it("accepts a pageview, sanitizes the url and never stores the ip", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 1, receipt_version: 1 });
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ path: "/pricing", utm: { utm_source: "x" }, name: "page_view" });
    expect(JSON.stringify(queued[0])).not.toContain("9.9.9.9");
    expect(queued[0]!.visitor_id).toHaveLength(32);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  });

  it("rejects unknown keys and wrong origins", async () => {
    const { deps, queued } = setup();
    expect((await handleCollect(post({}, { "x-logbeam-key": "nope" }), deps)).status).toBe(401);
    expect((await handleCollect(post({ schema_version: 1, events: [pv()] }, { origin: "https://evil.com" }), deps)).status).toBe(403);
    expect(queued).toHaveLength(0);
  });

  it("answers preflight only for allowed origins", async () => {
    const { deps } = setup();
    const ok = new Request("https://collect.logbeam.io/v1/events", { method: "OPTIONS", headers: { origin: ORIGIN, "x-logbeam-key": "lb_live_x" } });
    expect((await handleCollect(ok, deps)).status).toBe(204);
    const bad = new Request("https://collect.logbeam.io/v1/events", { method: "OPTIONS", headers: { origin: "https://evil.com", "x-logbeam-key": "lb_live_x" } });
    expect((await handleCollect(bad, deps)).status).toBe(403);
  });

  it("drops bots quietly without storing", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }, { "user-agent": "Mozilla/5.0 (compatible; GPTBot/1.0)" }), deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
    expect(queued).toHaveLength(0);
  });

  it("rejects bad batches and mismatched event urls", async () => {
    const { deps } = setup();
    expect((await handleCollect(post({ schema_version: 1, events: [] }), deps)).status).toBe(400);
    const other = { ...pv(), url: "https://other.com/x" };
    expect((await handleCollect(post({ schema_version: 1, events: [other] }), deps)).status).toBe(400);
  });

  it("private mode refuses identify and client ids; product mode requires anonymous_id", async () => {
    const priv = setup();
    const ident = { event_id: id(2), type: "identify", url: ORIGIN + "/", user_id: "u1" };
    expect((await handleCollect(post({ schema_version: 1, events: [ident] }), priv.deps)).status).toBe(400);
    const prod = setup({ id: "s2", mode: "product", allowedOrigins: [ORIGIN] });
    expect((await handleCollect(post({ schema_version: 1, events: [pv()] }), prod.deps)).status).toBe(400);
    const withId = { ...pv(3), anonymous_id: "anon_1", session_id: "sess_1" };
    const res = await handleCollect(post({ schema_version: 1, events: [withId] }), prod.deps);
    expect(res.status).toBe(202);
    expect(prod.queued[0]).toMatchObject({ visitor_id: "anon_1", session_id: "sess_1" });
  });

  it("returns 503 with retry-after when the queue fails", async () => {
    const { deps } = setup();
    deps.enqueue = async () => { throw new Error("down"); };
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("5");
  });
});
