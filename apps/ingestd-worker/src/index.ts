import { DurableObject } from "cloudflare:workers";
import { consumeBatch, ingestClient, type DeadLetterQueue, type QueueBatchLike } from "./consume";
import { containerEnv, forContainer, instanceName, PORT, stopOutdated, waitUntilReady, type ReplaceableContainer } from "./proxy";

/** The slice of the Durable Object container API this Worker uses (ctx.container). */
interface ContainerHandle extends ReplaceableContainer {
  start(opts: { image: string; enableInternet: boolean; env: Record<string, string> }): void;
  setInactivityTimeout(ms: number): Promise<void>;
  getTcpPort(port: number): { fetch(request: Request): Promise<Response> };
}

interface DurableObjectNamespaceLike {
  getByName(name: string): { fetch(request: Request): Promise<Response> };
}

export type Env = Record<string, unknown> & { INGESTD: DurableObjectNamespaceLike; EVENTS_DLQ: DeadLetterQueue };

/** A container sleeps after this long without batches, and starts again on the next one. */
const IDLE_MS = 10 * 60 * 1000;
/** How long a container from an earlier deploy may take to finish what it holds: ingestd gives its batches 60 seconds. */
const DRAIN_MS = 65_000;

/** One ingestd container. Starts it on the first batch, waits for /healthz, then forwards. */
export class Ingestd extends DurableObject<Env> {
  private starting: Promise<void> | undefined;
  /** The running container is known to be this deploy's. A deploy restarts this object, so it asks once per deploy. */
  private upToDate = false;

  override async fetch(request: Request): Promise<Response> {
    this.starting ??= this.ensureStarted().finally(() => {
      this.starting = undefined;
    });
    await this.starting;
    return this.port().fetch(forContainer(request));
  }

  private container(): ContainerHandle {
    const c = (this.ctx as unknown as { container?: ContainerHandle }).container;
    if (!c) throw new Error("ingestd: this Durable Object has no container (check wrangler.jsonc)");
    return c;
  }

  private port() {
    return this.container().getTcpPort(PORT);
  }

  private async ensureStarted(): Promise<void> {
    const c = this.container();
    if (!this.upToDate) this.upToDate = await stopOutdated(c, { drainMs: DRAIN_MS });
    if (!c.running) {
      // It needs the internet: ClickHouse Cloud is outside Cloudflare.
      c.start({ image: c.images.base, enableInternet: true, env: containerEnv(this.env) });
    }
    await c.setInactivityTimeout(IDLE_MS);
    await waitUntilReady(async () => (await this.port().fetch(new Request("http://container/healthz"))).ok, { timeoutMs: 30_000, intervalMs: 250 });
  }
}

export default {
  /** No public routes: events reach ingestd only through the queue. */
  async fetch(): Promise<Response> {
    return new Response("not found", { status: 404 });
  },

  /** Consumer of the events queue (wrangler.jsonc). */
  async queue(batch: QueueBatchLike, env: Env): Promise<void> {
    const token = typeof env.INGESTD_TOKEN === "string" ? env.INGESTD_TOKEN : "";
    const stub = env.INGESTD.getByName(instanceName());
    const r = await consumeBatch(batch, { ingest: ingestClient((req) => stub.fetch(req), token), deadLetters: env.EVENTS_DLQ });
    if (r.retried > 0 || r.deadLettered > 0) console.warn(`queue ${batch.queue}: ${r.rows} rows stored, ${r.retried} messages retried, ${r.deadLettered} dead-lettered`);
  },
};
