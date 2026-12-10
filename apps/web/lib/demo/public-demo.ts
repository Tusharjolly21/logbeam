import type { Site } from "@logbeam/sites";

/**
 * The public live demo: a made-up app at /dashboard/demo that anyone can click through without an
 * account. Its numbers come from the same generated sample data as LOGBEAM_DEMO_DATA=1, kept in memory
 * beside the real stores, so a visitor never reads or writes a real site. Writes stay closed because
 * every action and API still checks the signed-in user's workspace, which never holds this site.
 */

/** The demo's site id. Real ids are UUIDs, so this one can never belong to a customer. */
export const PUBLIC_DEMO_SITE_ID = "demo";

/** The demo dashboard itself. */
export const PUBLIC_DEMO_PATH = `/dashboard/${PUBLIC_DEMO_SITE_ID}`;

/**
 * Where the website's "Live demo" links point: a short address that forwards to the dashboard. Not a
 * search page (sample data), so it is linked but kept out of the sitemap.
 */
export const DEMO_LINK = "/demo";

/** What an action answers when someone tries to change the demo. */
export const DEMO_READ_ONLY = "This is the live demo, so nothing here can be changed. Start a free trial to set up your own site.";

/** On unless LOGBEAM_PUBLIC_DEMO=0, so a self-hosted copy can turn it off. */
export function publicDemoEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LOGBEAM_PUBLIC_DEMO !== "0";
}

/** True when `siteId` is the public demo and the demo is on. */
export function isPublicDemo(siteId: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return siteId === PUBLIC_DEMO_SITE_ID && publicDemoEnabled(env);
}

/** The demo's site: Product mode, so People, revenue and journeys all have something to show. */
export const PUBLIC_DEMO_SITE: Site = Object.freeze({
  id: PUBLIC_DEMO_SITE_ID,
  workspaceId: "public-demo",
  domain: "example.com",
  name: "Example App",
  publicKey: "lb_demo",
  mode: "product",
  allowedOrigins: [],
  timezone: "UTC",
  createdAt: new Date("2026-01-01T00:00:00Z"),
}) as Site;

/** Sample data is made relative to the moment it is built, so it is rebuilt this often to keep "today" full. */
export const SAMPLE_MAX_AGE_MS = 6 * 3_600_000;

/**
 * `real`, except that any method called with the demo's site id as its first argument runs on the
 * sample-data store instead. The sample store is built on first use and rebuilt after SAMPLE_MAX_AGE_MS.
 * When the demo is off, `real` comes back unchanged.
 */
export function withPublicDemo<T extends object>(real: T, demo: () => T, env: NodeJS.ProcessEnv = process.env, clock: () => number = Date.now): T {
  if (!publicDemoEnabled(env)) return real;
  let sample: { store: T; builtAt: number } | null = null;
  const sampleStore = () => {
    const now = clock();
    if (!sample || now - sample.builtAt >= SAMPLE_MAX_AGE_MS) sample = { store: demo(), builtAt: now };
    return sample.store;
  };
  return new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (args[0] !== PUBLIC_DEMO_SITE_ID) return value.apply(target, args);
        const store = sampleStore();
        return (Reflect.get(store, prop) as (...a: unknown[]) => unknown).apply(store, args);
      };
    },
  });
}
