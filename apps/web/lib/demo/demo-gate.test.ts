import { describe, expect, it } from "vitest";
import { DEMO_COOKIE, demoGate } from "./demo-gate";
import { serveWithDemoGate, type PageCache } from "./demo-worker";

const req = (path: string, headers: Record<string, string> = {}, method = "GET") => new Request(`https://logbeam.io${path}`, { method, headers });
const VISITED = { cookie: `${DEMO_COOKIE}=1; lb_tz=Asia/Kolkata` };

describe("demoGate", () => {
  it("leaves every other page alone", () => {
    for (const path of ["/", "/demo", "/dashboard", "/dashboard/demography?x=1", "/dashboard/e82aa04c?range=7d", "/api/sites/e82aa04c/realtime"]) {
      expect(demoGate(req(path)), path).toEqual({ action: "pass" });
    }
    expect(demoGate(req("/dashboard/demo?range=7d", {}, "POST"))).toEqual({ action: "pass" });
  });

  it("sends a filtered page without the cookie to the plain one", () => {
    expect(demoGate(req("/dashboard/demo?f_source=google&range=30d"))).toEqual({ action: "redirect", location: "/dashboard/demo" });
    expect(demoGate(req("/dashboard/demo/journeys?range=7d"))).toEqual({ action: "redirect", location: "/dashboard/demo/journeys" });
    expect(demoGate(req("/dashboard/demo/visitors/abc"))).toEqual({ action: "redirect", location: "/dashboard/demo" });
    expect(demoGate(req("/dashboard/demo?range=7d", { cookie: "not_lb_demo=1" })).action).toBe("redirect");
  });

  it("refuses the demo's API without the cookie", () => {
    expect(demoGate(req("/api/sites/demo/export?report=pages"))).toEqual({ action: "refuse" });
  });

  it("lets someone who opened the demo click around", () => {
    for (const path of ["/dashboard/demo?f_source=google", "/dashboard/demo/visitors/abc", "/api/sites/demo/realtime?count=1"]) {
      expect(demoGate(req(path, VISITED)), path).toEqual({ action: "pass" });
    }
  });

  it("caches a plain page only when nothing in the request could change it", () => {
    expect(demoGate(req("/dashboard/demo"))).toEqual({ action: "page", cacheable: true });
    expect(demoGate(req("/dashboard/demo", { cookie: `${DEMO_COOKIE}=1` }))).toEqual({ action: "page", cacheable: true });
    expect(demoGate(req("/dashboard/demo", { cookie: "lb_session=abc" }))).toEqual({ action: "page", cacheable: false });
    expect(demoGate(req("/dashboard/demo", VISITED))).toEqual({ action: "page", cacheable: false });
    expect(demoGate(req("/dashboard/demo", { rsc: "1" }))).toEqual({ action: "page", cacheable: false });
    expect(demoGate(req("/dashboard/demo", {}, "HEAD"))).toEqual({ action: "page", cacheable: false });
  });
});

function setup(page: () => Response = () => new Response("<html>demo</html>", { headers: { "cache-control": "private, no-store", vary: "rsc", "content-type": "text/html" } })) {
  const stored = new Map<string, Response>();
  const cache: PageCache = {
    match: async (key) => stored.get(key.url)?.clone(),
    put: async (key, res) => void stored.set(key.url, new Response(await res.text(), res)),
  };
  const state = { renders: 0, version: "v1" };
  const pending: Promise<unknown>[] = [];
  const get = async (request: Request, over: Partial<PageCache> = {}) => {
    const res = await serveWithDemoGate(request, {
      app: async () => (state.renders++, page()),
      cache: { ...cache, ...over },
      version: state.version,
      waitUntil: (p) => void pending.push(p),
    });
    const body = await res.text();
    await Promise.all(pending);
    return { res, body };
  };
  return { get, state, stored };
}

describe("serveWithDemoGate", () => {
  it("renders a plain page once, then serves the copy, with the cookie each time", async () => {
    const t = setup();
    for (let i = 0; i < 3; i++) {
      const { res, body } = await t.get(req("/dashboard/demo"));
      expect(body).toBe("<html>demo</html>");
      expect(res.headers.get("set-cookie")).toContain(`${DEMO_COOKIE}=1`);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(t.state.renders).toBe(1);
    expect([...t.stored.values()][0]!.headers.get("set-cookie")).toBeNull();
    expect([...t.stored.values()][0]!.headers.get("cache-control")).toBe("public, max-age=300");
  });

  it("never runs the app for a crawler walking the filters", async () => {
    const t = setup();
    for (let i = 0; i < 50; i++) expect((await t.get(req(`/dashboard/demo?f_country=${i}`))).res.status).toBe(302);
    expect((await t.get(req("/api/sites/demo/export"))).res.status).toBe(403);
    expect(t.state.renders).toBe(0);
  });

  it("does not share a signed-in page, an error, or another deployment's page", async () => {
    const t = setup();
    await t.get(req("/dashboard/demo", { cookie: "lb_session=abc" }));
    expect(t.stored.size).toBe(0);
    await t.get(req("/dashboard/demo"));
    t.state.version = "v2";
    await t.get(req("/dashboard/demo"));
    expect(t.state.renders).toBe(3);
    const broken = setup(() => new Response("no", { status: 500 }));
    expect((await broken.get(req("/dashboard/demo"))).res.status).toBe(500);
    expect(broken.stored.size).toBe(0);
  });

  it("still serves the page when the cache fails", async () => {
    const t = setup();
    const { res } = await t.get(req("/dashboard/demo"), { match: () => Promise.reject(new Error("down")) });
    expect(res.status).toBe(200);
  });
});
