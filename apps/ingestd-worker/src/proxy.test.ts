import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { containerEnv, forContainer, instanceName, INSTANCES, PORT, waitUntilReady } from "./proxy";

describe("containerEnv", () => {
  it("passes the settings ingestd reads, with its port, and drops empty ones", () => {
    expect(
      containerEnv({ INGESTD_TOKEN: "t".repeat(32), CLICKHOUSE_URL: "https://ch", CLICKHOUSE_PASSWORD: "pw", CLICKHOUSE_USER: "", INGESTD: {}, DATABASE_URL: "postgres://not-needed" }),
    ).toEqual({ PORT: String(PORT), INGESTD_TOKEN: "t".repeat(32), CLICKHOUSE_URL: "https://ch", CLICKHOUSE_PASSWORD: "pw" });
  });
  it("fails loudly without the required settings", () => {
    expect(() => containerEnv({ CLICKHOUSE_URL: "https://ch" })).toThrow(/INGESTD_TOKEN/);
    expect(() => containerEnv({ INGESTD_TOKEN: "t".repeat(32) })).toThrow(/CLICKHOUSE_URL/);
  });
});

describe("instanceName", () => {
  it("spreads requests over the instances", () => {
    expect(instanceName(() => 0)).toBe("ingestd-0");
    expect(instanceName(() => 0.999)).toBe(`ingestd-${INSTANCES - 1}`);
  });
});

describe("forContainer", () => {
  it("keeps path, query, method, headers and body", async () => {
    const r = forContainer(new Request("https://ingestd/v1/batches?x=1", { method: "POST", headers: { authorization: "Bearer k" }, body: "[1]" }));
    expect(r.url).toBe("http://container/v1/batches?x=1");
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
  const cfg = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  it("builds ingestd's Dockerfile from the repository root, with its port", () => {
    expect(cfg).toContain('"dockerfile": "../../services/ingestd/Dockerfile", "build_context": "../.."');
    const dockerfile = readFileSync(new URL("../../../services/ingestd/Dockerfile", import.meta.url), "utf8");
    expect(dockerfile).toContain(`EXPOSE ${PORT}`);
  });
  it("consumes the collector's queue, with a dead-letter queue it can also write to", () => {
    expect(cfg).toContain('"queue": "logbeam-events"');
    expect(cfg).toContain('"dead_letter_queue": "logbeam-events-dlq"');
    expect(cfg).toContain('{ "binding": "EVENTS_DLQ", "queue": "logbeam-events-dlq" }');
    const collector = readFileSync(new URL("../../collector/wrangler.jsonc", import.meta.url), "utf8");
    expect(collector).toContain('{ "binding": "EVENTS_QUEUE", "queue": "logbeam-events" }');
  });
});
