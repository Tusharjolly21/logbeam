import { createMemoryRateLimiter, type Principal } from "@logbeam/mcp";
import { createMemoryExclusionStore, type ExclusionStore } from "@logbeam/sites";
import { describe, expect, it, vi } from "vitest";
import { createExclusionsApi, MAX_EXCLUSIONS_BODY_BYTES } from "./exclusions-api";

const TOKENS: Record<string, Principal> = {
  write: { tokenId: "t1", workspaceId: "ws1", siteIds: ["s1"], scopes: ["analytics:read", "analytics:write"] },
  many: { tokenId: "t2", workspaceId: "ws1", siteIds: ["s1", "s2"], scopes: ["analytics:read", "analytics:write"] },
  read: { tokenId: "t3", workspaceId: "ws1", siteIds: ["s1"], scopes: ["analytics:read"] },
  notes: { tokenId: "t4", workspaceId: "ws1", siteIds: ["s1"], scopes: ["notes:write"] },
};
const URL_BASE = "https://app.logbeam.io/api/v1/exclusions";

function setup({ limit = 60, store = createMemoryExclusionStore(3) }: { limit?: number; store?: ExclusionStore } = {}) {
  const logger = { error: vi.fn() };
  const api = createExclusionsApi({ auth: { verify: async (s) => TOKENS[s] ?? null }, store, limiter: createMemoryRateLimiter(limit), logger });
  const call = (method: string, token: string | null, { query = "", body }: { query?: string; body?: unknown } = {}) =>
    api(
      new Request(`${URL_BASE}${query}`, {
        method,
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
      }),
    );
  return { api, call, store, logger };
}

describe("/api/v1/exclusions", () => {
  it("adds and lists rules on the token's only site, and never deletes", async () => {
    const { call, store } = setup();
    const res = await call("POST", "write", { body: { kind: "ip", value: "203.0.113.77/24" } });
    expect(res.status).toBe(201);
    const { exclusion, created } = await res.json();
    expect(created).toBe(true);
    expect(exclusion).toMatchObject({ site_id: "s1", kind: "ip", value: "203.0.113.0/24" });
    expect(exclusion.created_at).toMatch(/^\d{4}-\d\d-\d\dT/);

    const list = await call("GET", "read");
    expect(list.status).toBe(200);
    expect((await list.json()).exclusions).toEqual([exclusion]);

    expect((await call("DELETE", "write", { query: `?id=${exclusion.id}` })).status).toBe(405);
    expect(await store.list("s1")).toHaveLength(1);
  });

  it("answers 200 with the existing rule when it is sent again", async () => {
    const { call, store } = setup();
    const first = await (await call("POST", "write", { body: { kind: "country", value: "in" } })).json();
    const again = await call("POST", "write", { body: { kind: "country", value: "IN" } });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ exclusion: first.exclusion, created: false });
    expect(await store.list("s1")).toHaveLength(1);
  });

  it("explains bad rules and a full site", async () => {
    const { call } = setup();
    const bad = await call("POST", "write", { body: { kind: "path", value: "admin" } });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/starts with \//);
    expect((await call("POST", "write", { body: { kind: "cookie", value: "x" } })).status).toBe(400);
    expect((await call("POST", "write", { body: "not json" })).status).toBe(400);
    expect((await call("POST", "write", { body: [1] })).status).toBe(400);
    expect((await call("POST", "write", { body: { kind: "path", value: `/${"a".repeat(MAX_EXCLUSIONS_BODY_BYTES)}` } })).status).toBe(413);
    for (const v of ["/a", "/b", "/c"]) expect((await call("POST", "write", { body: { kind: "path", value: v } })).status).toBe(201);
    const full = await call("POST", "write", { body: { kind: "path", value: "/d" } });
    expect(full.status).toBe(409);
  });

  it("needs site_id when the token has several sites, and hides other sites", async () => {
    const { call } = setup();
    expect((await call("GET", "many")).status).toBe(400);
    expect((await call("GET", "many", { query: "?site_id=s2" })).status).toBe(200);
    expect((await call("POST", "many", { body: { site_id: "s2", kind: "hostname", value: "staging.example.com" } })).status).toBe(201);
    expect((await call("GET", "write", { query: "?site_id=s2" })).status).toBe(404);
    expect((await call("POST", "write", { body: { site_id: 7, kind: "country", value: "US" } })).status).toBe(404);
  });

  it("checks the token and what it may do", async () => {
    const { call, store } = setup();
    expect((await call("GET", null)).status).toBe(401);
    expect((await call("GET", "nope")).status).toBe(401);
    expect((await call("GET", "notes")).status).toBe(403);
    const readOnly = await call("POST", "read", { body: { kind: "country", value: "US" } });
    expect(readOnly.status).toBe(403);
    expect((await readOnly.json()).error).toMatch(/make changes/);
    expect(await store.list("s1")).toEqual([]);
    expect((await call("PUT", "write")).status).toBe(405);
  });

  it("rate limits per token", async () => {
    const { call } = setup({ limit: 2 });
    await call("GET", "write");
    await call("GET", "write");
    const res = await call("GET", "write");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });

  it("answers 500 without details when the store fails", async () => {
    const failing: ExclusionStore = { ...createMemoryExclusionStore(), list: async () => Promise.reject(new Error("db down")), add: async () => Promise.reject(new Error("db down")) };
    const { call, logger } = setup({ store: failing });
    const res = await call("GET", "write");
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("db down");
    expect(logger.error).toHaveBeenCalledOnce();
  });
});
