import type { EventRow } from "./collect";
import { InsertError } from "./clickhouse";

export interface WriteBufferOptions {
  insert(rows: EventRow[]): Promise<void>;
  /** Rows written per insert; reaching it also starts a write at once. */
  batchRows?: number;
  /** Longest a row waits before it is written, in ms. */
  flushMs?: number;
  /** Most rows held while ClickHouse is unreachable. Past it, enqueue throws and the collector answers 503. */
  capacity?: number;
  /** Longest wait between retries, in ms. */
  maxRetryMs?: number;
  log?: (msg: string, err?: unknown) => void;
}

/**
 * The self-hosted collector's path to ClickHouse (the Node server; the Worker uses a Cloudflare Queue,
 * see queue.ts). Rows are held in memory and written in batches every `flushMs` or every `batchRows`
 * rows, the way Plausible buffers its writes. While ClickHouse is down, rows stay in the buffer and are
 * retried with growing delays, up to `capacity` rows; beyond that the collector answers 503.
 *
 * If ClickHouse refuses a batch because of a bad value, the batch is halved until the bad rows are found;
 * those are logged and dropped so they cannot block everything behind them.
 *
 * Held rows live only in memory: a crash loses at most what is waiting, and `close()` writes them out on
 * a normal shutdown.
 */
export class WriteBuffer {
  private pending: EventRow[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private failures = 0;
  private closed = false;
  private readonly insert: (rows: EventRow[]) => Promise<void>;
  private readonly batchRows: number;
  private readonly flushMs: number;
  private readonly capacity: number;
  private readonly maxRetryMs: number;
  private readonly log: (msg: string, err?: unknown) => void;

  constructor({ insert, batchRows = 5000, flushMs = 2000, capacity = 200_000, maxRetryMs = 60_000, log = console.error }: WriteBufferOptions) {
    this.insert = insert;
    this.batchRows = batchRows;
    this.flushMs = flushMs;
    this.capacity = capacity;
    this.maxRetryMs = maxRetryMs;
    this.log = log;
  }

  /** Rows waiting to be written, including a batch being written now. */
  get size(): number {
    return this.pending.length;
  }

  /** The collector's `enqueue`: takes the rows, or throws when the buffer is full or closed. */
  readonly enqueue = async (rows: EventRow[]): Promise<void> => {
    if (rows.length === 0) return;
    if (this.closed) throw new Error("write buffer closed");
    if (this.pending.length + rows.length > this.capacity) throw new Error(`write buffer full (${this.pending.length} rows waiting for ClickHouse)`);
    this.pending.push(...rows);
    if (this.pending.length >= this.batchRows && this.failures === 0) this.kick();
    else this.schedule(this.flushMs);
  };

  /** Writes everything held, retrying until it is written or a write fails. Used on shutdown and in tests. */
  async flush(): Promise<void> {
    this.clearTimer();
    while (this.pending.length > 0) {
      await this.kick();
      if (this.failures > 0) return;
    }
  }

  /** Stops taking rows and writes out what is held (one attempt per batch). */
  async close(): Promise<void> {
    this.closed = true;
    this.failures = 0;
    await this.flush();
    this.clearTimer();
    if (this.pending.length > 0) this.log(`write buffer closed with ${this.pending.length} rows not written`);
  }

  private schedule(ms: number) {
    if (this.timer || this.running) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.kick();
    }, ms);
    (this.timer as { unref?: () => void }).unref?.();
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Starts one write unless one is running; returns the running write. */
  private kick(): Promise<void> {
    if (this.running) return this.running;
    this.clearTimer();
    this.running = this.writeOnce().finally(() => {
      this.running = null;
      if (this.closed || this.pending.length === 0) return;
      if (this.failures > 0) this.schedule(Math.min(this.maxRetryMs, 1000 * 2 ** (this.failures - 1)));
      else if (this.pending.length >= this.batchRows) void this.kick();
      else this.schedule(this.flushMs);
    });
    return this.running;
  }

  private async writeOnce(): Promise<void> {
    const batch = this.pending.slice(0, this.batchRows);
    if (batch.length === 0) return;
    try {
      const dropped = await this.write(batch);
      this.pending.splice(0, batch.length);
      if (this.failures > 0) this.log(`write buffer: ClickHouse is back after ${this.failures} failed attempt(s)`);
      this.failures = 0;
      if (dropped > 0) this.log(`write buffer: dropped ${dropped} row(s) ClickHouse refused`);
    } catch (err) {
      this.failures += 1;
      this.log(`write buffer: insert of ${batch.length} rows failed (attempt ${this.failures}), ${this.pending.length} rows waiting`, err);
    }
  }

  /** Writes rows; on a refusal, halves the batch to isolate the bad rows. Returns how many rows were dropped. Throws when ClickHouse is unreachable. */
  private async write(rows: EventRow[]): Promise<number> {
    try {
      await this.insert(rows);
      return 0;
    } catch (err) {
      if (!(err instanceof InsertError && err.rejected)) throw err;
      if (rows.length === 1) {
        this.log(`write buffer: ClickHouse refused event ${rows[0]!.event_id} of site ${rows[0]!.site_id}`, err);
        return 1;
      }
      const mid = Math.ceil(rows.length / 2);
      return (await this.write(rows.slice(0, mid))) + (await this.write(rows.slice(mid)));
    }
  }
}
