import { describe, expect, it } from "vitest";
import { autoTrack, createLogBeam, SESSION_IDLE_MS, type BrowserLike, type WindowLike } from "./index";

function fakeEnv(dnt = false) {
  const sent: { url: string; body: any; unloading: boolean }[] = [];
  const data = new Map<string, string>();
  const timers: (() => void)[] = [];
  let n = 0;
  const env: BrowserLike & { clock: number } = {
    location: { href: "https://example.com/pricing" },
    referrer: "https://news.example.org/",
    doNotTrack: dnt,
    clock: 1_000_000,
    now: () => env.clock,
    uuid: () => `123e4567-e89b-42d3-a456-4266141740${String(10 + n++)}`,
    storage: { get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) },
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => void timers.splice(0),
    send: (url, body, unloading) => void sent.push({ url, body: JSON.parse(body), unloading }),
  };
  const events = () => sent.flatMap((s) => s.body.events);
  return { env, sent, data, timers, events };
}

function fakeWindow(env: { location: { href: string } }) {
  const listeners: Record<string, (() => void)[]> = {};
  const on = (t: string, fn: () => void) => void (listeners[t] ??= []).push(fn);
  const doc = { visibilityState: "visible", addEventListener: on };
  const win: WindowLike = {
    history: {
      pushState: (_s: unknown, _t: string, url: string) => void (env.location.href = new URL(url, env.location.href).href),
      replaceState: (_s: unknown, _t: string, url: string) => void (env.location.href = new URL(url, env.location.href).href),
    },
    addEventListener: on,
    document: doc,
  };
  const fire = (t: string) => listeners[t]?.forEach((fn) => fn());
  return { win, doc, fire };
}

describe("tracker", () => {
  it("queues and flushes pageviews and events in one batch, key in the query string", () => {
    const { env, sent } = fakeEnv();
    const lb = createLogBeam({ projectKey: "lb_live_x", env });
    lb.page();
    lb.track("signup_completed", { plan: "pro" });
    lb.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("https://collect.logbeam.io/v1/events?key=lb_live_x");
    expect(sent[0]!.body.schema_version).toBe(1);
    expect(sent[0]!.body.events.map((e: any) => e.type)).toEqual(["pageview", "event"]);
  });
  it("sends on a timer without an explicit flush", () => {
    const { env, sent, timers } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env });
    lb.page();
    lb.track("a");
    expect(timers).toHaveLength(1);
    timers[0]!();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.events).toHaveLength(2);
  });
  it("rejects reserved or invalid event names", () => {
    const { env } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env });
    expect(lb.track("identify")).toBeUndefined();
    expect(lb.track("9bad")).toBeUndefined();
  });
  it("respects Do Not Track by default", () => {
    const { env, sent } = fakeEnv(true);
    const lb = createLogBeam({ projectKey: "k", env });
    expect(lb.page()).toBeUndefined();
    lb.flush();
    expect(sent).toHaveLength(0);
  });
  it("waits for consent and drops the queue when denied", () => {
    const { env, sent } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env, consent: "required" });
    expect(lb.page()).toBeUndefined();
    lb.setConsent("granted");
    expect(lb.page()).toBeDefined();
    lb.setConsent("denied");
    lb.flush();
    expect(sent).toHaveLength(0);
  });
  it("private mode sends no ids and stores nothing", () => {
    const { env, data, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env });
    lb.page();
    expect(lb.identify("u1")).toBeUndefined();
    lb.flush();
    expect(events()[0]).not.toHaveProperty("anonymous_id");
    expect(data.size).toBe(0);
  });
});

