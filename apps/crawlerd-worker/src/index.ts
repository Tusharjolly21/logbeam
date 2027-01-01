import { DurableObject } from "cloudflare:workers";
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

export type Env = Record<string, unknown> & { CRAWLERD: DurableObjectNamespaceLike };

/** A container sleeps after this long without requests, and starts again on the next one. */
const IDLE_MS = 10 * 60 * 1000;
/** How long a container from an earlier deploy may take to finish what it holds: crawlerd gives its requests 10 seconds. */
const DRAIN_MS = 15_000;

/** One crawlerd container. Starts it on the first request, waits for /healthz, then forwards. */
export class Crawlerd extends DurableObject<Env> {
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
    if (!c) throw new Error("crawlerd: this Durable Object has no container (check wrangler.jsonc)");
    return c;
  }

  private port() {
    return this.container().getTcpPort(PORT);
  }

  private async ensureStarted(): Promise<void> {
    const c = this.container();
    if (!this.upToDate) this.upToDate = await stopOutdated(c, { drainMs: DRAIN_MS });
    if (!c.running) {
      // It needs the internet: Postgres and ClickHouse Cloud are outside Cloudflare.
      c.start({ image: c.images.base, enableInternet: true, env: containerEnv(this.env) });
    }
    await c.setInactivityTimeout(IDLE_MS);
    await waitUntilReady(
      async () => (await this.port().fetch(new Request("http://container/healthz"))).ok,
      { timeoutMs: 30_000, intervalMs: 250 },
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await env.CRAWLERD.getByName(instanceName()).fetch(request);
    } catch (err) {
      console.error("crawlerd proxy error", err);
      return new Response('{"error":"unavailable"}', { status: 503, headers: { "content-type": "application/json", "retry-after": "5" } });
    }
  },
};
