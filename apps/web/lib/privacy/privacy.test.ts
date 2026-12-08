import { describe, expect, it, vi } from "vitest";
import { PERSON_EVENTS, personAt as at } from "../persons/fixture";
import { handlePrivacyExport } from "./handler";
import { MemoryPrivacy } from "./memory";
import { deleteSubject, exportSubject, parseSubject } from "./service";

const fresh = () => new MemoryPrivacy(PERSON_EVENTS.map((e) => ({ ...e })));
const NOW = new Date("2026-12-08T10:00:00Z");

describe("privacy requests", () => {
  it("parses a subject", () => {
    expect(parseSubject("user", " u1 ")).toEqual({ kind: "user", id: "u1" });
    expect(parseSubject("visitor", "a1")).toEqual({ kind: "visitor", id: "a1" });
    for (const [k, id] of [["user", ""], ["user", "x".repeat(129)], ["admin", "u1"], ["user", 5], [null, "u1"]] as const) expect(parseSubject(k, id)).toBeNull();
  });

  it("exports everything about a user from every device, signed in or not", async () => {
    const doc = await exportSubject(fresh(), "s1", { kind: "user", id: "u1" }, NOW);
    expect(doc.visitor_ids).toEqual(["a1", "a2", "user:u1"]);
    expect(doc.traits).toEqual({ plan: "pro", seats: 1 });
    // Identify events included, retries once, the a3 identify as u1 too (it carries the user id), never site s2.
    expect(doc.events.map((e) => [e.visitor_id, e.type, e.ts])).toEqual([
      ["a1", "pageview", at(0)],
      ["a1", "pageview", at(1)],
      ["a1", "identify", at(2)],
      ["a1", "event", at(3)],
      ["a2", "identify", at(4)],
      ["a2", "pageview", at(5)],
      ["a3", "identify", at(7)],
    ]);
    expect(doc).toMatchObject({ subject: { kind: "user", id: "u1" }, site_id: "s1", exported_at: NOW.toISOString(), truncated: false });
    expect((await exportSubject(fresh(), "s1", { kind: "user", id: "u1" }, NOW, 2)).truncated).toBe(true);
  });

  it("exports one anonymous visitor only", async () => {
    const doc = await exportSubject(fresh(), "s1", { kind: "visitor", id: "b1" }, NOW);
    expect(doc.visitor_ids).toEqual(["b1"]);
    expect(doc.traits).toEqual({});
    expect(doc.events.map((e) => e.ts)).toEqual([at(9)]);
  });

  it("deletes a user's events, device links and traits, and nothing else", async () => {
    const store = fresh();
    expect(await deleteSubject(store, "s1", { kind: "user", id: "u1" })).toEqual({ events: 8, links: 2, traits: 2 });
    expect((await exportSubject(store, "s1", { kind: "user", id: "u1" }, NOW)).events).toEqual([]);
    // u2 keeps a3 and its traits; only the identify that carried u1 went. Other sites are untouched.
    expect((await exportSubject(store, "s1", { kind: "user", id: "u2" }, NOW)).traits).toEqual({ company: "Acme Inc", tags: ["beta"] });
    expect((await exportSubject(store, "s2", { kind: "user", id: "u1" }, NOW)).events).toHaveLength(1);
    expect(await deleteSubject(store, "s1", { kind: "user", id: "u1" })).toEqual({ events: 0, links: 0, traits: 0 });
  });

  it("deletes one visitor and never matches events by an empty user id", async () => {
    const store = fresh();
    expect(await deleteSubject(store, "s1", { kind: "visitor", id: "b1" })).toEqual({ events: 1, links: 0, traits: 0 });
    expect((await exportSubject(store, "s1", { kind: "user", id: "u1" }, NOW)).events).toHaveLength(7);
  });
});

describe("privacy export route", () => {
  const run = (role: "owner" | "admin" | "viewer" | null, query: string, findSite = async (id: string) => (id === "s1" ? { id } : null), store = fresh) =>
    handlePrivacyExport({ role, siteId: "s1", findSite, store, query: new URLSearchParams(query), now: NOW, logger: { error: vi.fn() } });

  it("answers a JSON file to owners and admins", async () => {
    const res = await run("admin", "kind=user&id=u1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="logbeam-user-u1.json"');
    expect(JSON.parse(await res.text())).toMatchObject({ subject: { kind: "user", id: "u1" }, traits: { plan: "pro", seats: 1 } });
    expect((await run("owner", "kind=visitor&id=user%3Au3")).headers.get("content-disposition")).toBe('attachment; filename="logbeam-visitor-user_u3.json"');
  });

  it("refuses everyone else and bad input", async () => {
    expect((await run(null, "kind=user&id=u1")).status).toBe(401);
    expect((await run("viewer", "kind=user&id=u1")).status).toBe(403);
    expect((await run("admin", "kind=user&id=u1", async () => null)).status).toBe(404);
    expect((await run("admin", "kind=person&id=u1")).status).toBe(400);
    const failing = () => ({ ...fresh(), scope: async () => { throw new Error("boom"); } }) as unknown as MemoryPrivacy;
    const res = await run("admin", "kind=user&id=u1", undefined, failing);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("boom");
  });
});
