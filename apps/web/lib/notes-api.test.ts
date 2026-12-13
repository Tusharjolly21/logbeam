import { createMemoryRateLimiter, type Principal } from "@logbeam/mcp";
import { describe, expect, it, vi } from "vitest";
import { createAnalyticsWriter } from "./mcp-core";
import { MemoryFunnelStore } from "./funnels/memory-store";
import { MemoryGoalStore } from "./goals/memory-store";
import { MemoryNoteStore } from "./notes/memory-store";
import { createNotesApi, MAX_NOTES_BODY_BYTES } from "./notes-api";

const now = new Date("2026-12-04T15:30:00Z");
const TOKENS: Record<string, Principal> = {
  notes: { tokenId: "t1", workspaceId: "ws1", siteIds: ["s1"], scopes: ["notes:write"] },
  write: { tokenId: "t2", workspaceId: "ws1", siteIds: ["s1", "s2"], scopes: ["analytics:read", "analytics:write"] },
  read: { tokenId: "t3", workspaceId: "ws1", siteIds: ["s1"], scopes: ["analytics:read"] },
};

function setup(limit = 30) {
  const notes = new MemoryNoteStore(() => now);
  const writer = createAnalyticsWriter({ goals: new MemoryGoalStore(), funnels: new MemoryFunnelStore(), notes, now: () => now });
  const logger = { error: vi.fn() };
  const api = createNotesApi({ auth: { verify: async (s) => TOKENS[s] ?? null }, writer, limiter: createMemoryRateLimiter(limit), logger });
  const post = (token: string | null, body: unknown, init: RequestInit = {}) =>
    api(
      new Request("https://app.logbeam.io/api/v1/notes", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: typeof body === "string" || body instanceof ReadableStream ? body : JSON.stringify(body),
        ...init,
      }),
    );
  return { notes, post, api, logger, writer };
}

describe("POST /api/v1/notes", () => {
  it("adds a note for today to the token's only site", async () => {
    const { post, notes } = setup();
    const res = await post("notes", { text: "Deployed v2.3" });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ created: true, note: { site_id: "s1", day: "2026-12-04", text: "Deployed v2.3" } });
    expect(await notes.list("s1", "2026-12-04", "2026-12-04")).toHaveLength(1);
  });

  it("answers 200 with the same note when a pipeline retries", async () => {
    const { post, notes } = setup();
    const a = await (await post("notes", { text: "Deployed v2.3", day: "2026-12-03" })).json();
    const res = await post("notes", { text: "Deployed v2.3", day: "2026-12-03", site_id: "s1" });
    expect(res.status).toBe(200);
    expect((await res.json()).note.id).toBe(a.note.id);
    expect(await notes.list("s1", "2026-12-01", "2026-12-31")).toHaveLength(1);
  });

  it("needs site_id when the token has several sites, and only accepts its own", async () => {
    const { post } = setup();
    expect((await post("write", { text: "x" })).status).toBe(400);
    expect((await post("write", { text: "x", site_id: "s2" })).status).toBe(201);
    expect((await post("write", { text: "x", site_id: "s9" })).status).toBe(404);
    expect((await post("notes", { text: "x", site_id: 5 })).status).toBe(404);
  });

  it("refuses missing, unknown and read-only tokens", async () => {
    const { post, notes } = setup();
    const none = await post(null, { text: "x" });
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toContain("Bearer");
    expect((await post("nope", { text: "x" })).status).toBe(401);
    expect((await post("read", { text: "x" })).status).toBe(403);
    expect(await notes.list("s1", "2000-01-01", "2100-01-01")).toEqual([]);
  });

  it("explains bad input with the dashboard's messages", async () => {
    const { post } = setup();
    const bad = async (body: unknown) => {
      const res = await post("notes", body);
      return [res.status, (await res.json()).error];
    };
    expect(await bad("{nope")).toEqual([400, expect.stringContaining("Send JSON")]);
    expect(await bad([1])).toEqual([400, expect.stringContaining("Send JSON")]);
    expect(await bad({})).toEqual([400, "Pass the note as text."]);
    expect(await bad({ text: "   " })).toEqual([400, "Write what happened that day."]);
    expect(await bad({ text: "x".repeat(281) })).toEqual([400, expect.stringContaining("280")]);
    expect(await bad({ text: "x", day: "2026-13-01" })).toEqual([400, "Pick a day."]);
    expect(await bad({ text: "x", day: 20261201 })).toEqual([400, "Pass day as YYYY-MM-DD."]);
  });

  it("refuses a chunked body past the cap without reading all of it", async () => {
    const { post } = setup();
    let pulls = 0;
    const chunk = new TextEncoder().encode("x".repeat(1024));
    const body = new ReadableStream<Uint8Array>({ pull: (c) => void (pulls++ < 100_000 ? c.enqueue(chunk) : c.close()) });
    expect((await post("notes", body, { duplex: "half" } as RequestInit)).status).toBe(413);
    expect(pulls).toBeLessThan(10);
  });

  it("limits body size, methods and request rate", async () => {
    const { post, api } = setup(2);
    expect((await post("notes", JSON.stringify({ text: "x".repeat(MAX_NOTES_BODY_BYTES) }))).status).toBe(413);
    expect((await api(new Request("https://app.logbeam.io/api/v1/notes"))).status).toBe(405);
    await post("notes", { text: "a" });
    const limited = await post("notes", { text: "b" });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("hides a failing store and logs it", async () => {
    const { post, logger, writer } = setup();
    vi.spyOn(writer, "addNote").mockRejectedValue(new Error("db down at 10.0.0.5"));
    const res = await post("notes", { text: "x" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("10.0.0.5");
    expect(logger.error).toHaveBeenCalled();
  });
});
