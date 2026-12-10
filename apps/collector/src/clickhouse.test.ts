import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { InsertError, insertEvents, toClickHouseRow } from "./clickhouse";
import type { EventRow } from "./collect";

const row: EventRow = {
  event_id: "123e4567-e89b-42d3-a456-426614174000", site_id: "s1", ts: "2026-12-04T10:00:00.123Z", type: "pageview",
  name: "page_view", host: "example.com", path: "/", referrer: "", utm: { utm_source: "x" }, country: "IN", region: "Maharashtra", city: "Mumbai", device: "desktop", browser: "Chrome", os: "macOS",
  visitor_id: "v", session_id: "", user_id: "", props: { a: 1 },
};

describe("clickhouse", () => {
  it("formats ts and props", () => {
    const r = toClickHouseRow(row);
    expect(r.ts).toBe("2026-12-04 10:00:00.123");
    expect(r.props).toBe('{"a":1}');
  });
  it("posts JSONEachRow and throws on failure", async () => {
    let seen: { url: string; body: string } | undefined;
    const ok = (async (url: string, init: RequestInit) => { seen = { url, body: String(init.body) }; return new Response("", { status: 200 }); }) as unknown as typeof fetch;
    await insertEvents({ url: "http://ch:8123", user: "u", password: "p" }, [row, row], ok);
    expect(new URL(seen!.url).searchParams.get("query")).toContain("INSERT INTO logbeam.events");
    expect(seen!.body.split("\n")).toHaveLength(2);
    const bad = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    await expect(insertEvents({ url: "http://ch:8123", user: "u", password: "p" }, [row], bad)).rejects.toThrow();
  });
  it("asks ClickHouse to batch small inserts and to answer only once rows are written", async () => {
    let seen: URL | undefined;
    const ok = (async (url: string) => { seen = new URL(url); return new Response("", { status: 200 }); }) as unknown as typeof fetch;
    await insertEvents({ url: "http://ch:8123", user: "u", password: "p" }, [row], ok);
    expect(seen!.searchParams.get("query")).toBe("INSERT INTO logbeam.events FORMAT JSONEachRow");
    expect(seen!.searchParams.get("async_insert")).toBe("1");
    expect(seen!.searchParams.get("wait_for_async_insert")).toBe("1");
  });
  it("tells refused rows apart from failures worth retrying", async () => {
    const cfg = { url: "http://ch:8123", user: "u", password: "p" };
    const answer = (status: number) => (async () => new Response("Code: 27. DB::Exception: Cannot parse input\nmore lines", { status })) as unknown as typeof fetch;
    for (const [status, rejected] of [[400, true], [404, true], [401, false], [403, false], [429, false], [500, false], [503, false]] as const) {
      const err = await insertEvents(cfg, [row], answer(status)).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(InsertError);
      expect((err as InsertError).rejected).toBe(rejected);
      expect((err as InsertError).message).toBe(`clickhouse insert failed: ${status} Code: 27. DB::Exception: Cannot parse input`);
    }
    const down = (async () => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch;
    const err = (await insertEvents(cfg, [row], down).catch((e: unknown) => e)) as InsertError;
    expect(err.status).toBeNull();
    expect(err.rejected).toBe(false);
  });
  it("writes the same row as ingestd (shared fixtures in services/ingestd)", () => {
    const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../../services/ingestd/internal/event/testdata/${name}`, import.meta.url), "utf8"));
    expect(toClickHouseRow(fixture("queued-row.json") as EventRow)).toEqual(fixture("clickhouse-row.json"));
  });
});
