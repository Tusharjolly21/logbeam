import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { containerEnv, forContainer, instanceName, INSTANCES, PORT, stopOutdated, waitUntilReady, type ReplaceableContainer } from "./proxy";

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

describe("stopOutdated", () => {
  const NEW = "registry/crawlerd@sha256:new";
  const OLD = "registry/crawlerd@sha256:old";
  /** A running container. `exits` is whether it stops by itself on SIGTERM. */
  function container(image: string | null, { running = true, exits = true } = {}) {
    const calls: string[] = [];
    const state = { running };
    let exited = () => {};
    const c: ReplaceableContainer = {
      get running() { return state.running; },
      images: { base: NEW },
      inspect: async () => (image === null ? null : { image }),
      signal: (n) => { calls.push(`signal ${n}`); if (exits) { state.running = false; exited(); } },
      monitor: () => new Promise<void>((r) => { exited = r; if (!state.running) r(); }),
      destroy: async () => { calls.push("destroy"); state.running = false; },
    };
    return { c, calls };
  }
  const never = () => new Promise<void>(() => {});

  it("leaves a container on the deployed image alone", async () => {
    const { c, calls } = container(NEW);
    expect(await stopOutdated(c, { drainMs: 1000, sleep: never })).toBe(true);
    expect(calls).toEqual([]);
    expect(c.running).toBe(true);
  });
  it("has nothing to do when no container runs", async () => {
    const { c, calls } = container(OLD, { running: false });
    expect(await stopOutdated(c, { drainMs: 1000, sleep: never })).toBe(true);
    expect(calls).toEqual([]);
  });
  it("lets a container on an earlier image finish its requests and exit", async () => {
    const { c, calls } = container(OLD);
    expect(await stopOutdated(c, { drainMs: 1000, sleep: never })).toBe(true);
    expect(calls).toEqual(["signal 15"]);
    expect(c.running).toBe(false);
  });
  it("stops one that does not exit in time", async () => {
    const { c, calls } = container(OLD, { exits: false });
    const waited: number[] = [];
    expect(await stopOutdated(c, { drainMs: 1000, sleep: async (ms) => void waited.push(ms) })).toBe(true);
    expect(waited).toEqual([1000]);
    expect(calls).toEqual(["signal 15", "destroy"]);
    expect(c.running).toBe(false);
  });
  it("asks again later while the container is still starting", async () => {
    const { c, calls } = container("");
    expect(await stopOutdated(c, { drainMs: 1000, sleep: never })).toBe(false);
    expect(calls).toEqual([]);
  });
  it("keeps serving when Cloudflare cannot say what is running", async () => {
    const { c, calls } = container(OLD);
    c.inspect = async () => { throw new Error("unavailable"); };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await stopOutdated(c, { drainMs: 1000, sleep: never })).toBe(false);
    expect(calls).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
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
