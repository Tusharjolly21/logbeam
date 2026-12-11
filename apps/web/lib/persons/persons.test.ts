import { createMemoryRateLimiter, type Principal } from "@logbeam/mcp";
import { describe, expect, it, vi } from "vitest";
import { createPersonsApi } from "./api";
import { PAYMENT_EVENTS, PERSON_EVENTS, personAt as at } from "./fixture";
import { MemoryPersons } from "./memory";

const store = new MemoryPersons(PERSON_EVENTS);

describe("people", () => {
  it("lists people most recently active first, one row per user id", async () => {
    expect(await store.list("s1", { limit: 10, offset: 0 })).toEqual([
      { personId: "u3", firstSeen: at(8), lastSeen: at(8), deviceCount: 1 },
      { personId: "u2", firstSeen: at(6), lastSeen: at(7), deviceCount: 1 },
      { personId: "u1", firstSeen: at(2), lastSeen: at(5), deviceCount: 2 },
    ]);
    expect((await store.list("s1", { limit: 1, offset: 1 })).map((p) => p.personId)).toEqual(["u2"]);
    expect((await store.list("s2", { limit: 10, offset: 0 })).map((p) => p.personId)).toEqual(["u1"]);
  });

  it("never makes a person of a payment provider's customer id", async () => {
    const payments = new MemoryPersons(PAYMENT_EVENTS);
    expect(await payments.list("s3", { limit: 10, offset: 0 })).toEqual([
      { personId: "u6", firstSeen: at(25), lastSeen: at(25), deviceCount: 1 },
      { personId: "u5", firstSeen: at(22), lastSeen: at(23), deviceCount: 1 },
    ]);
    expect(await payments.personOf("s3", "p1")).toBe("u5");
    expect(await payments.personOf("s3", "p2")).toBeNull();
    expect(await payments.get("s3", "cus_guest")).toBeNull();
    expect((await payments.traitsOf("s3", ["u5"], ["name", "email"])).u5).toEqual({ name: "Guest Buyer", email: "guest@example.com" });
  });

  it("searches user ids and current trait values, ignoring case", async () => {
    const ids = async (search: string) => (await store.list("s1", { search, limit: 10, offset: 0 })).map((p) => p.personId);
    expect(await ids("U1")).toEqual(["u1"]);
    expect(await ids("acme")).toEqual(["u2"]);
    expect(await ids("pro")).toEqual(["u1"]);
    // Overwritten by the phone's identify.
    expect(await ids("free")).toEqual([]);
    expect(await ids("enterprise")).toEqual([]);
  });

  it("joins a person's devices, traits and activity from before and after sign-in", async () => {
    expect(await store.get("s1", "u1")).toEqual({
      personId: "u1",
      firstSeen: at(2),
      lastSeen: at(5),
      deviceCount: 2,
      properties: { plan: "pro", seats: 1 },
      devices: [
        { visitorId: "a2", firstSeen: at(4), lastSeen: at(5) },
        { visitorId: "a1", firstSeen: at(2), lastSeen: at(3) },
      ],
      activity: { pageviews: 3, events: 1, firstEvent: at(0), lastEvent: at(5) },
    });
    // The first user id an anonymous id is identified as keeps it.
    expect((await store.get("s1", "u2"))?.devices.map((d) => d.visitorId)).toEqual(["a3"]);
    expect((await store.get("s1", "u2"))?.properties).toEqual({ company: "Acme Inc", tags: ["beta"] });
    expect(await store.get("s1", "u2").then((p) => p?.activity)).toEqual({ pageviews: 0, events: 0, firstEvent: null, lastEvent: null });
    expect(await store.get("s1", "nobody")).toBeNull();
    expect((await store.get("s2", "u1"))?.properties).toEqual({ plan: "enterprise" });
  });

  it("reads a person's events from every device, newest first, retries once", async () => {
    const events = await store.events("s1", "u1", 10, 0);
    expect(events.map((e) => [e.visitorId, e.type, e.name, e.path])).toEqual([
      ["a2", "pageview", "page_view", "/app"],
      ["a1", "event", "signup", "/"],
      ["a1", "pageview", "page_view", "/pricing"],
      ["a1", "pageview", "page_view", "/"],
    ]);
    expect(events[2]!.ts).toBe(new Date(Date.parse(at(1)) + 500).toISOString());
    expect(events[1]!.props).toEqual({ plan: "free" });
    expect((await store.events("s1", "u1", 2, 1)).map((e) => e.path)).toEqual(["/", "/pricing"]);
    expect((await store.events("s1", "u3", 10, 0)).map((e) => e.name)).toEqual(["invoice_paid"]);
  });

  it("finds the person of an anonymous id", async () => {
    expect(await store.personOf("s1", "a1")).toBe("u1");
    expect(await store.personOf("s1", "a3")).toBe("u2");
    expect(await store.personOf("s1", "user:u3")).toBe("u3");
    expect(await store.personOf("s1", "b1")).toBeNull();
    expect(await store.personOf("s2", "a1")).toBeNull();
  });
});

