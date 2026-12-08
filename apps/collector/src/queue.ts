import type { EventRow } from "./collect";

/**
 * The producer half of the durable path to ClickHouse on Cloudflare: a request puts its accepted rows on
 * the `logbeam-events` queue and answers 202 once the queue has them. The consumer is a separate Worker,
 * apps/ingestd-worker, which hands each batch to the Go ingestion service (services/ingestd) and retries
 * while ClickHouse is slow, asleep or down. Messages that can never be stored end in a dead-letter queue.
 *
 * Duplicates are harmless: a retry can write rows that an earlier, timed-out attempt already stored, and
 * the events table and every report deduplicate by event_id.
 */

/** What goes on the queue. Versioned so the consumer can tell old messages from new ones during a deploy; ingestd-worker checks `v`. */
export interface QueueMessageBody {
  v: 1;
  rows: EventRow[];
}

/** The producer side of a Cloudflare Queue binding (only what the collector uses). */
export interface QueueProducer {
  send(body: QueueMessageBody, options?: { contentType?: "json" }): Promise<void>;
}

/** Cloudflare caps a message at 128 KB; rows are packed up to this many bytes of JSON per message. */
export const MAX_MESSAGE_BYTES = 100_000;

const encoder = new TextEncoder();
const size = (value: unknown) => encoder.encode(JSON.stringify(value)).length;

/**
 * Splits rows into messages of at most `maxBytes` of JSON each, keeping their order. A single row larger
 * than that (the collector's own limits make this impossible today) gets a message of its own.
 */
export function packRows(rows: readonly EventRow[], maxBytes = MAX_MESSAGE_BYTES): EventRow[][] {
  const out: EventRow[][] = [];
  let current: EventRow[] = [];
  let bytes = 0;
  for (const row of rows) {
    const n = size(row) + 1;
    if (current.length > 0 && bytes + n > maxBytes) {
      out.push(current);
      current = [];
      bytes = 0;
    }
    current.push(row);
    bytes += n;
  }
  if (current.length > 0) out.push(current);
  return out;
}

/** The collector's `enqueue` on Cloudflare: resolves once every message is on the queue, so a 202 means the rows are kept. */
export function queueEnqueue(queue: QueueProducer): (rows: EventRow[]) => Promise<void> {
  return async (rows) => {
    if (rows.length === 0) return;
    await Promise.all(packRows(rows).map((chunk) => queue.send({ v: 1, rows: chunk }, { contentType: "json" })));
  };
}
