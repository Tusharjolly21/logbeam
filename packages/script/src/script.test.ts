import { describe, expect, it } from "vitest";
import { createLogBeam, type BrowserLike } from "./index";

function fakeEnv(dnt = false) {
  const sent: { endpoint: string; key: string; body: any }[] = [];
  let n = 0;
  const env: BrowserLike = {
    location: { href: "https://example.com/pricing" },
    referrer: "https://news.example.org/",
    doNotTrack: dnt,
    uuid: () => `123e4567-e89b-42d3-a456-4266141740${String(10 + n++)}`,
    send: (endpoint, key, body) => void sent.push({ endpoint, key, body: JSON.parse(body) }),
  };
  return { env, sent };
}

describe("tracker", () => {
  it("queues and flushes pageviews and events in one batch", () => {
    const { env, sent } = fakeEnv();
    const lb = createLogBeam({ projectKey: "lb_live_x", env });
    lb.page();
    lb.track("signup_completed", { plan: "pro" });
    lb.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.key).toBe("lb_live_x");
    expect(sent[0]!.body.schema_version).toBe(1);
    expect(sent[0]!.body.events.map((e: any) => e.type)).toEqual(["pageview", "event"]);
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
});
