import { describe, expect, it } from "vitest";
import type { EventRow } from "./collect";
import { MAX_MESSAGE_BYTES, packRows, queueEnqueue, type QueueMessageBody } from "./queue";

const row = (id: string, path = "/"): EventRow => ({
  event_id: id, site_id: "s1", ts: "2026-12-08T10:00:00.000Z", type: "pageview", name: "page_view", host: "example.com", path, referrer: "",
  utm: {}, country: "IN", region: "", city: "", device: "desktop", browser: "Chrome", os: "macOS", visitor_id: "v", session_id: "", user_id: "", props: {},
});

describe("packRows", () => {
  it("keeps a normal request in one message", () => {
    const rows = [row("a"), row("b"), row("c")];
    expect(packRows(rows)).toEqual([rows]);
  });
  it("splits by JSON size, in order, under Cloudflare's 128 KB message cap", () => {
    const rows = Array.from({ length: 60 }, (_, i) => row(`r${i}`, `/${"x".repeat(4000)}`));
    const chunks = packRows(rows);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flat().map((r) => r.event_id)).toEqual(rows.map((r) => r.event_id));
    for (const c of chunks) expect(new TextEncoder().encode(JSON.stringify({ v: 1, rows: c })).length).toBeLessThan(128 * 1024);
    expect(MAX_MESSAGE_BYTES).toBeLessThan(128 * 1024);
  });
  it("gives an oversized row a message of its own", () => {
    const big = row("big", "/" + "y".repeat(500));
    expect(packRows([row("a"), big, row("b")], 400)).toEqual([[row("a")], [big], [row("b")]]);
  });
  it("makes no message for no rows", () => {
    expect(packRows([])).toEqual([]);
  });
});

describe("queueEnqueue", () => {
  it("puts versioned messages on the queue and resolves once they are sent", async () => {
    const sent: QueueMessageBody[] = [];
    await queueEnqueue({ send: async (b, o) => void (expect(o).toEqual({ contentType: "json" }), sent.push(b)) })([row("a"), row("b")]);
    expect(sent).toEqual([{ v: 1, rows: [row("a"), row("b")] }]);
  });
  it("sends nothing for no rows", async () => {
    let calls = 0;
    await queueEnqueue({ send: async () => void calls++ })([]);
    expect(calls).toBe(0);
  });
  it("fails when the queue does, so the collector answers 503", async () => {
    await expect(queueEnqueue({ send: async () => Promise.reject(new Error("queue down")) })([row("a")])).rejects.toThrow("queue down");
  });
});