describe("product mode", () => {
  it("keeps a stable anonymous id and a 30-minute idle session", () => {
    const { env, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env, collectionMode: "product" });
    lb.track("a");
    env.clock += SESSION_IDLE_MS - 1;
    lb.track("b");
    env.clock += SESSION_IDLE_MS + 1;
    lb.track("c");
    lb.flush();
    const [a, b, c] = events();
    expect(a.anonymous_id).toBeTruthy();
    expect(b.anonymous_id).toBe(a.anonymous_id);
    expect(c.anonymous_id).toBe(a.anonymous_id);
    expect(b.session_id).toBe(a.session_id);
    expect(c.session_id).not.toBe(a.session_id);
  });
  it("survives a reload through storage", () => {
    const { env, events } = fakeEnv();
    const lb1 = createLogBeam({ projectKey: "k", env, collectionMode: "product" });
    lb1.track("a");
    lb1.flush();
    const lb2 = createLogBeam({ projectKey: "k", env, collectionMode: "product" });
    lb2.track("b");
    lb2.flush();
    const [a, b] = events();
    expect(b.anonymous_id).toBe(a.anonymous_id);
    expect(b.session_id).toBe(a.session_id);
  });
  it("identify attaches the user id to later events; reset forgets it", () => {
    const { env, data, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env, collectionMode: "product" });
    lb.track("before");
    lb.identify("user_42");
    lb.track("after");
    lb.reset();
    expect(data.size).toBe(0);
    lb.track("anon_again");
    lb.flush();
    const [before, ident, after, again] = events();
    expect(before.user_id).toBeUndefined();
    expect(ident).toMatchObject({ type: "identify", user_id: "user_42" });
    expect(after.user_id).toBe("user_42");
    expect(again.user_id).toBeUndefined();
    expect(again.anonymous_id).not.toBe(before.anonymous_id);
  });
  it("hands out the anonymous id that its events carry, only in product mode and with consent", () => {
    const { env, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env, collectionMode: "product" });
    const id = lb.visitorId();
    expect(id).toBeTruthy();
    expect(lb.visitorId()).toBe(id);
    lb.track("a");
    lb.flush();
    expect(events()[0]!.anonymous_id).toBe(id);
    expect(createLogBeam({ projectKey: "k", env: fakeEnv().env }).visitorId()).toBeUndefined();
    const waiting = createLogBeam({ projectKey: "k", env: fakeEnv().env, collectionMode: "product", consent: "required" });
    expect(waiting.visitorId()).toBeUndefined();
    waiting.setConsent("granted");
    expect(waiting.visitorId()).toBeTruthy();
  });
  it("stores nothing until consent is granted", () => {
    const { env, data } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env, collectionMode: "product", consent: "required" });
    lb.track("a");
    expect(data.size).toBe(0);
    lb.setConsent("granted");
    lb.track("a");
    expect(data.size).toBeGreaterThan(0);
    lb.setConsent("denied");
    expect(data.size).toBe(0);
  });
});

describe("autoTrack (single-page apps)", () => {
  it("counts the first view and each pushState, replaceState and back navigation", () => {
    const { env, events } = fakeEnv();
    const { win, fire } = fakeWindow(env);
    const lb = createLogBeam({ projectKey: "k", env });
    autoTrack(lb, win);
    win.history.pushState({}, "", "/docs");
    win.history.replaceState({}, "", "/docs?tab=api");
    env.location.href = "https://example.com/pricing";
    fire("popstate");
    lb.flush();
    const views = events();
    expect(views.map((e: any) => new URL(e.url).pathname + new URL(e.url).search)).toEqual(["/pricing", "/docs", "/docs?tab=api", "/pricing"]);
    // Only the landing view carries the external referrer.
    expect(views[0].referrer).toBe("https://news.example.org/");
    expect(views.slice(1).every((e: any) => e.referrer === undefined)).toBe(true);
  });
  it("ignores hash changes and same-URL replaceState calls", () => {
    const { env, events } = fakeEnv();
    const { win } = fakeWindow(env);
    const lb = createLogBeam({ projectKey: "k", env });
    autoTrack(lb, win);
    win.history.replaceState({ scroll: 1 }, "", "/pricing");
    win.history.pushState({}, "", "/pricing#faq");
    lb.flush();
    expect(events()).toHaveLength(1);
    expect(events()[0].url).toBe("https://example.com/pricing");
  });
  it("flushes with the unloading flag when the page is hidden", () => {
    const { env, sent } = fakeEnv();
    const { win, doc, fire } = fakeWindow(env);
    const lb = createLogBeam({ projectKey: "k", env });
    autoTrack(lb, win);
    doc.visibilityState = "hidden";
    fire("visibilitychange");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.unloading).toBe(true);
  });
});
