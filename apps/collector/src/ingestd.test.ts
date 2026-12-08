import { describe, expect, it } from "vitest";
import { InsertError } from "./clickhouse";
import type { EventRow } from "./collect";
import { ingestdInsert } from "./ingestd";

const row = { event_id: "a", site_id: "s1" } as EventRow;
const cfg = { url: "http://ingestd:8790/", token: "t".repeat(32) };

function answering(res: Response | Error) {
  const seen: Request[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Request(input, init));
    if (res instanceof Error) throw res;
    return res;
  }) as typeof fetch;
  return { seen, f };
}

async function failure(p: Promise<void>): Promise<InsertError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof InsertError) return e;
    throw e;
  }
  throw new Error("expected a failure");
}

describe("ingestdInsert", () => {
  it("posts the rows as one message with the token", async () => {
    const { seen, f } = answering(Response.json({ results: [{ id: "buffer", status: "ok", rows: 1 }] }));
    await ingestdInsert(cfg, f)([row]);
    expect(seen[0]!.url).toBe("http://ingestd:8790/v1/batches");
    expect(seen[0]!.headers.get("authorization")).toBe(`Bearer ${cfg.token}`);
    expect(await seen[0]!.json()).toEqual({ messages: [{ id: "buffer", rows: [row] }] });
  });
  it("skips empty batches", async () => {
    const { seen, f } = answering(new Error("never called"));
    await ingestdInsert(cfg, f)([]);
    expect(seen).toHaveLength(0);
  });
  it("reports a rejection so the write buffer narrows it down", async () => {
    const { f } = answering(Response.json({ results: [{ id: "buffer", status: "reject", error: "row 0: unknown type", rows: 0 }] }));
    const e = await failure(ingestdInsert(cfg, f)([row]));
    expect(e.rejected).toBe(true);
    expect(e.message).toContain("unknown type");
  });
  it("keeps rows for a retry when ClickHouse or ingestd is unavailable, or the token is wrong", async () => {
    for (const res of [Response.json({ results: [{ id: "buffer", status: "retry", rows: 0 }] }), new Response("", { status: 401 }), new Response("", { status: 502 }), Response.json({}), new Error("ECONNREFUSED")]) {
      const { f } = answering(res);
      expect((await failure(ingestdInsert(cfg, f)([row]))).rejected).toBe(false);
    }
  });
});
