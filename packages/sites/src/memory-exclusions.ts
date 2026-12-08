import { MAX_EXCLUSIONS_PER_SITE, type ExclusionStore, type SiteExclusion } from "./exclusions";

/** In-memory ExclusionStore for tests and demo mode. */
export function createMemoryExclusionStore(max = MAX_EXCLUSIONS_PER_SITE, now: () => Date = () => new Date()): ExclusionStore {
  const rules: SiteExclusion[] = [];
  return {
    async list(siteId) {
      return rules.filter((r) => r.siteId === siteId).map((r) => ({ ...r }));
    },
    async add(siteId, e) {
      const mine = rules.filter((r) => r.siteId === siteId);
      if (mine.some((r) => r.kind === e.kind && r.value === e.value)) return { ok: false, error: "duplicate" };
      if (mine.length >= max) return { ok: false, error: "limit" };
      const exclusion: SiteExclusion = { id: crypto.randomUUID(), siteId, kind: e.kind, value: e.value, createdAt: now() };
      rules.push(exclusion);
      return { ok: true, exclusion: { ...exclusion } };
    },
    async remove(siteId, id) {
      const i = rules.findIndex((r) => r.siteId === siteId && r.id === id);
      if (i < 0) return false;
      rules.splice(i, 1);
      return true;
    },
  };
}
