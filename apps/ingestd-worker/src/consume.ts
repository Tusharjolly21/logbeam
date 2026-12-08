/**
 * The queue side of ingestion. Cloudflare delivers batches of the collector's messages (`{ v: 1, rows }`,
 * see apps/collector/src/queue.ts) to this Worker; it hands each batch to ingestd, the Go service that
 * checks and writes the rows, and applies ingestd's answer per message:
 * - `ok`: acknowledged.
 * - `retry` (ClickHouse unreachable or busy): delivered again after a growing delay. After the
 *   consumer's max_retries, Cloudflare moves the message to the dead-letter queue itself.
 * - `reject` (can never be stored as sent): copied to the dead-letter queue with the reason, then
 *   acknowledged, so it is kept for a look instead of being retried for hours.
 * If ingestd itself cannot be reached, every message is retried.
 */

/** One delivered message of a Cloudflare Queue batch (only what this Worker uses). */
export interface QueueMessageLike {
  readonly id: string;
  readonly body: unknown;
  /** 1 on the first delivery. */
  readonly attempts: number;
  ack(): void;
  retry(options?: { delaySeconds?: number }): void;
}

export interface QueueBatchLike {
  readonly queue: string;
  readonly messages: readonly QueueMessageLike[];
}

/** What a dead-letter message holds besides the original body. */
export interface DeadLetter {
  v: 1;
  /** The original message's rows (or its whole body, when it had an unknown shape). */
  rows: unknown;
  reason: string;
  messageId: string;
}

export interface DeadLetterQueue {
  send(body: DeadLetter, options?: { contentType?: "json" }): Promise<void>;
}

export type Status = "ok" | "retry" | "reject";
export interface Verdict {
  id: string;
  status: Status;
  error?: string;
  rows: number;
}

/** Sends messages to ingestd's POST /v1/batches and returns its verdicts. Throws when ingestd cannot answer. */
export type IngestClient = (messages: { id: string; rows: unknown[] }[]) => Promise<Verdict[]>;

/** Delay before the next delivery: 10 s, 20 s, 40 s... doubling up to 15 minutes, so a waking database is not hammered. */
export function retryDelaySeconds(attempts: number): number {
  return Math.min(900, 10 * 2 ** Math.max(0, attempts - 1));
}

function rowsOf(body: unknown): unknown[] | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as { v?: unknown; rows?: unknown };
  return b.v === 1 && Array.isArray(b.rows) ? b.rows : null;
}

export interface ConsumeResult {
  rows: number;
  acked: number;
  retried: number;
  deadLettered: number;
}

export async function consumeBatch(
  batch: QueueBatchLike,
  { ingest, deadLetters, log = console.error }: { ingest: IngestClient; deadLetters: DeadLetterQueue; log?: (msg: string, err?: unknown) => void },
): Promise<ConsumeResult> {
  const result: ConsumeResult = { rows: 0, acked: 0, retried: 0, deadLettered: 0 };
  const retry = (m: QueueMessageLike) => {
    m.retry({ delaySeconds: retryDelaySeconds(m.attempts) });
    result.retried += 1;
  };
  const deadLetter = async (m: QueueMessageLike, rows: unknown, reason: string) => {
    try {
      await deadLetters.send({ v: 1, rows, reason, messageId: m.id }, { contentType: "json" });
      m.ack();
      result.deadLettered += 1;
    } catch (err) {
      // Keep it on the main queue: after max_retries Cloudflare moves it to the dead-letter queue anyway.
      log(`queue ${batch.queue}: could not dead-letter message ${m.id}`, err);
      retry(m);
    }
  };

  const valid: { m: QueueMessageLike; rows: unknown[] }[] = [];
  for (const m of batch.messages) {
    const rows = rowsOf(m.body);
    if (rows) valid.push({ m, rows });
    else await deadLetter(m, m.body, "unknown message shape");
  }
  if (valid.length === 0) return result;

  let verdicts: Verdict[];
  try {
    verdicts = await ingest(valid.map((v) => ({ id: v.m.id, rows: v.rows })));
  } catch (err) {
    log(`queue ${batch.queue}: ingestd unavailable, retrying ${valid.length} message(s)`, err);
    for (const v of valid) retry(v.m);
    return result;
  }

  const byId = new Map(verdicts.map((v) => [v.id, v]));
  for (const { m, rows } of valid) {
    const v = byId.get(m.id);
    if (v?.status === "ok") {
      m.ack();
      result.acked += 1;
      result.rows += v.rows;
    } else if (v?.status === "reject") {
      log(`queue ${batch.queue}: ingestd rejected message ${m.id}: ${v.error ?? "no reason"}`);
      await deadLetter(m, rows, v.error ?? "rejected");
    } else {
      // "retry", or no verdict for this message: try again later rather than lose it.
      retry(m);
    }
  }
  return result;
}

/** POSTs to ingestd through `fetchContainer` and checks the answer's shape. */
export function ingestClient(fetchContainer: (request: Request) => Promise<Response>, token: string): IngestClient {
  return async (messages) => {
    const res = await fetchContainer(
      new Request("http://container/v1/batches", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ messages }),
      }),
    );
    if (!res.ok) throw new Error(`ingestd answered ${res.status}`);
    const body = (await res.json()) as { results?: unknown };
    if (!Array.isArray(body.results)) throw new Error("ingestd answered without results");
    return body.results as Verdict[];
  };
}
