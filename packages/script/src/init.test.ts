import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLogBeam, identify, init, page, resetForTests, setConsent, track, visitorId } from "./init";
import { fakeEnv, fakeWindow } from "./testing";

beforeEach(() => resetForTests());
afterEach(() => vi.unstubAllGlobals());

/** init() with fakes, so no real window is needed. */
function start(extra: { autoTrack?: boolean; trackLinks?: boolean; collectionMode?: "private" | "product"; consent?: "granted" | "required" } = {}) {
  const fake = fakeEnv();
  const { win } = fakeWindow(fake.env);
  const clicks: string[] = [];
  const document = { addEventListener: (type: string) => void clicks.push(type) };
  const lb = init({ projectKey: "lb_live_x", env: fake.env, window: win, document, location: { host: "example.com" }, ...extra });
  return { ...fake, lb, clicks };
}

describe("init", () => {
  it("records outbound links and downloads unless trackLinks is false", () => {
    expect(start().clicks).toEqual(["click", "auxclick"]);
    resetForTests();
    expect(start({ trackLinks: false }).clicks).toEqual([]);
  });

  it("records the first page view and returns the instance", () => {
    const { lb, events } = start();
    lb!.flush();
    expect(events().map((e) => [e.type, e.url])).toEqual([["pageview", "https://example.com/pricing"]]);
    expect(getLogBeam()).toBe(lb);
  });

  it("starts once: later calls return the first instance and add no page views", () => {
    const first = start();
    const again = init({ projectKey: "lb_live_other", env: fakeEnv().env });
    expect(again).toBe(first.lb);
    first.lb!.flush();
    expect(first.events().filter((e) => e.type === "pageview")).toHaveLength(1);
  });

  it("does nothing outside the browser", () => {
    expect(init({ projectKey: "lb_live_x" })).toBeUndefined();
    expect(track("signup_completed")).toBeUndefined();
    expect(getLogBeam()).toBeUndefined();
  });

  it("warns and sends nothing without a project key", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(init({ projectKey: "", env: fakeEnv().env })).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("can leave page views to the app", () => {
    const { lb, events } = start({ autoTrack: false });
    lb!.flush();
    expect(events()).toEqual([]);
    page();
    lb!.flush();
    expect(events().map((e) => e.type)).toEqual(["pageview"]);
  });
});

describe("module-level calls", () => {
  it("go to the instance once started", () => {
    const { lb, events } = start({ collectionMode: "product" });
    expect(track("signup_completed", { plan: "pro" })).toMatch(/^123e4567/);
    expect(identify("user_42")).toBeTypeOf("string");
    expect(visitorId()).toBeTypeOf("string");
    lb!.flush();
    expect(events().map((e) => e.type)).toEqual(["pageview", "event", "identify"]);
  });

  it("made before init() in the browser are replayed after the first page view", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {});
    expect(track("early_event")).toBeUndefined();
    const { lb, events } = start();
    lb!.flush();
    expect(events().map((e) => e.name ?? e.type)).toEqual(["pageview", "early_event"]);
  });

  it("made before init() keep at most 100 calls", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {});
    for (let i = 0; i < 150; i++) track(`e${i}`);
    const { lb, events } = start({ autoTrack: false });
    lb!.flush();
    expect(events()).toHaveLength(100);
  });

  it("made on the server are dropped, so requests never share a queue", () => {
    track("server_side");
    const { lb, events } = start();
    lb!.flush();
    expect(events().map((e) => e.type)).toEqual(["pageview"]);
  });

  it("count the current page when consent is granted", () => {
    const { lb, events, env } = start({ consent: "required" });
    lb!.flush();
    expect(events()).toEqual([]);
    env.location.href = "https://example.com/pricing";
    setConsent("granted");
    lb!.flush();
    expect(events().map((e) => e.type)).toEqual(["pageview"]);
  });
});
