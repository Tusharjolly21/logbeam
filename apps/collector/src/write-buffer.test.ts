import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InsertError } from "./clickhouse";
import type { EventRow } from "./collect";
import { WriteBuffer } from "./write-buffer";

const row = (id: string) => ({ event_id: id, site_id: "s1" }) as EventRow;
const rows = (n: number, from = 0) => Array.from({ length: n }, (_, i) => row(`r${from + i}`));
const ids = (rs: EventRow[]) => rs.map((r) => r.event_id);

/** A ClickHouse stand-in: stores rows, refuses any batch holding a "bad" row, and fails everything while down. */
function sink() {
  const s = {
    down: false,
    calls: [] as string[][],
    stored: [] as string[],
    insert: async (batch: EventRow[]) => {
      s.calls.push(ids(batch));
      if (s.down) throw new InsertError("connection refused", null);
      if (batch.some((r) => r.event_id.startsWith("bad"))) throw new InsertError("Cannot parse input", 400);
      s.stored.push(...ids(batch));
    },
  };
  return s;
}

const logs: string[] = [];
const log = (m: string) => void logs.push(m);

beforeEach(() => {
  vi.useFakeTimers();
  logs.length = 0;
});
afterEach(() => vi.useRealTimers());

describe("WriteBuffer", () => {
  it("answers at once and writes after flushMs, in one batch", async () => {
    const s = sink();
    const b = new WriteBuffer({ insert: s.insert, flushMs: 2000, log });
    await b.enqueue(rows(2));
    await b.enqueue(rows(1, 2));
    expect(s.calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(s.calls).toEqual([["r0", "r1", "r2"]]);
    expect(b.size).toBe(0);
  });

  it("writes at once when a batch fills, in batches of batchRows", async () => {
    const s = sink();
    const b = new WriteBuffer({ insert: s.insert, batchRows: 3, flushMs: 60_000, log });
    await b.enqueue(rows(7));
    await vi.advanceTimersByTimeAsync(0);
    expect(s.calls.map((c) => c.length)).toEqual([3, 3]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.stored).toEqual(ids(rows(7)));
  });

  it("keeps rows while ClickHouse is down and retries with growing delays", async () => {
    const s = sink();
    s.down = true;
    const b = new WriteBuffer({ insert: s.insert, flushMs: 1000, maxRetryMs: 4000, log });
    await b.enqueue(rows(2));
    await vi.advanceTimersByTimeAsync(1000); // first attempt
    await vi.advanceTimersByTimeAsync(1000); // retry after 1 s
    await vi.advanceTimersByTimeAsync(2000); // retry after 2 s
    expect(s.calls).toHaveLength(3);
    expect(b.size).toBe(2);
    await vi.advanceTimersByTimeAsync(3999); // next retry is 4 s away (capped)
    expect(s.calls).toHaveLength(3);
    s.down = false;
    await vi.advanceTimersByTimeAsync(1);
    expect(s.stored).toEqual(["r0", "r1"]);
    expect(b.size).toBe(0);
    expect(logs.some((l) => l.includes("ClickHouse is back"))).toBe(true);
  });

  it("refuses rows past its capacity, so the collector answers 503", async () => {
    const s = sink();
    s.down = true;
    const b = new WriteBuffer({ insert: s.insert, capacity: 3, log });
    await b.enqueue(rows(3));
    await expect(b.enqueue(rows(1, 3))).rejects.toThrow(/full/);
    expect(b.size).toBe(3);
  });

  it("drops only the rows ClickHouse refuses, found by halving the batch", async () => {
    const s = sink();
    const b = new WriteBuffer({ insert: s.insert, flushMs: 10, log });
    await b.enqueue([row("a"), row("b"), row("bad1"), row("c"), row("d"), row("e"), row("bad2"), row("f")]);
    await vi.advanceTimersByTimeAsync(10);
    expect(s.stored.sort()).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(b.size).toBe(0);
    expect(logs.filter((l) => l.includes("refused event"))).toHaveLength(2);
    expect(logs.some((l) => l.includes("dropped 2 row(s)"))).toBe(true);
  });

  it("writes everything out on close and refuses rows after", async () => {
    const s = sink();
    const b = new WriteBuffer({ insert: s.insert, batchRows: 2, flushMs: 60_000, log });
    await b.enqueue(rows(1));
    await b.close();
    expect(s.stored).toEqual(["r0"]);
    await expect(b.enqueue(rows(1, 1))).rejects.toThrow(/closed/);
  });

  it("logs what close could not write", async () => {
    const s = sink();
    s.down = true;
    const b = new WriteBuffer({ insert: s.insert, flushMs: 60_000, log });
    await b.enqueue(rows(2));
    await b.close();
    expect(logs.at(-1)).toContain("2 rows not written");
  });
});