describe("/api/v1/persons", () => {
  const TOKENS: Record<string, Principal> = {
    read: { tokenId: "t1", workspaceId: "w1", siteIds: ["s1"], scopes: ["analytics:read"] },
    two: { tokenId: "t2", workspaceId: "w1", siteIds: ["s1", "s2"], scopes: ["analytics:read"] },
    notes: { tokenId: "t3", workspaceId: "w1", siteIds: ["s1"], scopes: ["notes:write"] },
  };
  const logger = { error: vi.fn() };
  const api = createPersonsApi({ auth: { verify: async (s) => TOKENS[s] ?? null }, store, limiter: createMemoryRateLimiter(100), logger });
  const call = async (path: string, token = "read", personId?: string, method = "GET") => {
    const res = await api(new Request(`https://app.logbeam.io/api/v1/persons${path}`, { method, headers: { authorization: `Bearer ${token}` } }), personId);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };

  it("lists people with paging", async () => {
    const { status, body } = await call("?limit=2");
    expect(status).toBe(200);
    expect(body).toEqual({
      persons: [
        { person_id: "u3", first_seen: at(8), last_seen: at(8), device_count: 1 },
        { person_id: "u2", first_seen: at(6), last_seen: at(7), device_count: 1 },
      ],
      has_more: true,
    });
    expect((await call("?limit=2&offset=2")).body).toMatchObject({ persons: [{ person_id: "u1" }], has_more: false });
    expect((await call("?search=acme")).body.persons.map((p: { person_id: string }) => p.person_id)).toEqual(["u2"]);
    expect((await call("?visitor_id=a2")).body).toEqual({ persons: [{ person_id: "u1", first_seen: at(2), last_seen: at(5), device_count: 2 }], has_more: false });
    expect((await call("?visitor_id=b1")).body).toEqual({ persons: [], has_more: false });
  });

  it("answers one person with their events", async () => {
    const { status, body } = await call("?events_limit=2", "read", "u1");
    expect(status).toBe(200);
    expect(body.person).toMatchObject({ person_id: "u1", device_count: 2, properties: { plan: "pro", seats: 1 }, activity: { pageviews: 3, events: 1, first_event: at(0), last_event: at(5) } });
    expect(body.person.devices[0]).toEqual({ visitor_id: "a2", first_seen: at(4), last_seen: at(5) });
    expect(body.events.map((e: { visitor_id: string; path: string }) => [e.visitor_id, e.path])).toEqual([["a2", "/app"], ["a1", "/"]]);
    expect(body.has_more_events).toBe(true);
    expect((await call("?events_limit=0", "read", "u1")).body).toMatchObject({ events: [], has_more_events: false });
    expect((await call("", "read", "nobody")).status).toBe(404);
  });

  it("checks the token, the site and the parameters", async () => {
    expect((await call("", "bad")).status).toBe(401);
    expect((await call("", "notes")).status).toBe(403);
    expect((await call("", "two")).status).toBe(400);
    expect((await call("?site_id=s2", "two")).body.persons.map((p: { person_id: string }) => p.person_id)).toEqual(["u1"]);
    expect((await call("?site_id=s2")).status).toBe(404);
    expect((await call("?limit=0")).status).toBe(400);
    expect((await call("?limit=101")).status).toBe(400);
    expect((await call("?offset=-1")).status).toBe(400);
    expect((await call(`?search=${"x".repeat(201)}`)).status).toBe(400);
    expect((await call("?events_limit=501", "read", "u1")).status).toBe(400);
    expect((await call("", "read", undefined, "POST")).status).toBe(405);
  });

  it("answers 500 without details when the store fails", async () => {
    const broken = createPersonsApi({
      auth: { verify: async (s) => TOKENS[s] ?? null },
      store: { ...store, list: async () => { throw new Error("boom"); }, get: store.get.bind(store), events: store.events.bind(store), personOf: store.personOf.bind(store), traitsOf: store.traitsOf.bind(store) },
      limiter: createMemoryRateLimiter(100),
      logger,
    });
    const res = await broken(new Request("https://app.logbeam.io/api/v1/persons", { headers: { authorization: "Bearer read" } }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("boom");
    expect(logger.error).toHaveBeenCalled();
  });
});
