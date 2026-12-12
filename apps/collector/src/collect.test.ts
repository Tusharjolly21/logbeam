import { describe, expect, it } from "vitest";
import { autoTrack, createLogBeam, type BrowserLike } from "@logbeam/script";
import { compileExclusions, parseExclusion } from "@logbeam/sites";
import { handleCollect, visitorPlace, type CollectorDeps, type EventRow, type Site } from "./collect";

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

  it("private mode: one visitor across UTC midnight while it is the same day in the site's time zone", async () => {
    const at = (iso: string, site: Site) => {
      const { deps, queued } = setup(site);
      return handleCollect(post({ schema_version: 1, events: [pv()] }), { ...deps, now: () => new Date(iso) }).then(() => queued[0]!.visitor_id);
    };
    const la: Site = { id: "s1", mode: "private", allowedOrigins: [ORIGIN], timezone: "America/Los_Angeles" };
    const utc: Site = { id: "s1", mode: "private", allowedOrigins: [ORIGIN] };
    // 15:30 and 16:30 in Los Angeles on Dec 4, either side of UTC midnight.
    expect(await at("2026-12-04T23:30:00Z", la)).toBe(await at("2026-12-05T00:30:00Z", la));
    expect(await at("2026-12-04T23:30:00Z", utc)).not.toBe(await at("2026-12-05T00:30:00Z", utc));
    // Los Angeles midnight is a new day there.
    expect(await at("2026-12-05T07:30:00Z", la)).not.toBe(await at("2026-12-05T08:30:00Z", la));
  });

  it("rejects unknown keys and wrong origins", async () => {
    const { deps, queued } = setup();
    expect((await handleCollect(post({}, { "x-logbeam-key": "nope" }), deps)).status).toBe(401);
    expect((await handleCollect(post({ schema_version: 1, events: [pv()] }, { origin: "https://evil.com" }), deps)).status).toBe(403);
    expect(queued).toHaveLength(0);
  });

  it("answers 503 with retry-after when the site lookup fails", async () => {
    const { deps, queued } = setup();
    deps.getSite = async () => {
      throw new Error("db down");
    };
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("5");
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
    const res = await handleCollect(post({ schema_version: 1, events: [other] }), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_batch", detail: "url_origin_mismatch" });
  });

  it("one bad event never costs the rest of the batch", async () => {
    const { deps, queued } = setup();
    const seen: unknown[] = [];
    deps.onRejected = (siteId, rejected) => seen.push({ siteId, rejected });
    const spaced = { event_id: id(2), type: "event", name: "Sign up", url: ORIGIN + "/" };
    const long = { event_id: id(3), type: "event", name: "note", url: ORIGIN + "/", props: { text: "x".repeat(2000) } };
    const other = { ...pv(4), url: "https://other.com/x" };
    const res = await handleCollect(post({ schema_version: 1, events: [spaced, pv(1), long, other, pv(5)] }), deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({
      accepted: 2,
      receipt_version: 1,
      rejected: [
        { index: 0, error: "invalid event name" },
        { index: 2, error: "props: string too long" },
        { index: 3, error: "url_origin_mismatch" },
      ],
    });
    expect(queued.map((r) => r.event_id)).toEqual([id(1), id(5)]);
    expect(seen).toEqual([{ siteId: "s1", rejected: expect.any(Array) }]);
  });

  it("keeps a visit whose address carries long ad click ids", async () => {
    const { deps, queued } = setup();
    const url = `${ORIGIN}/landing?utm_source=ads&gclid=${"a".repeat(3000)}`;
    const res = await handleCollect(post({ schema_version: 1, events: [{ ...pv(), url, referrer: `https://www.google.com/search?q=${"b".repeat(3000)}` }] }), deps);
    expect(res.status).toBe(202);
    expect(queued[0]).toMatchObject({ path: "/landing", utm: { utm_source: "ads" }, referrer: "google.com" });
  });

  it("shortens a very long path to what the ingestion service stores, instead of losing the request", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ schema_version: 1, events: [{ ...pv(), url: `${ORIGIN}/${"p".repeat(5000)}` }] }), deps);
    expect(res.status).toBe(202);
    expect(queued[0]!.path).toHaveLength(2048);
  });

  it("private mode ignores a product tag's ids and keeps counting; product mode keeps the browser's ids", async () => {
    // The site was switched to Private mode while its tag still says data-mode="product".
    const priv = setup();
    const ident = { event_id: id(2), type: "identify", url: ORIGIN + "/", user_id: "u1", anonymous_id: "anon_1", session_id: "sess_1" };
    const tagged = { ...pv(9), anonymous_id: "anon_1", session_id: "sess_1", user_id: "u1" };
    const kept = await handleCollect(post({ schema_version: 1, events: [ident, tagged] }), priv.deps);
    expect(kept.status).toBe(202);
    expect(await kept.json()).toEqual({ accepted: 1, receipt_version: 1 });
    expect(priv.queued).toHaveLength(1);
    expect(priv.queued[0]).toMatchObject({ type: "pageview", session_id: "", user_id: "" });
    expect(priv.queued[0]!.visitor_id).toHaveLength(32);
    expect(JSON.stringify(priv.queued[0])).not.toContain("anon_1");
    const prod = setup({ id: "s2", mode: "product", allowedOrigins: [ORIGIN] });
    const withId = { ...pv(3), anonymous_id: "anon_1", session_id: "sess_1" };
    const res = await handleCollect(post({ schema_version: 1, events: [withId] }), prod.deps);
    expect(res.status).toBe(202);
    expect(prod.queued[0]).toMatchObject({ visitor_id: "anon_1", session_id: "sess_1" });
  });

  it("product mode still counts a tag installed without data-mode, with the cookieless daily id", async () => {
    // The site was switched to Product mode after the plain tag went live: its events carry no ids.
    const prod = setup({ id: "s2", mode: "product", allowedOrigins: [ORIGIN] });
    const vitals = { event_id: id(4), type: "event", name: "web_vitals", url: ORIGIN + "/", props: { lcp: 1200 } };
    const res = await handleCollect(post({ schema_version: 1, events: [vitals, pv(5)] }), prod.deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 2, receipt_version: 1 });
    expect(prod.queued.map((r) => r.name)).toEqual(["web_vitals", "page_view"]);
    for (const row of prod.queued) {
      expect(row.visitor_id).toHaveLength(32);
      expect(row.session_id).toBe("");
    }
    // Same visitor as a Private mode site would count for the same browser that day.
    const priv = setup({ id: "s2", mode: "private", allowedOrigins: [ORIGIN] });
    await handleCollect(post({ schema_version: 1, events: [pv(6)] }), priv.deps);
    expect(prod.queued[1]!.visitor_id).toBe(priv.queued[0]!.visitor_id);
  });

  it("product mode skips an identify without an id and keeps the rest of the batch", async () => {
    const prod = setup({ id: "s2", mode: "product", allowedOrigins: [ORIGIN] });
    const ident = { event_id: id(7), type: "identify", url: ORIGIN + "/", user_id: "u1" };
    const res = await handleCollect(post({ schema_version: 1, events: [ident, pv(8)] }), prod.deps);
    expect(res.status).toBe(202);
    expect(prod.queued.map((r) => r.type)).toEqual(["pageview"]);
  });

  describe("site signals", () => {
    function noting(site: Site) {
      const { deps, queued } = setup(site);
      const notes: string[] = [];
      deps.signal = async (siteId, signal, detail = "") => void notes.push([siteId, signal, detail].filter(Boolean).join(" "));
      return { deps, queued, notes };
    }
    const priv: Site = { id: "s1", mode: "private", allowedOrigins: [ORIGIN] };

    it("notes a refused origin with the origin, but not a request that names none", async () => {
      const { deps, notes } = noting(priv);
      expect((await handleCollect(post({ schema_version: 1, events: [pv()] }, { origin: "https://shop.example.com" }), deps)).status).toBe(403);
      const noOrigin = new Request("https://collect.logbeam.io/v1/events", { method: "POST", headers: { "x-logbeam-key": "lb_live_x" }, body: "{}" });
      expect((await handleCollect(noOrigin, deps)).status).toBe(403);
      expect((await handleCollect(post({}, { origin: "null" }), deps)).status).toBe(403);
      expect(notes).toEqual(["s1 origin_not_allowed https://shop.example.com"]);
    });

    it("counts the http and www pages of an allowed https site, with no warning", async () => {
      const { deps, notes, queued } = noting(priv);
      for (const origin of ["http://example.com", "https://www.example.com", "http://www.example.com"]) {
        const res = await handleCollect(post({ schema_version: 1, events: [{ ...pv(), url: `${origin}/pricing` }] }, { origin }), deps);
        expect(res.status, origin).toBe(202);
        expect(await res.json()).toEqual({ accepted: 1, receipt_version: 1 });
        expect(res.headers.get("access-control-allow-origin")).toBe(origin);
        const preflight = new Request("https://collect.logbeam.io/v1/events", { method: "OPTIONS", headers: { origin, "x-logbeam-key": "lb_live_x" } });
        expect((await handleCollect(preflight, deps)).status, origin).toBe(204);
      }
      expect(queued).toHaveLength(3);
      expect(queued.map((r) => r.path)).toEqual(["/pricing", "/pricing", "/pricing"]);
      expect(notes).toEqual([]);
    });

    it("quietly drops visits from the owner's own machine, without a warning or a count", async () => {
      const { deps, notes, queued } = noting(priv);
      for (const origin of ["http://localhost:3247", "http://127.0.0.1:5173", "http://192.168.1.20:3000", "http://macbook.local:3000"]) {
        const res = await handleCollect(post({ schema_version: 1, events: [pv()] }, { origin }), deps);
        expect(res.status, origin).toBe(202);
        expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
        expect(res.headers.get("access-control-allow-origin")).toBe(origin);
        const preflight = new Request("https://collect.logbeam.io/v1/events", { method: "OPTIONS", headers: { origin, "x-logbeam-key": "lb_live_x" } });
        expect((await handleCollect(preflight, deps)).status).toBe(204);
      }
      expect(notes).toEqual([]);
      expect(queued).toEqual([]);
    });

    it("counts localhost like any origin once the owner adds it to Allowed origins", async () => {
      const { deps, notes, queued } = noting({ ...priv, allowedOrigins: [ORIGIN, "http://localhost:3000"] });
      const res = await handleCollect(post({ schema_version: 1, events: [{ ...pv(), url: "http://localhost:3000/" }] }, { origin: "http://localhost:3000" }), deps);
      expect(res.status).toBe(202);
      expect(queued).toHaveLength(1);
      expect(notes).toEqual([]);
    });

    it("still refuses a dev origin for an unknown key", async () => {
      const { deps } = setup(null);
      expect((await handleCollect(post({ schema_version: 1, events: [pv()] }, { origin: "http://localhost:3000" }), deps)).status).toBe(401);
    });

    it("notes broken batches and events from another origin", async () => {
      const { deps, notes } = noting(priv);
      const bad = new Request("https://collect.logbeam.io/v1/events", { method: "POST", headers: { origin: ORIGIN, "user-agent": UA, "x-logbeam-key": "lb_live_x" }, body: "{" });
      expect((await handleCollect(bad, deps)).status).toBe(400);
      expect((await handleCollect(post({ schema_version: 9 }), deps)).status).toBe(400);
      expect((await handleCollect(post({ schema_version: 1, events: [{ ...pv(), url: "https://other.com/" }] }), deps)).status).toBe(400);
      expect(notes).toEqual(["s1 invalid_json", "s1 invalid_batch", "s1 url_origin_mismatch"]);
    });

    it("notes nothing when a batch still keeps some events, or a Private site gets a product tag", async () => {
      const { deps, notes, queued } = noting(priv);
      const mixed = await handleCollect(post({ schema_version: 1, events: [pv(1), { ...pv(2), url: "https://other.com/" }, { type: "event", name: "bad name", url: `${ORIGIN}/` }] }), deps);
      expect(mixed.status).toBe(202);
      const productTag = await handleCollect(post({ schema_version: 1, events: [{ ...pv(3), anonymous_id: "a1", session_id: "x" }] }), deps);
      expect(productTag.status).toBe(202);
      expect(queued).toHaveLength(2);
      expect(notes).toEqual([]);
    });

    it("notes ids in Product mode: missing when any event has none, present otherwise", async () => {
      const prod = noting({ id: "s2", mode: "product", allowedOrigins: [ORIGIN] });
      await handleCollect(post({ schema_version: 1, events: [pv(1)] }), prod.deps);
      await handleCollect(post({ schema_version: 1, events: [{ ...pv(2), anonymous_id: "a1" }, pv(3)] }), prod.deps);
      await handleCollect(post({ schema_version: 1, events: [{ ...pv(4), anonymous_id: "a1", session_id: "x" }] }), prod.deps);
      expect(prod.notes).toEqual(["s2 ids_missing", "s2 ids_missing", "s2 ids_present"]);
      expect(prod.queued).toHaveLength(4);
    });

    it("notes nothing for a healthy Private mode site, bots or unknown keys", async () => {
      const { deps, notes } = noting(priv);
      expect((await handleCollect(post({ schema_version: 1, events: [pv()] }), deps)).status).toBe(202);
      expect((await handleCollect(post({ schema_version: 1, events: [pv()] }, { "user-agent": "Googlebot/2.1" }), deps)).status).toBe(202);
      expect((await handleCollect(post({}, { "x-logbeam-key": "nope" }), deps)).status).toBe(401);
      expect(notes).toEqual([]);
    });
  });

  it("returns 503 with retry-after when the queue fails", async () => {
    const { deps } = setup();
    deps.enqueue = async () => { throw new Error("down"); };
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("5");
  });

  it("takes the key from ?key= with a text/plain body (beacon style)", async () => {
    const { deps, queued } = setup();
    const req = new Request("https://collect.logbeam.io/v1/events?key=lb_live_x", {
      method: "POST",
      headers: { origin: ORIGIN, "user-agent": UA, "content-type": "text/plain" },
      body: JSON.stringify({ schema_version: 1, events: [pv()] }),
    });
    expect((await handleCollect(req, deps)).status).toBe(202);
    expect(queued).toHaveLength(1);
  });

  it("stores device, browser and os, and blanks internal referrers", async () => {
    const { deps, queued } = setup();
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const events = [
      { ...pv(1), referrer: "https://www.google.com/search?q=x" },
      { ...pv(2), referrer: `${ORIGIN}/docs` },
    ];
    await handleCollect(post({ schema_version: 1, events }, { "user-agent": iphone }), deps);
    expect(queued[0]).toMatchObject({ device: "mobile", browser: "Safari", os: "iOS", referrer: "google.com" });
    expect(queued[1]!.referrer).toBe("");
    expect(JSON.stringify(queued[0])).not.toContain("iPhone OS");
  });

  it("answers 429 when the rate limit hook says no", async () => {
    const { deps, queued } = setup();
    deps.allowRequest = () => false;
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(429);
    expect(queued).toHaveLength(0);
  });

  it("answers 402 when the workspace is past its plan's hard cap, and asks per site", async () => {
    const { deps, queued } = setup();
    const asked: string[] = [];
    deps.allowCollection = (siteId) => (asked.push(siteId), false);
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ error: "plan_limit_reached" });
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(asked).toEqual(["s1"]);
    expect(queued).toHaveLength(0);
  });

  it("collects normally when the plan limit hook allows it", async () => {
    const { deps, queued } = setup();
    deps.allowCollection = async () => true;
    expect((await handleCollect(post({ schema_version: 1, events: [pv()] }), deps)).status).toBe(202);
    expect(queued).toHaveLength(1);
  });
});

