/**
 * The website's Worker on Cloudflare (wrangler.jsonc "main"): OpenNext's Worker behind the public demo's gate, which
 * answers crawlers without loading Next.js. Keep imports small: this file counts against the startup CPU limit.
 */
// @ts-ignore: built by `pnpm cf:build`, so it is missing in a plain checkout.
import openNext from "../.open-next/worker.js";
import { serveWithDemoGate, type PageCache } from "../lib/demo/demo-worker";

interface Env {
  CF_VERSION_METADATA?: { id: string };
}
interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

const app = openNext as { fetch(request: Request, env: Env, ctx: Context): Promise<Response> };

const worker = {
  fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    return serveWithDemoGate(request, {
      app: () => app.fetch(request, env, ctx),
      cache: (caches as unknown as { default: PageCache }).default,
      version: env.CF_VERSION_METADATA?.id ?? "dev",
      waitUntil: (p) => ctx.waitUntil(p),
    });
  },
};

export default worker;
