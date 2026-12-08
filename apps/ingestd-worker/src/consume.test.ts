import { describe, expect, it } from "vitest";
import { consumeBatch, ingestClient, retryDelaySeconds, type DeadLetter, type IngestClient, type QueueMessageLike, type Verdict } from "./consume";

interface Fake extends QueueMessageLike {
  acked: boolean;
  retriedAfter: number | null;
}

function message(id: string, body: unknown, attempts = 1): Fake {
  const m: Fake = {
    id,
    body,
    attempts,
    acked: false,
    retriedAfter: null,
    ack: () => void (m.acked = true),
    retry: (o) => void (m.retriedAfter = o?.delaySeconds ?? 0),
  };
  return m;
}

const rows = (...ids: string[]) => ({ v: 1, rows: ids.map((event_id) => ({ event_id })) });

const verdict = (id: string, status: Verdict["status"], rows = 0, error?: string): Verdict => ({ id, status, rows, ...(error ? { error } : {}) });

function setup(answer: (ids: string[]) => Verdict[], dlqFails = false) {
  const sent: { id: string; rows: unknown[] }[][] = [];
  const dead: DeadLetter[] = [];
  const ingest: IngestClient = async (msgs) => {
    sent.push(msgs);
    return answer(msgs.map((m) => m.id));
  };
  const deadLetters = {
    send: async (b: DeadLetter) => {
      if (dlqFails) throw new Error("queue unavailable");
      dead.push(b);
    },
  };
  return { sent, dead, opts: { ingest, deadLetters, log: () => {} } };
}

describe("consumeBatch", () => {
  it("sends every message in one call and acknowledges the stored ones", async () => {
    const { sent, opts } = setup((ids) => ids.map((id) => verdict(id, "ok", 2)));
    const ms = [message("a", rows("1", "2")), message("b", rows("3", "4"))];
    const r = await consumeBatch({ queue: "logbeam-events", messages: ms }, opts);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.map((m) => m.id)).toEqual(["a", "b"]);
    expect(sent[0]![0]!.rows).toEqual([{ event_id: "1" }, { event_id: "2" }]);
    expect(ms.every((m) => m.acked)).toBe(true);
    expect(r).toEqual({ rows: 4, acked: 2, retried: 0, deadLettered: 0 });
  });

  it("retries with a delay that grows with the attempts", async () => {
    const { opts } = setup((ids) => ids.map((id) => verdict(id, "retry", 0, "timeout")));
    const ms = [message("a", rows("1"), 1), message("b", rows("2"), 4)];
    await consumeBatch({ queue: "q", messages: ms }, opts);
    expect(ms.map((m) => [m.acked, m.retriedAfter])).toEqual([
      [false, 10],
      [false, 80],
    ]);
  });

  it("copies rejected messages to the dead-letter queue with the reason, then acknowledges them", async () => {
    const { dead, opts } = setup((ids) => ids.map((id) => (id === "bad" ? verdict(id, "reject", 0, "row 0: unknown type") : verdict(id, "ok", 1))));
    const ms = [message("good", rows("1")), message("bad", rows("2"))];
    const r = await consumeBatch({ queue: "q", messages: ms }, opts);
    expect(dead).toEqual([{ v: 1, rows: [{ event_id: "2" }], reason: "row 0: unknown type", messageId: "bad" }]);
    expect(ms.map((m) => m.acked)).toEqual([true, true]);
    expect(r.deadLettered).toBe(1);
  });

  it("keeps a rejected message on the queue when the dead-letter queue fails", async () => {
    const { opts } = setup((ids) => ids.map((id) => verdict(id, "reject")), true);
    const m = message("bad", rows("1"));
    await consumeBatch({ queue: "q", messages: [m] }, opts);
    expect(m.acked).toBe(false);
    expect(m.retriedAfter).toBe(10);
  });

  it("dead-letters messages of an unknown shape without asking ingestd", async () => {
    const { sent, dead, opts } = setup(() => []);
    const ms = [message("x", { v: 2, rows: [] }), message("y", "text")];
    await consumeBatch({ queue: "q", messages: ms }, opts);
    expect(sent).toHaveLength(0);
    expect(dead.map((d) => [d.messageId, d.reason, d.rows])).toEqual([
      ["x", "unknown message shape", { v: 2, rows: [] }],
      ["y", "unknown message shape", "text"],
    ]);
    expect(ms.every((m) => m.acked)).toBe(true);
  });

  it("retries everything when ingestd cannot be reached", async () => {
    const opts = { ingest: async () => Promise.reject(new Error("container did not start")), deadLetters: { send: async () => {} }, log: () => {} };
    const ms = [message("a", rows("1")), message("b", rows("2"), 2)];
    const r = await consumeBatch({ queue: "q", messages: ms }, opts);
    expect(ms.map((m) => m.retriedAfter)).toEqual([10, 20]);
    expect(r.retried).toBe(2);
  });

  it("retries a message ingestd gave no verdict for", async () => {
    const { opts } = setup(() => [verdict("a", "ok", 1)]);
    const ms = [message("a", rows("1")), message("b", rows("2"))];
    await consumeBatch({ queue: "q", messages: ms }, opts);
    expect(ms.map((m) => [m.acked, m.retriedAfter])).toEqual([
      [true, null],
      [false, 10],
    ]);
  });
});

describe("retryDelaySeconds", () => {
  it("doubles from 10 seconds and stops at 15 minutes", () => {
    expect([1, 2, 3, 7, 8, 30].map(retryDelaySeconds)).toEqual([10, 20, 40, 640, 900, 900]);
  });
});

describe("ingestClient", () => {
  it("posts the batch with the token and returns the verdicts", async () => {
    let seen: Request | null = null;
    const client = ingestClient(async (req) => {
      seen = req;
      return Response.json({ results: [{ id: "a", status: "ok", rows: 1 }] });
    }, "secret");
    expect(await client([{ id: "a", rows: [{}] }])).toEqual([{ id: "a", status: "ok", rows: 1 }]);
    expect(seen!.url).toBe("http://container/v1/batches");
    expect(seen!.headers.get("authorization")).toBe("Bearer secret");
    expect(await seen!.json()).toEqual({ messages: [{ id: "a", rows: [{}] }] });
  });

  it("throws on an error answer or a malformed one", async () => {
    await expect(ingestClient(async () => new Response("no", { status: 401 }), "t")([])).rejects.toThrow(/401/);
    await expect(ingestClient(async () => Response.json({}), "t")([])).rejects.toThrow(/without results/);
  });
});
