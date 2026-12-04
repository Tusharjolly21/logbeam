import type { GoalStore, NewGoal } from "./types";

/** Goals every demo site starts with, matching the generated sample events. */
export const DEMO_GOALS: readonly NewGoal[] = [
  { kind: "page", match: "/pricing", name: "Visit pricing" },
  { kind: "page", match: "/signup", name: "Open signup" },
  { kind: "event", match: "signup", name: "Sign up" },
  { kind: "page", match: "/docs/**", name: "Read the docs" },
];

/**
 * Seeds `seed` into a site the first time its goals are listed in this process. Demo mode
 * only: sites are created at runtime, so their goals cannot be seeded up front.
 */
export function withDemoGoals(store: GoalStore, seed: readonly NewGoal[] = DEMO_GOALS): GoalStore {
  const seeded = new Set<string>();
  return {
    async list(siteId) {
      if (!seeded.has(siteId)) {
        seeded.add(siteId);
        for (const g of seed) await store.create(siteId, g);
      }
      return store.list(siteId);
    },
    create: (siteId, input) => store.create(siteId, input),
    delete: (siteId, id) => store.delete(siteId, id),
  };
}
