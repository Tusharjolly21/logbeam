import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTAINER_SETTINGS, containerEnv, forContainer, PORT, waitUntilReady } from "./proxy";

const required = { DATABASE_URL: "postgres://x", CLICKHOUSE_URL: "https://ch", LOGBEAM_IMPORT_SECRET: "s".repeat(32), LOGBEAM_APP_ORIGINS: "https://logbeam.io" };

describe("containerEnv", () => {
  it("passes the settings importd reads, with its port, and drops empty and unrelated ones", () => {
    expect(containerEnv({ ...required, CLICKHOUSE_PASSWORD: "pw", CLICKHOUSE_USER: "", LOGBEAM_IMPORT_MAX_MB: "50", IMPORTD: {}, OTHER_SECRET: "nope" })).toEqual({
      PORT: String(PORT),
      ...required,
      CLICKHOUSE_PASSWORD: "pw",
      LOGBEAM_IMPORT_MAX_MB: "50",
    });
  });
  it("fails loudly without each required setting", () => {
    for (const key of Object.keys(required)) {
      expect(() => containerEnv({ ...required, [key]: "" })).toThrow(new RegExp(key));
    }
  });
});

describe("forContainer", () => {
  it("keeps path, query, method, headers and body", async () => {
    const r = forContainer(new Request("https://import.logbeam.io/v1/imports/imp_1?token=t", { method: "POST", headers: { "x-file-name": "a.csv" }, body: "a,b" }));
    expect(r.url).toBe("http://container/v1/imports/imp_1?token=t");
    expect(r.method).toBe("POST");
    expect(r.headers.get("x-file-name")).toBe("a.csv");
    expect(await r.text()).toBe("a,b");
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

describe("wiring", () => {
  it("builds importd's Dockerfile from the repository root, with its port", () => {
    const cfg = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    expect(cfg).toContain('"dockerfile": "../../services/importd/Dockerfile", "build_context": "../.."');
    const dockerfile = readFileSync(new URL("../../../services/importd/Dockerfile", import.meta.url), "utf8");
    expect(dockerfile).toContain(`EXPOSE ${PORT}`);
  });
  it("hands over every setting importd reads", () => {
    const main = readFileSync(new URL("../../../services/importd/cmd/importd/main.go", import.meta.url), "utf8");
    const read = [...main.matchAll(/get\("([A-Z_]+)"\)/g)].map((m) => m[1]).filter((k) => k !== "PORT");
    expect([...CONTAINER_SETTINGS].sort()).toEqual([...new Set(read)].sort());
  });
});
