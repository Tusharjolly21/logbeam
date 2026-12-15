import { MAX_EXCLUSIONS_PER_SITE, ruleIsLive, type ExclusionStore, type SiteExclusion } from "./exclusions";

/** In-memory ExclusionStore for tests and demo mode. */
export function createMemoryExclusionStore(max = MAX_EXCLUSIONS_PER_SITE, now: () => Date = () => new Date()): ExclusionStore {
  let rules: SiteExclusion[] = [];
  const auto = new Set<string>();
  const copy = (r: SiteExclusion): SiteExclusion => ({ ...r });
  return {
    async list(siteId) {
      const at = now();
      return rules.filter((r) => r.siteId === siteId && ruleIsLive(r, at)).map(copy);
    },
    async add(siteId, e) {
      const mine = rules.filter((r) => r.siteId === siteId);
      const same = mine.find((r) => r.kind === e.kind && r.value === e.value);
      if (same?.auto) {
        same.auto = false;
        same.seenAt = null;
        return { ok: true, exclusion: copy(same) };
      }
      if (same) return { ok: false, error: "duplicate" };
      if (mine.length >= max) return { ok: false, error: "limit" };
      const exclusion: SiteExclusion = { id: crypto.randomUUID(), siteId, kind: e.kind, value: e.value, createdAt: now(), auto: false, seenAt: null };
      rules.push(exclusion);
      return { ok: true, exclusion: copy(exclusion) };
    },
    async remove(siteId, id) {
      const i = rules.findIndex((r) => r.siteId === siteId && r.id === id);
      if (i < 0) return false;
      rules.splice(i, 1);
      return true;
    },
    async autoSites(siteIds) {
      return new Set(siteIds.filter((id) => auto.has(id)));
    },
    async setAuto(siteId, on) {
      if (on) auto.add(siteId);
      else {
        auto.delete(siteId);
        rules = rules.filter((r) => !(r.siteId === siteId && r.auto));
      }
    },
    async noteAuto(siteIds, e) {
      const at = now();
      const sites = siteIds.filter((id) => auto.has(id));
      rules = rules.filter((r) => !(sites.includes(r.siteId) && !ruleIsLive(r, at)));
      const covered: string[] = [];
      for (const siteId of sites) {
        const same = rules.find((r) => r.siteId === siteId && r.kind === e.kind && r.value === e.value);
        if (same && !same.auto) continue;
        if (same) same.seenAt = at;
        else rules.push({ id: crypto.randomUUID(), siteId, kind: e.kind, value: e.value, createdAt: at, auto: true, seenAt: at });
        covered.push(siteId);
      }
      return covered;
    },
  };
}
