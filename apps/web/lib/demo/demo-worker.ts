import { DEMO_COOKIE_HEADER, demoGate } from "./demo-gate";

/** How long one copy of a plain demo page is reused. Short: the sample data should look like today's. */
export const DEMO_PAGE_TTL_SECONDS = 300;

export interface PageCache {
  match(key: Request): Promise<Response | undefined>;
  put(key: Request, response: Response): Promise<void>;
}

export interface DemoWorkerDeps {
  /** The Next.js app (OpenNext's Worker). */
  app: () => Promise<Response>;
  cache: PageCache;
  /** This deployment, so a cached page never points at the previous one's files. */
  version: string;
  waitUntil: (promise: Promise<unknown>) => void;
}

function pageResponse(body: Response): Response {
  const res = new Response(body.body, body);
  res.headers.set("cache-control", "private, no-store");
  res.headers.append("set-cookie", DEMO_COOKIE_HEADER);
  return res;
}

/** Answers what the demo's gate can answer cheaply, and hands everything else to the app. */
export async function serveWithDemoGate(request: Request, deps: DemoWorkerDeps): Promise<Response> {
  const gate = demoGate(request);
  switch (gate.action) {
    case "pass":
      return deps.app();
    case "refuse":
      return new Response(JSON.stringify({ error: "open_the_demo_first" }), { status: 403, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    case "redirect":
      return new Response(null, { status: 302, headers: { location: gate.location, "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
    case "page": {
      if (!gate.cacheable) return pageResponse(await deps.app());
      const url = new URL(request.url);
      url.searchParams.set("v", deps.version);
      const key = new Request(url.toString());
      // A cache that fails must not take the demo down with it.
      const hit = await deps.cache.match(key).catch(() => undefined);
      if (hit) return pageResponse(hit);
      const fresh = await deps.app();
      if (fresh.status === 200 && !fresh.headers.has("set-cookie")) {
        const copy = new Response(fresh.clone().body, fresh);
        copy.headers.set("cache-control", `public, max-age=${DEMO_PAGE_TTL_SECONDS}`);
        // Next.js varies on its router headers; the gate already keeps those requests out of this cache.
        copy.headers.delete("vary");
        deps.waitUntil(deps.cache.put(key, copy).catch((err: unknown) => console.error("demo page cache failed", err)));
      }
      return pageResponse(fresh);
    }
  }
}