describe("browser script to collector, end to end", () => {
  async function run(site: Site, mode: "private" | "product") {
    const { deps, queued } = setup(site);
    const pending: Promise<Response>[] = [];
    let n = 0;
    const env: BrowserLike = {
      location: { href: `${ORIGIN}/` },
      referrer: "https://news.ycombinator.com/",
      doNotTrack: false,
      uuid: () => id(n++ % 10).slice(0, -2) + String(10 + n).padStart(2, "0"),
      now: () => 0,
      storage: null,
      setTimer: () => 0,
      clearTimer: () => {},
      send: (url, body) =>
        void pending.push(handleCollect(new Request(url, { method: "POST", headers: { origin: ORIGIN, "user-agent": UA, "content-type": "text/plain" }, body }), deps)),
    };
    const listeners: Record<string, () => void> = {};
    const win = {
      history: {
        pushState: (_s: unknown, _t: string, u: string) => void (env.location.href = new URL(u, env.location.href).href),
        replaceState: () => {},
      },
      addEventListener: (t: string, fn: () => void) => void (listeners[t] = fn),
      document: { visibilityState: "visible", addEventListener: () => {} },
    };
    const lb = createLogBeam({ projectKey: "lb_live_x", env, collectionMode: mode });
    autoTrack(lb, win);
    win.history.pushState({}, "", "/pricing?utm_source=hn");
    lb.track("signup_completed", { plan: "pro" });
    if (mode === "product") lb.identify("user_1");
    lb.flush();
    const statuses = await Promise.all(pending.map(async (p) => (await p).status));
    return { queued, statuses };
  }

  it("private mode: SPA views and an event arrive with a hashed visitor", async () => {
    const { queued, statuses } = await run({ id: "s1", mode: "private", allowedOrigins: [ORIGIN] }, "private");
    expect(statuses).toEqual([202]);
    expect(queued.map((r) => [r.name, r.path])).toEqual([["page_view", "/"], ["page_view", "/pricing"], ["signup_completed", "/pricing"]]);
    expect(queued[0]!.referrer).toBe("news.ycombinator.com");
    expect(queued[1]!.utm).toEqual({ utm_source: "hn" });
    expect(new Set(queued.map((r) => r.visitor_id)).size).toBe(1);
  });

  it("product mode: ids and identify are accepted", async () => {
    const { queued, statuses } = await run({ id: "s2", mode: "product", allowedOrigins: [ORIGIN] }, "product");
    expect(statuses).toEqual([202]);
    expect(queued.at(-1)).toMatchObject({ type: "identify", user_id: "user_1" });
    expect(new Set(queued.map((r) => r.visitor_id)).size).toBe(1);
    expect(queued[0]!.session_id).toBeTruthy();
  });

  it("stores web vitals and scroll depth under their own types", async () => {
    const { deps, queued } = setup();
    const vitals = { event_id: id(3), type: "event", name: "web_vitals", url: `${ORIGIN}/pricing`, props: { lcp: 1800, cls: 0.02 } };
    const scroll = { event_id: id(4), type: "event", name: "scroll_depth", url: `${ORIGIN}/pricing`, props: { depth: 80 } };
    const res = await handleCollect(post({ schema_version: 1, events: [pv(), vitals, scroll] }), deps);
    expect(res.status).toBe(202);
    expect(queued.map((r) => [r.type, r.name])).toEqual([
      ["pageview", "page_view"],
      ["vitals", "web_vitals"],
      ["scroll", "scroll_depth"],
    ]);
    expect(queued[1]).toMatchObject({ path: "/pricing", props: { lcp: 1800, cls: 0.02 } });
    const bad = await handleCollect(post({ schema_version: 1, events: [{ ...vitals, props: { lcp: "slow" } }] }), deps);
    expect(bad.status).toBe(400);
  });

  it("stores site problems under their own type, and leaves a site's own form_submit event alone", async () => {
    const { deps, queued } = setup();
    const rage = { event_id: id(3), type: "event", name: "lb:rage_click", url: `${ORIGIN}/pricing`, props: { target: 'button "Pay"', clicks: 4 } };
    const missing = { event_id: id(4), type: "event", name: "lb:not_found", url: `${ORIGIN}/old`, props: { from: "google.com" } };
    const own = { event_id: id(5), type: "event", name: "form_submit", url: `${ORIGIN}/contact`, props: { topic: "sales" } };
    const res = await handleCollect(post({ schema_version: 1, events: [rage, missing, own] }), deps);
    expect(res.status).toBe(202);
    expect(queued.map((r) => [r.type, r.name, r.path])).toEqual([
      ["problem", "lb:rage_click", "/pricing"],
      ["problem", "lb:not_found", "/old"],
      ["event", "form_submit", "/contact"],
    ]);
    const bad = await handleCollect(post({ schema_version: 1, events: [{ ...rage, props: { target: "x", clicks: 1 } }] }), deps);
    expect(bad.status).toBe(400);
  });

  it("quietly drops visits from data-center networks (Cloudflare's network number)", async () => {
    const { deps, queued } = setup();
    const req = Object.assign(post({ schema_version: 1, events: [pv()] }), { cf: { asn: 16509 } });
    const res = await handleCollect(req, deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
    expect(queued).toHaveLength(0);
    // A home network goes through.
    expect((await handleCollect(Object.assign(post({ schema_version: 1, events: [pv()] }), { cf: { asn: 7922 } }), deps)).status).toBe(202);
    expect(queued).toHaveLength(1);
  });

  it("stores one name per source: no www, no mobile prefix, app ids as their site, own www as internal", async () => {
    const { deps, queued } = setup();
    const own = new URL(ORIGIN);
    const otherWww = own.hostname.startsWith("www.") ? own.hostname.slice(4) : `www.${own.hostname}`;
    const refs = [
      "https://www.google.co.in/",
      "https://m.baidu.com/s?wd=x",
      "android-app://com.linkedin.android/",
      "https://l.meta.ai/",
      "https://t.co/abc",
      "https://in.search.yahoo.com/",
      "https://checkout.dodopayments.com/session/x",
      `${own.protocol}//${otherWww}/pricing`,
    ];
    await handleCollect(post({ schema_version: 1, events: refs.map((referrer, i) => ({ ...pv(i + 1), referrer })) }), deps);
    expect(queued.map((r) => r.referrer)).toEqual([
      "google.com",
      "baidu.com",
      "linkedin.com",
      "meta.ai",
      "x.com",
      "search.yahoo.com",
      "checkout.dodopayments.com",
      "",
    ]);
  });

  it("skips events whose referrer is a known spam domain and keeps the rest", async () => {
    const { deps, queued } = setup();
    let enqueued = 0;
    deps.enqueue = async (rows) => void (enqueued++, queued.push(...rows));
    const spam = { ...pv(1), referrer: "https://www.4webmasters.org/landing" };
    const real = { ...pv(2), referrer: "https://news.ycombinator.com/item?id=1" };
    const res = await handleCollect(post({ schema_version: 1, events: [spam, real] }), deps);
    expect(await res.json()).toEqual({ accepted: 1, receipt_version: 1 });
    expect(queued.map((r) => r.referrer)).toEqual(["news.ycombinator.com"]);
    // Only spam: nothing to queue, still a quiet success.
    const only = await handleCollect(post({ schema_version: 1, events: [{ ...spam, event_id: id(3) }] }), deps);
    expect(await only.json()).toEqual({ accepted: 0, receipt_version: 1 });
    expect(enqueued).toBe(1);
  });
});

describe("visitor place", () => {
  const withCf = (req: Request, cf: Record<string, unknown>) => Object.defineProperty(req, "cf", { value: cf });

  it("stores the country, region and city Cloudflare worked out, never the address", async () => {
    const { deps, queued } = setup();
    await handleCollect(withCf(post({ schema_version: 1, events: [pv()] }, { "cf-ipcountry": "IN" }), { region: "Maharashtra", city: "Mumbai", asn: 55836 }), deps);
    expect(queued[0]).toMatchObject({ country: "IN", region: "Maharashtra", city: "Mumbai" });
    expect(JSON.stringify(queued[0])).not.toContain("9.9.9.9");
  });

  it("reads a self-hosted proxy's headers when there is no Cloudflare data", () => {
    const req = post({}, { "x-logbeam-country": "DE", "x-logbeam-region": "Bavaria", "x-logbeam-city": "Munich" });
    expect(visitorPlace(req)).toEqual({ country: "DE", region: "Bavaria", city: "Munich" });
  });

  it("on Cloudflare, never lets the visitor pick their own place with the self-hosting headers", () => {
    const forged = { "x-logbeam-country": "KP", "x-logbeam-region": "Nowhere", "x-logbeam-city": "Fake" };
    expect(visitorPlace(withCf(post({}, { ...forged, "cf-ipcountry": "IN" }), { country: "IN", region: "Maharashtra", city: "Mumbai" }))).toEqual({
      country: "IN",
      region: "Maharashtra",
      city: "Mumbai",
    });
    // Cloudflare knew the country but not the city: the forged city is still ignored.
    expect(visitorPlace(withCf(post({}, forged), { country: "IN" }))).toEqual({ country: "IN", region: "", city: "" });
    // Cloudflare knew nothing: nothing rather than the forged place.
    expect(visitorPlace(withCf(post({}, forged), {}))).toEqual({ country: "", region: "", city: "" });
  });

  it("keeps region and city only with a country, without the report separator, and short", () => {
    expect(visitorPlace(withCf(post({}), { region: "Maharashtra", city: "Mumbai" }))).toEqual({ country: "", region: "", city: "" });
    const odd = visitorPlace(withCf(post({}, { "cf-ipcountry": "US" }), { region: " New|York ", city: "x".repeat(300), }));
    expect(odd.region).toBe("New York");
    expect(odd.city).toHaveLength(128);
    expect(visitorPlace(withCf(post({}, { "cf-ipcountry": "US" }), { region: 42, city: null }))).toEqual({ country: "US", region: "", city: "" });
  });
});

describe("site exclusion rules", () => {
  const rules = (...pairs: [string, string][]) =>
    compileExclusions(
      pairs.map(([k, v]) => {
        const r = parseExclusion(k, v);
        if (!r.ok) throw new Error(r.error);
        return r.value;
      }),
    );
  const withRules = (...pairs: [string, string][]) => {
    let checked = 0;
    const { deps, queued } = setup({ id: "s1", mode: "private", allowedOrigins: [ORIGIN], exclusions: rules(...pairs) });
    deps.allowRequest = () => (checked++, true);
    deps.allowCollection = () => (checked++, true);
    return { deps, queued, checked: () => checked };
  };
  const page = (n: number, path: string, host = "example.com") => ({ event_id: id(n), type: "pageview", url: `https://${host}${path}` });

  it("does not let a forged country header slip past a country rule on Cloudflare", async () => {
    const { deps, queued } = withRules(["country", "IN"]);
    const req = Object.defineProperty(post({ schema_version: 1, events: [pv()] }, { "cf-ipcountry": "IN", "x-logbeam-country": "US" }), "cf", { value: { country: "IN" } });
    const res = await handleCollect(req, deps);
    expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
    expect(queued).toHaveLength(0);
  });

  it("drops the owner's own address quietly, before rate and plan limits", async () => {
    const { deps, queued, checked } = withRules(["ip", "9.9.9.0/24"]);
    const res = await handleCollect(post({ schema_version: 1, events: [pv()] }), deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
    expect(queued).toHaveLength(0);
    expect(checked()).toBe(0);
    const other = await handleCollect(post({ schema_version: 1, events: [pv()] }, { "cf-connecting-ip": "8.8.8.8" }), deps);
    expect(await other.json()).toEqual({ accepted: 1, receipt_version: 1 });
  });

  it("drops a country", async () => {
    const { deps, queued } = withRules(["country", "IN"]);
    await handleCollect(post({ schema_version: 1, events: [pv()] }, { "cf-ipcountry": "IN" }), deps);
    await handleCollect(post({ schema_version: 1, events: [pv(2)] }, { "cf-ipcountry": "US" }), deps);
    expect(queued.map((r) => r.country)).toEqual(["US"]);
  });

  it("skips only the events on excluded pages", async () => {
    const { deps, queued } = withRules(["path", "/admin/**"]);
    const res = await handleCollect(post({ schema_version: 1, events: [page(1, "/admin"), page(2, "/admin/users?id=1"), page(3, "/pricing")] }), deps);
    expect(await res.json()).toEqual({ accepted: 1, receipt_version: 1 });
    expect(queued.map((r) => r.path)).toEqual(["/pricing"]);
  });

  it("drops a staging hostname", async () => {
    const staging = "https://staging.example.com";
    const { deps, queued } = setup({ id: "s1", mode: "private", allowedOrigins: [ORIGIN, staging], exclusions: rules(["hostname", "staging.example.com"]) });
    const res = await handleCollect(post({ schema_version: 1, events: [page(1, "/", "staging.example.com")] }, { origin: staging }), deps);
    expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
    await handleCollect(post({ schema_version: 1, events: [pv(2)] }), deps);
    expect(queued.map((r) => r.host)).toEqual(["example.com"]);
  });
});
