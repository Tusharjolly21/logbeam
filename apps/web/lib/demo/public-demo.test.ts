import { describe, expect, it, vi } from "vitest";
import { isPublicDemo, PUBLIC_DEMO_PATH, PUBLIC_DEMO_SITE, PUBLIC_DEMO_SITE_ID, publicDemoEnabled, SAMPLE_MAX_AGE_MS, withPublicDemo } from "./public-demo";

interface Store {
  name: string;
  count(siteId: string, extra?: number): Promise<string>;
  all(siteIds: string[]): string;
}

function store(name: string): Store {
  return {
    name,
    count: async (siteId, extra = 0) => `${name}:${siteId}:${extra}`,
    all: (siteIds) => `${name}:${siteIds.join(",")}`,
  };
}

const ON = {} as NodeJS.ProcessEnv;
const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;
const OFF = env({ LOGBEAM_PUBLIC_DEMO: "0" });

describe("public demo switch", () => {
  it("is on unless turned off", () => {
    expect(publicDemoEnabled(ON)).toBe(true);
    expect(publicDemoEnabled(env({ LOGBEAM_PUBLIC_DEMO: "1" }))).toBe(true);
    expect(publicDemoEnabled(OFF)).toBe(false);
  });

  it("knows the demo only by its own id", () => {
    expect(isPublicDemo(PUBLIC_DEMO_SITE_ID, ON)).toBe(true);
    expect(isPublicDemo("8f14e45f-ceea-467a-9f5e-1d2b3c4d5e6f", ON)).toBe(false);
    expect(isPublicDemo(PUBLIC_DEMO_SITE_ID, OFF)).toBe(false);
  });

  it("describes a made-up Product mode site that no workspace owns", () => {
    expect(PUBLIC_DEMO_SITE).toMatchObject({ id: "demo", mode: "product", domain: "example.com", workspaceId: "public-demo" });
    expect(PUBLIC_DEMO_PATH).toBe("/dashboard/demo");
    expect(Object.isFrozen(PUBLIC_DEMO_SITE)).toBe(true);
  });
});

describe("withPublicDemo", () => {
  it("sends the demo's reads to the sample store and every other site to the real one", async () => {
    const routed = withPublicDemo(store("real"), () => store("sample"), ON);
    expect(await routed.count("demo", 2)).toBe("sample:demo:2");
    expect(await routed.count("site-1")).toBe("real:site-1:0");
    expect(routed.all(["demo", "site-1"])).toBe("real:demo,site-1");
    expect(routed.name).toBe("real");
  });

  it("builds the sample store only when the demo is first read", async () => {
    const make = vi.fn(() => store("sample"));
    const routed = withPublicDemo(store("real"), make, ON);
    await routed.count("site-1");
    expect(make).not.toHaveBeenCalled();
    await routed.count("demo");
    await routed.count("demo");
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("rebuilds the sample data once it is old, so today's numbers stay full", async () => {
    let t = 0;
    const make = vi.fn(() => store("sample"));
    const routed = withPublicDemo(store("real"), make, ON, () => t);
    await routed.count("demo");
    t = SAMPLE_MAX_AGE_MS - 1;
    await routed.count("demo");
    expect(make).toHaveBeenCalledTimes(1);
    t = SAMPLE_MAX_AGE_MS;
    await routed.count("demo");
    expect(make).toHaveBeenCalledTimes(2);
  });

  it("leaves the real store untouched when the demo is off", async () => {
    const real = store("real");
    const routed = withPublicDemo(real, () => store("sample"), OFF);
    expect(routed).toBe(real);
    expect(await routed.count("demo")).toBe("real:demo:0");
  });

  it("keeps `this` on the store a method belongs to", async () => {
    class Counter {
      constructor(private readonly tag: string) {}
      async read(siteId: string) {
        return `${this.tag}:${siteId}`;
      }
    }
    const routed = withPublicDemo(new Counter("real"), () => new Counter("sample"), ON);
    expect(await routed.read("demo")).toBe("sample:demo");
    expect(await routed.read("s1")).toBe("real:s1");
  });
});
