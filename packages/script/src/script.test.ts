import { describe, expect, it } from "vitest";
import { K_IGNORE } from "./core";
import { autoTrack, createLogBeam, linkEvent, SESSION_IDLE_MS, trackLinks } from "./index";
import { fakeEnv, fakeWindow } from "./testing";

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

describe("not counting this browser (#logbeam=ignore)", () => {
  it("opening the site with #logbeam=ignore stops this browser counting, now and on later visits", () => {
    const first = fakeEnv();
    first.env.location.href = "https://example.com/#logbeam=ignore";
    const lb = createLogBeam({ projectKey: "k", env: first.env });
    expect(lb.page()).toBeUndefined();
    expect(lb.track("signup")).toBeUndefined();
    lb.flush();
    expect(first.sent).toHaveLength(0);
    expect(first.data.get(K_IGNORE)).toBe("ignore");

    // A later page load in the same browser, any page, any network: still not counted.
    const later = fakeEnv();
    later.data.set(K_IGNORE, "ignore");
    const again = createLogBeam({ projectKey: "k", env: later.env, collectionMode: "product" });
    expect(again.page()).toBeUndefined();
    expect(again.visitorId()).toBeUndefined();
  });

  it("#logbeam=count undoes it, and reset() leaves the choice alone", () => {
    const { env, data, events } = fakeEnv();
    data.set(K_IGNORE, "ignore");
    env.location.href = "https://example.com/pricing#logbeam=count";
    const lb = createLogBeam({ projectKey: "k", env });
    lb.reset();
    expect(lb.page()).toBeDefined();
    lb.flush();
    expect(events()[0].url).toBe("https://example.com/pricing");
    expect(data.get(K_IGNORE)).toBe("count");
  });

  it("works from the query string too, and does nothing when storage is blocked", () => {
    const query = fakeEnv();
    query.env.location.href = "https://example.com/?logbeam=ignore";
    expect(createLogBeam({ projectKey: "k", env: query.env }).page()).toBeUndefined();

    const blocked = fakeEnv();
    blocked.env.location.href = "https://example.com/#logbeam=ignore";
    blocked.env.storage = null;
    expect(createLogBeam({ projectKey: "k", env: blocked.env }).page()).toBeDefined();
  });

  it("storage that throws never breaks the tracker", () => {
    const { env } = fakeEnv();
    env.location.href = "https://example.com/#logbeam=ignore";
    env.storage = { get: () => { throw new Error("SecurityError"); }, set: () => { throw new Error("QuotaExceeded"); }, remove: () => {} };
    expect(createLogBeam({ projectKey: "k", env }).page()).toBeDefined();
  });

  it("other addresses are unaffected", () => {
    const { env } = fakeEnv();
    env.location.href = "https://example.com/docs#logbeam-setup";
    expect(createLogBeam({ projectKey: "k", env }).page()).toBeDefined();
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
  it("identify sends the user's traits as the event's props", () => {
    const { env, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env, collectionMode: "product" });
    lb.identify("user_42", { plan: "pro", seats: 3 });
    lb.flush();
    expect(events()[0]).toMatchObject({ type: "identify", user_id: "user_42", props: { plan: "pro", seats: 3 } });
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

describe("prerendered pages (the browser loading a page you might open next)", () => {
  it("sends nothing while the page is only prerendered, then everything once it is opened", () => {
    const { env, sent, timers, prerender, show } = fakeEnv();
    prerender.on = true;
    const { win } = fakeWindow(env);
    const lb = createLogBeam({ projectKey: "k", collectionMode: "product", env });
    autoTrack(lb, win);
    lb.identify("user_42", { plan: "pro" });
    timers[0]!();
    lb.flush(true);
    expect(sent).toHaveLength(0);
    show();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.events.map((e: any) => e.type)).toEqual(["pageview", "identify"]);
    expect(sent[0]!.body.events[0].url).toBe("https://example.com/pricing");
  });
  it("never counts a prerendered page that is not opened", () => {
    const { env, sent, timers, prerender } = fakeEnv();
    prerender.on = true;
    const lb = createLogBeam({ projectKey: "k", env });
    autoTrack(lb, fakeWindow(env).win);
    timers[0]!();
    lb.flush(true);
    expect(sent).toHaveLength(0);
  });
  it("sends a held batch once, however many flushes waited for the page to open", () => {
    const { env, sent, prerender, show } = fakeEnv();
    prerender.on = true;
    const lb = createLogBeam({ projectKey: "k", env });
    lb.page();
    lb.flush();
    lb.flush(true);
    lb.track("signup_completed");
    lb.flush();
    expect(prerender.waiting).toHaveLength(3);
    show();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.events.map((e: any) => e.type)).toEqual(["pageview", "event"]);
  });
  it("keeps counting as usual after the page is opened", () => {
    const { env, events, prerender, show } = fakeEnv();
    prerender.on = true;
    const { win } = fakeWindow(env);
    const lb = createLogBeam({ projectKey: "k", env });
    autoTrack(lb, win);
    lb.flush();
    show();
    win.history.pushState({}, "", "/docs");
    lb.flush();
    expect(events().map((e: any) => new URL(e.url).pathname)).toEqual(["/pricing", "/docs"]);
  });
});

describe("linkEvent", () => {
  const host = "example.com";
  it("records links to other hosts as outbound, without query or fragment", () => {
    expect(linkEvent("https://github.com/acme/app?token=secret#readme", host)).toEqual(["outbound_click", "https://github.com/acme/app"]);
    expect(linkEvent("http://blog.example.com/post", host)).toEqual(["outbound_click", "http://blog.example.com/post"]);
  });
  it("records file links as downloads, on any host, by extension or download attribute", () => {
    expect(linkEvent("https://example.com/files/Price-List.PDF?v=2", host)).toEqual(["file_download", "https://example.com/files/Price-List.PDF"]);
    expect(linkEvent("https://cdn.other.com/app.dmg", host)).toEqual(["file_download", "https://cdn.other.com/app.dmg"]);
    expect(linkEvent("https://example.com/export", host, true)).toEqual(["file_download", "https://example.com/export"]);
    expect(linkEvent("https://example.com/song.mp3", host)?.[0]).toBe("file_download");
  });
  it("ignores same-host pages, other schemes and junk", () => {
    expect(linkEvent("https://example.com/pricing", host)).toBeUndefined();
    expect(linkEvent("https://example.com/pdf-guide", host)).toBeUndefined();
    expect(linkEvent("mailto:hi@example.org", host)).toBeUndefined();
    expect(linkEvent("javascript:void(0)", host)).toBeUndefined();
    expect(linkEvent("http://[", host)).toBeUndefined();
  });
});

describe("trackLinks", () => {
  function setup() {
    const fake = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env: fake.env });
    const listeners: Record<string, ((e: { button?: number; target: unknown }) => void)[]> = {};
    const doc = { addEventListener: (t: string, fn: (e: { button?: number; target: unknown }) => void) => void (listeners[t] ??= []).push(fn) };
    trackLinks(lb, doc, { host: "example.com" });
    const link = (href: string, attrs: string[] = []) => ({ closest: (s: string) => (s === "a[href]" ? { href, hasAttribute: (a: string) => attrs.includes(a) } : null) });
    const fire = (type: string, target: unknown, button = type === "click" ? 0 : 1) => listeners[type]?.forEach((fn) => fn({ button, target }));
    return { ...fake, fire, link };
  }

  it("sends an outbound click at once, as the page may be left", () => {
    const { fire, link, sent, events } = setup();
    fire("click", link("https://github.com/acme?ref=x"));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.unloading).toBe(true);
    expect(events()[0]).toMatchObject({ type: "event", name: "outbound_click", props: { url: "https://github.com/acme" } });
  });

  it("counts middle clicks and file links, but not right clicks or plain page links", () => {
    const { fire, link, events } = setup();
    fire("auxclick", link("https://example.com/guide.pdf"));
    fire("auxclick", link("https://github.com/"), 2);
    fire("click", link("https://example.com/pricing"));
    fire("click", { closest: () => null });
    fire("click", null);
    expect(events().map((e: any) => [e.name, e.props.url])).toEqual([["file_download", "https://example.com/guide.pdf"]]);
  });

  it("sends nothing without consent", () => {
    const fake = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env: fake.env, consent: "required" });
    let handler: ((e: { button?: number; target: unknown }) => void) | undefined;
    trackLinks(lb, { addEventListener: (_t, fn) => void (handler ??= fn) }, { host: "example.com" });
    handler!({ button: 0, target: { closest: () => ({ href: "https://github.com/", hasAttribute: () => false }) } });
    expect(fake.sent).toHaveLength(0);
  });
});
