import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { containerEnv, forContainer, instanceName, INSTANCES, PORT, waitUntilReady } from "./proxy";

describe("containerEnv", () => {
  it("passes the settings crawlerd reads, with its port, and drops empty ones", () => {
    expect(
      containerEnv({ DATABASE_URL: "postgres://x", CLICKHOUSE_URL: "https://ch", CLICKHOUSE_PASSWORD: "pw", CLICKHOUSE_USER: "", CRAWLERD: {}, OTHER_SECRET: "nope" }),
    ).toEqual({ PORT: String(PORT), DATABASE_URL: "postgres://x", CLICKHOUSE_URL: "https://ch", CLICKHOUSE_PASSWORD: "pw" });
  });
  it("fails loudly without the required settings", () => {
    expect(() => containerEnv({ CLICKHOUSE_URL: "https://ch" })).toThrow(/DATABASE_URL/);
    expect(() => containerEnv({ DATABASE_URL: "postgres://x" })).toThrow(/CLICKHOUSE_URL/);
  });
});

describe("instanceName", () => {
  it("spreads requests over the instances", () => {
    expect(instanceName(() => 0)).toBe("crawlerd-0");
    expect(instanceName(() => 0.999)).toBe(`crawlerd-${INSTANCES - 1}`);
  });
});

describe("forContainer", () => {
  it("keeps path, query, method, headers and body", async () => {
    const r = forContainer(new Request("https://crawl.logbeam.io/v1/crawlers?x=1", { method: "POST", headers: { authorization: "Bearer k" }, body: "[1]" }));
    expect(r.url).toBe("http://container/v1/crawlers?x=1");
    expect(r.method).toBe("POST");
    expect(r.headers.get("authorization")).toBe("Bearer k");
    expect(await r.text()).toBe("[1]");
  });
});

describe("waitUntilReady", () => {
  it("retries until the probe answers, counting failed probes as not ready", async () => {
    let t = 0;
    let calls = 0;
    await waitUntilReady(async () => { calls++; if (calls === 1) throw new Error("not listening"); return calls >= 3; }, { timeoutMs: 1000, intervalMs: 100, sleep: async (ms) => void (t += ms), now: () => t });
    expect(calls).toBe(3);
  });
  it("gives up after the timeout", async () => {
    let t = 0;
    await expect(waitUntilReady(async () => false, { timeoutMs: 500, intervalMs: 100, sleep: async (ms) => void (t += ms), now: () => t })).rejects.toThrow(/did not become ready/);
  });
});

describe("wrangler.jsonc", () => {
  it("builds crawlerd's Dockerfile from the repository root, with its port", () => {
    const cfg = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    expect(cfg).toContain('"dockerfile": "../../services/crawlerd/Dockerfile", "build_context": "../.."');
    const dockerfile = readFileSync(new URL("../../../services/crawlerd/Dockerfile", import.meta.url), "utf8");
    expect(dockerfile).toContain(`EXPOSE ${PORT}`);
  });
});
