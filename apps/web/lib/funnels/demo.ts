import type { FunnelStore, NewFunnel } from "./types";

/** Matches the demo goals in lib/goals/demo.ts so the demo funnel has data. */
export const DEMO_FUNNELS: readonly NewFunnel[] = [
  {
    name: "Pricing to signup",
    steps: [
      { kind: "page", match: "/pricing", name: "Visit pricing" },
      { kind: "page", match: "/signup", name: "Open signup" },
      { kind: "event", match: "signup", name: "Sign up" },
    ],
  },
];

/** Seeds `seed` into a site the first time its funnels are listed in this process (demo mode only). */
export function withDemoFunnels(store: FunnelStore, seed: readonly NewFunnel[] = DEMO_FUNNELS): FunnelStore {
  const seeded = new Set<string>();
  return {
    async list(siteId) {
      if (!seeded.has(siteId)) {
        seeded.add(siteId);
        for (const f of seed) await store.create(siteId, f);
      }
      return store.list(siteId);
    },
    create: (siteId, input) => store.create(siteId, input),
    delete: (siteId, id) => store.delete(siteId, id),
  };
}
