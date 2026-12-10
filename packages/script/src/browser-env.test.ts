import { afterEach, describe, expect, it, vi } from "vitest";
import { createLogBeam } from "./index";

/** Just enough of the browser globals for the real browser wiring (no env injected). */
function stubBrowser(prerendering: boolean) {
  const listeners: Record<string, (() => void)[]> = {};
  const doc = {
    prerendering,
    referrer: "",
    addEventListener: (type: string, fn: () => void) => void (listeners[type] ??= []).push(fn),
  };
  const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 202 })));
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { location: { href: "https://example.com/pricing" }, localStorage: null });
  vi.stubGlobal("navigator", { doNotTrack: null });
  vi.stubGlobal("fetch", fetch);
  const open = () => {
    doc.prerendering = false;
    for (const fn of listeners.prerenderingchange ?? []) fn();
  };
  return { fetch, open, listeners };
}

describe("browser wiring", () => {
  afterEach(() => void vi.unstubAllGlobals());

  it("holds sends on a prerendered page until prerenderingchange", () => {
    const { fetch, open } = stubBrowser(true);
    const lb = createLogBeam({ projectKey: "k" });
    lb.page();
    lb.flush();
    expect(fetch).not.toHaveBeenCalled();
    open();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("sends straight away on a normal page, as a simple text/plain POST with no custom headers", () => {
    const { fetch, listeners } = stubBrowser(false);
    const lb = createLogBeam({ projectKey: "k" });
    lb.page();
    lb.flush();
    expect(listeners.prerenderingchange).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://collect.logbeam.io/v1/events?key=k");
    // A string body makes fetch send text/plain itself: a CORS "simple" request, so no preflight.
    expect(init).toMatchObject({ method: "POST", keepalive: true });
    expect(init.headers).toBeUndefined();
    expect(JSON.parse(init.body as string).events[0].type).toBe("pageview");
  });
});
